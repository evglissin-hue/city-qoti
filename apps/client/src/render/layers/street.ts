// Street furniture by district. Streets that have grown (a lane, street or avenue with a lot or
// a building fronting it) get lamps, benches, planters and bollards at a density by district style.
// Client-side decoration only: it derives from the shared Mirror (roads, lots, buildings, decor), so
// both players see the same, and it touches no sim state. `streetFurniture` is the pure placement;
// `streetLayer` draws the pieces in one batched draw and lights the lamps through the light map.
// The pieces follow the era of the buildings they stand before (a street of the Age of Steam gets
// gas lamps and iron benches, an older one keeps its lanterns), and a lamp's light follows its
// district's era, else the valley's, as every lamp's does (`lampEraAt`).
import { artKitId, kitById, LAMP_COLORS } from '@qoti/art';
import { content, type Era } from '@qoti/content';
import { entranceTiles, facing, Flags, footprintSize, MAP_SIZE, Road, TILE_FP, type Rot4 } from '@qoti/sim';
import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { KeyedBatch } from '../batch';
import { decorPlanting, decorVariant } from '../decorVariant';
import { drawDef } from '../defs';
import { decorPlants } from '../kitGeometry';
import { type LightDisc } from '../lightMap';
import {
  LAMP_ERA_PIN,
  lampEraAt,
  lampTown,
  NO_LAMP_TOWN,
  placeEraAt,
  valleyLampEra,
  type LampTown,
} from '../lighting';
import { levelFor, type Level } from '../lod';
import type { Mirror } from '../../state/mirror';
import { placeHash } from '../../state/placeHash';
import { customIn } from '../../state/settled';
import { plantingBoard } from '../plantingBoard';
import { groundY } from '../surface';
import { SHOP_KITS } from './lights';
import type { LayerContext, RenderLayer } from './types';

/** One piece of street furniture: world tiles, `rot` 0 to 63 as decor (see `decorMatrix`). */
export interface StreetPiece {
  /** A key of `STREET_KITS`. */
  kit: string;
  x: number;
  z: number;
  rot: number;
  seed: number;
  /** True for a lit lamp (it writes a light disc). */
  lamp: boolean;
  /** A lamp's light, when it is not the Old Age's candle (a gas lamp's, a lamp's in a gas-lit place). */
  light?: Era;
}

/** The art kit and params behind each piece key. */
export const STREET_KITS: Readonly<Record<string, { kit: string; params?: Record<string, boolean> }>> = {
  bench: { kit: 'bench' },
  bollard: { kit: 'bollard' },
  'bollard-stone': { kit: 'bollard', params: { stone: true } },
  'gas-lamp': { kit: 'gas-lamp' },
  'iron-bench': { kit: 'iron-bench' },
  lantern: { kit: 'lantern' },
  planter: { kit: 'planter' },
  'street-lamp': { kit: 'street-lamp' },
};

/**
 * The piece a street of a later era stands in place of the Old Age's (absent: the same piece): gas
 * lamps for its lamps and lanterns, cast iron benches for its timber ones. The Bright Age's own
 * pieces come with its kit; until then its streets keep the Age of Steam's.
 */
export const ERA_PIECES: Readonly<Record<Era, Readonly<Record<string, string>>>> = {
  old: {},
  steam: { bench: 'iron-bench', lantern: 'gas-lamp', 'street-lamp': 'gas-lamp' },
  bright: { bench: 'iron-bench', lantern: 'gas-lamp', 'street-lamp': 'gas-lamp' },
};

/** The piece that stands in a street of `era` for a style's piece. */
export function eraPiece(kit: string, era: Era): string {
  return ERA_PIECES[era][kit] ?? kit;
}

/** How far a lamp throws, and how bright (a little more than a decor lantern: it is on a tall post). */
export const STREET_LAMP_SHAPE: readonly [radius: number, intensity: number] = [2.0, 1.15];
/** The light map source the lamps write under. */
export const STREET_LIGHT_SOURCE = 'street';

/** Where on the road tile a piece stands: this far inside the tile from the fronting edge. */
export const CURB = 0.12;
/** A lamp or a lantern in the decor stays this far (tiles) from a street lamp; other decor, this far. */
export const LAMP_CLEARANCE = 1.2;
export const DECOR_CLEARANCE = 0.5;

/** Direction from a road tile to the tile fronting it, by side; also the facing of a front entrance. */
const DIRS: readonly (readonly [number, number])[] = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
];
/** The decor rotation (0 to 63) that turns a piece's local +z (its back) to each side. */
const SIDE_ROT: readonly number[] = [0, 16, 32, 48];

interface Style {
  /** Lamp kit, and a lamp every this many tiles along a street (a lane takes twice as many). */
  lamp: string;
  every: number;
  /** Whether a lone village street (no style) gets lamps on lanes too: no, see `STREETS_ONLY`. */
  /** Cumulative chances per fronted tile side (fillers), in order. */
  fillers: readonly (readonly [kit: string, chance: number])[];
  /** Bollards in pairs flanking a shop door's front tile. */
  doorBollards: boolean;
  /** Lamps only on streets and avenues. */
  streetsOnly: boolean;
}

/** Density by district style (tuned by eye on the grown village). */
export const STYLES: Readonly<Record<string, Style>> = {
  brick: {
    lamp: 'street-lamp',
    every: 4,
    fillers: [
      ['planter', 0.09],
      ['bench', 0.035],
    ],
    doorBollards: true,
    streetsOnly: false,
  },
  plaster: {
    lamp: 'street-lamp',
    every: 6,
    fillers: [
      ['planter', 0.14],
      ['bench', 0.09],
    ],
    doorBollards: false,
    streetsOnly: false,
  },
  stone: {
    lamp: 'street-lamp',
    every: 6,
    fillers: [
      ['bollard-stone', 0.1],
      ['planter', 0.03],
    ],
    doorBollards: false,
    streetsOnly: false,
  },
  // The Age of Steam's two styles (their lamps and benches are the era's: `ERA_PIECES`). A stucco
  // crescent is a promenade: planters and benches, lamps a little wider apart.
  crescent: {
    lamp: 'street-lamp',
    every: 5,
    fillers: [
      ['planter', 0.14],
      ['bench', 0.1],
    ],
    doorBollards: false,
    streetsOnly: false,
  },
  // A brick terrace is a working street: lamps close together, bollards at the shop doors.
  terrace: {
    lamp: 'street-lamp',
    every: 4,
    fillers: [
      ['planter', 0.07],
      ['bench', 0.05],
    ],
    doorBollards: true,
    streetsOnly: false,
  },
  timber: {
    lamp: 'lantern',
    every: 5,
    fillers: [['bench', 0.09]],
    doorBollards: false,
    streetsOnly: false,
  },
  village: {
    lamp: 'street-lamp',
    every: 7,
    fillers: [],
    doorBollards: false,
    streetsOnly: true,
  },
};

/** Extra benches on an avenue, which stand in facing pairs. */
const AVENUE_BENCH = 0.07;

interface Face {
  style: string;
  /** The era of the building fronting it (a lot's: its place's), which its pieces follow. */
  era: Era;
  /** The road tile is the one in front of this building's entrance. */
  door: boolean;
  /** ...and the building is a shop. */
  shop: boolean;
}

/** A small integer hash of a tile and a side, 0 to 1. */
function hash01(x: number, z: number, side: number, salt = 0): number {
  let h =
    Math.imul(x + 1, 0x27d4eb2d) ^ Math.imul(z + 7, 0x165667b1) ^ Math.imul(side + 3 + salt * 5, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * The pieces of street furniture for the town as the Mirror shows it, with the town's lamp eras
 * (`lampTown`; none given, an Old Age town with no districts). Pure, sorted by z, x, kit.
 */
export function streetFurniture(mirror: Mirror, town: LampTown = NO_LAMP_TOWN): StreetPiece[] {
  const S = MAP_SIZE;
  const road = (x: number, z: number): number => (x < 0 || z < 0 || x >= S || z >= S ? 0 : mirror.road(x, z));
  const flags = (mirror.layers as { flags?: ArrayLike<number> } | undefined)?.flags;

  // 1. Which road tiles are fronted, on which side, by what (a lot, or a building's front row).
  const faces = new Map<number, Face>();
  const addFace = (
    rx: number,
    rz: number,
    side: number,
    style: string,
    door: boolean,
    shop: boolean,
    era: Era,
    built: boolean,
  ): void => {
    if (road(rx, rz) < Road.lane) return;
    const key = (rz * S + rx) * 4 + side;
    const cur = faces.get(key);
    if (cur) {
      if (!cur.style) cur.style = style;
      // What stands there says the era; a lot only until something is built on it.
      if (built) cur.era = era;
      cur.door ||= door;
      cur.shop ||= shop;
    } else faces.set(key, { style, door, shop, era });
  };
  for (const lot of mirror.lots.values()) {
    const [fx, fz] = facing(lot.rot as Rot4);
    const side = (lot.rot + 2) % 4;
    const inLot = (x: number, z: number): boolean =>
      x >= lot.x && x < lot.x + lot.w && z >= lot.z && z < lot.z + lot.d;
    for (let z = lot.z; z < lot.z + lot.d; z++)
      for (let x = lot.x; x < lot.x + lot.w; x++)
        if (!inLot(x + fx, z + fz))
          addFace(x + fx, z + fz, side, lot.style ?? '', false, false, placeEraAt(town, x, z), false);
  }
  for (const b of mirror.buildings.values()) {
    if (b.stage !== 'built') continue;
    const def = drawDef(b.def);
    if (!def) continue;
    const rot = b.rot as Rot4;
    const [fx, fz] = facing(rot);
    const side = (rot + 2) % 4;
    const [w, d] = footprintSize(def, rot);
    const trade = b.trade ? content.tradeById.get(b.trade) : undefined;
    const kit = trade ? artKitId(trade.look) : artKitId(def.art);
    const shop = SHOP_KITS.includes(kit);
    const front = entranceTiles(def, b.x, b.z, rot).front;
    for (let z = b.z; z < b.z + d; z++)
      for (let x = b.x; x < b.x + w; x++) {
        if (mirror.occupant(x + fx, z + fz) === b.id) continue;
        const door = front[0] === x + fx && front[1] === z + fz;
        addFace(
          x + fx,
          z + fz,
          side,
          b.style ?? '',
          door,
          door && shop,
          LAMP_ERA_PIN ?? b.era ?? 'old',
          true,
        );
      }
  }

  // 2. Candidate road tiles in a stable order, with straight-run positions.
  const tiles = new Set<number>();
  for (const key of faces.keys()) tiles.add(key >> 2);
  const order = [...tiles].sort((a, b) => a - b);
  const straight = (x: number, z: number): 0 | 1 | 2 => {
    // 1: runs along x; 2: runs along z; 0: a junction, a corner, a lone tile or no road.
    if (road(x, z) < Road.path) return 0;
    const l = road(x - 1, z) > 0;
    const r = road(x + 1, z) > 0;
    const u = road(x, z - 1) > 0;
    const d = road(x, z + 1) > 0;
    // Through on one axis and not the other: a straight tile, on a road one or more tiles wide.
    if (l && r && !(u && d)) return 1;
    if (u && d && !(l && r)) return 2;
    if (l && r) return 0;
    const h = l || r;
    const v = u || d;
    return h === v ? 0 : h ? 1 : 2;
  };
  const dist = (mx: number, mz: number, x: number, z: number): number => Math.hypot(mx - x, mz - z);

  /** Decor (lights count more) too near a spot. */
  const blocked = (x: number, z: number): boolean => {
    for (const d of mirror.decorNear(x * TILE_FP, z * TILE_FP, LAMP_CLEARANCE * TILE_FP)) {
      const dd = dist(d.fx / TILE_FP, d.fz / TILE_FP, x, z);
      const tags = content.decorById.get(d.def)?.tags;
      if (dd < DECOR_CLEARANCE) return true;
      if (dd < LAMP_CLEARANCE && (tags?.includes('light') || tags?.includes('lantern'))) return true;
    }
    return false;
  };

  /** Tiles from the first straight tile of the run (memoized: a run is walked once). */
  const pos = new Map<number, number>();
  const runPos = (x: number, z: number, ax: number, az: number, axis: number): number => {
    const chain: number[] = [];
    let cx = x;
    let cz = z;
    let base = -1;
    for (;;) {
      const key = cz * S + cx;
      const known = pos.get(key);
      if (known !== undefined) {
        base = known;
        break;
      }
      chain.push(key);
      cx -= ax;
      cz -= az;
      if (straight(cx, cz) !== axis) break;
    }
    for (let i = chain.length - 1; i >= 0; i--) pos.set(chain[i]!, ++base);
    return pos.get(z * S + x)!;
  };

  const out: StreetPiece[] = [];
  const placed = new Set<number>();
  const lampLike = (kit: string): boolean => kit === 'street-lamp' || kit === 'lantern' || kit === 'gas-lamp';
  /** Puts a style's piece as the street's era has it (`eraPiece`), a lamp with its light. */
  const put = (styleKit: string, x: number, z: number, side: number, seed: number, era: Era): boolean => {
    if (blocked(x, z)) return false;
    const kit = eraPiece(styleKit, era);
    const lamp = lampLike(kit);
    // A gas lamp burns gas wherever it stands; an older lamp burns its place's light.
    const light = !lamp ? 'old' : kit === 'gas-lamp' ? (LAMP_ERA_PIN ?? 'steam') : lampEraAt(town, x, z);
    out.push({ kit, x, z, rot: SIDE_ROT[side]!, seed, lamp, ...(light !== 'old' && { light }) });
    return true;
  };

  /** Lamps that fell on a doorstep or a blocked spot, by line and side: the run position they wanted. */
  const owing = new Map<number, number>();
  for (const idx of order) {
    const tx = idx % S;
    const tz = (idx - tx) / S;
    const axis = straight(tx, tz);
    const cls = road(tx, tz);
    if (!axis || cls < Road.lane) continue;
    if (flags && (flags[idx]! & Flags.stairs) !== 0) continue;
    if (mirror.water(tx, tz) > 0) continue;
    // Position along the run (from the first straight tile).
    const ax = axis === 1 ? 1 : 0;
    const az = axis === 1 ? 0 : 1;
    const k = runPos(tx, tz, ax, az, axis);
    const sides = axis === 1 ? [0, 2] : [1, 3];
    const fronted = sides.filter((s) => faces.has(idx * 4 + s));
    if (!fronted.length) continue;
    const laneScale = cls === Road.lane ? 2 : 1;

    // Lamps: a stable count along the run, alternating sides. A lamp whose tile is a door's front
    // (every other tile of a row of two-wide homes) or is blocked moves on to the run's next free
    // tile on that side, so a row's lamps never all fall on doorsteps.
    let lampSide = -1;
    const line = axis === 1 ? tz * 2 : tx * 2 + 1;
    for (const s of fronted) {
      const f = faces.get(idx * 4 + s)!;
      const st = STYLES[f.style] ?? STYLES.village!;
      if (st.streetsOnly && cls < Road.street) continue;
      const owedKey = line * 4 + s;
      const owed = owing.get(owedKey);
      if (owed === undefined || k - owed > 2) {
        owing.delete(owedKey);
        const every = st.every * laneScale;
        const off = every >> 1;
        if (k < off || (k - off) % every !== 0) continue;
        const j = (k - off) / every;
        const want = sides[j % 2]!;
        if (s !== want && fronted.includes(want)) continue;
      }
      const x = tx + 0.5 + DIRS[s]![0] * (0.5 - CURB);
      const z = tz + 0.5 + DIRS[s]![1] * (0.5 - CURB);
      if (f.door || !put(st.lamp, x, z, s, Math.floor(hash01(tx, tz, s) * 65535), f.era)) {
        if (owed === undefined) owing.set(owedKey, k);
        continue;
      }
      owing.delete(owedKey);
      lampSide = s;
      placed.add(idx * 4 + s);
      break;
    }

    // Fillers and door bollards, per fronted side.
    for (const s of fronted) {
      const f = faces.get(idx * 4 + s)!;
      const st = STYLES[f.style] ?? STYLES.village!;
      const key = idx * 4 + s;
      const cx = tx + 0.5 + DIRS[s]![0] * (0.5 - CURB);
      const cz = tz + 0.5 + DIRS[s]![1] * (0.5 - CURB);
      if (f.door) {
        // A pair or none: a lone bollard by a door (its twin blocked by decor) reads as a mistake.
        if (f.shop && st.doorBollards) {
          const pair = [-0.3, 0.3].map((e) => [cx + e * ax, cz + e * az] as const);
          if (pair.every(([px, pz]) => !blocked(px, pz)))
            for (const [px, pz] of pair) put('bollard', px, pz, s, 0, f.era);
        }
        continue;
      }
      if (placed.has(key) || lampSide === s) continue;
      // No two fillers on neighboring tiles of one side, and none right beside a lamp.
      if (placed.has(((tz - az) * S + (tx - ax)) * 4 + s)) continue;
      let u = hash01(tx, tz, s, 1);
      let chance = 0;
      let kit = '';
      for (const [fk, c] of st.fillers) {
        chance += c / laneScale;
        if (u < chance) {
          kit = fk;
          break;
        }
      }
      if (!kit && cls === Road.avenue) {
        u = hash01(tx, tz, s, 2);
        if (u < AVENUE_BENCH) kit = 'bench';
      }
      if (!kit) continue;
      const jitter = (hash01(tx, tz, s, 3) - 0.5) * 0.2;
      const seed = Math.floor(hash01(tx, tz, s, 4) * 65535);
      if (put(kit, cx + jitter * ax, cz + jitter * az, s, seed, f.era)) placed.add(key);
      // Avenue benches stand in facing pairs.
      if (kit === 'bench' && cls === Road.avenue) {
        const o = (s + 2) % 4;
        const okey = idx * 4 + o;
        if (fronted.includes(o) && !placed.has(okey) && lampSide !== o) {
          const px = tx + 0.5 + DIRS[o]![0] * (0.5 - CURB) + jitter * ax;
          const pz = tz + 0.5 + DIRS[o]![1] * (0.5 - CURB) + jitter * az;
          if (put('bench', px, pz, o, seed ^ 1, faces.get(okey)?.era ?? f.era)) placed.add(okey);
        }
      }
    }
  }
  return out.sort((a, b) => a.z - b.z || a.x - b.x || (a.kit < b.kit ? -1 : a.kit > b.kit ? 1 : 0));
}

/** The light discs of the lamps, in piece order, each in its own light's color. */
export function streetDiscs(pieces: readonly StreetPiece[]): LightDisc[] {
  const [radius, intensity] = STREET_LAMP_SHAPE;
  const out: LightDisc[] = [];
  for (const p of pieces)
    if (p.lamp) out.push({ x: p.x, z: p.z, radius, color: LAMP_COLORS[p.light ?? 'old'], intensity });
  return out;
}

/**
 * The batch key of a piece: its kit, and for a lamp of an older kit burning a later light (a
 * lantern in a gas-lit district) that light, since its glass is built to burn it. A gas lamp's own
 * light is its kit's.
 */
export function pieceKey(p: Pick<StreetPiece, 'kit' | 'light'>): string {
  return p.light && p.light !== 'old' && p.kit !== 'gas-lamp' ? `${p.kit}~${p.light}` : p.kit;
}

/**
 * The look a street's bench has: the one a player's bench would have on that spot (`decorVariant`), so a
 * corner of town has one joiner whoever set the bench out. Other pieces have one look.
 */
export function pieceLook(p: Pick<StreetPiece, 'kit' | 'x' | 'z'>): number {
  return p.kit === 'bench' ? decorVariant('bench', Math.round(p.x * TILE_FP), Math.round(p.z * TILE_FP)) : 0;
}

const up = new Vector3(0, 1, 0);
const q = new Quaternion();
const pos = new Vector3();
const scl = new Vector3(1, 1, 1);

/** A piece's light when it burns none. */
const UNLIT = 'unlit';
/** How often, at most, placements are recomputed after the town changed (seconds). */
const RECHECK = 0.5;

/** Street furniture: one batched draw for every piece, near or far level by distance, lamps lit. */
export function streetLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let batch: KeyedBatch | null = null;
  let pieces: StreetPiece[] = [];
  const levels: Level[] = [];
  const matrices: Matrix4[] = [];
  let dirty = true;
  let levelsDirty = true;
  let wrote = false;
  let lastDetail = -1;
  const lastCam = new Vector3(Infinity, 0, 0);
  // Buildings change many times a second in a growing town (a resident moves in, a counter ticks):
  // placements are recomputed at most every `RECHECK` seconds, in frame(), when something changed.
  let pending = false;
  let since = RECHECK;

  /** The lamp eras the pieces were placed with, and the signals they were read from. */
  let townKey = '';
  let townValley: Era = 'old';
  let seenEra: unknown;
  let seenDistricts: unknown;

  /** The lamps are out: past midnight in a town that has settled on the dark. */
  let dark = false;

  const geometry = (key: string, level: Level): BufferGeometry => {
    const [plain, look] = key.split('^');
    const [name, light] = plain!.split('~');
    const def = STREET_KITS[name!]!;
    const kit = kitById.get(def.kit);
    if (!kit) throw new Error(`no kit ${def.kit} for ${key} ${kitById.size}`);
    const params = {
      ...def.params,
      ...(light && (light === UNLIT ? { flame: 'off' } : { light })),
      ...(look && { variant: Number(look) }),
    };
    return kit.build({
      ...(Object.keys(params).length ? { params } : {}),
      ...(level === 'low' ? { lod: 'low' } : {}),
    });
  };

  function rebuild(): boolean {
    if (!ctx || !batch) return false;
    const town = lampTown(ctx.mirror, ctx.mirror.tick.value);
    townKey = town.key;
    townValley = town.valley;
    seenEra = ctx.mirror.era.value;
    seenDistricts = ctx.mirror.districts.value;
    const next = streetFurniture(ctx.mirror, town);
    const same =
      next.length === pieces.length &&
      next.every((p, i) => {
        const o = pieces[i]!;
        return o.kit === p.kit && o.x === p.x && o.z === p.z && o.rot === p.rot && o.light === p.light;
      });
    if (same && !dirty) return false;
    for (const id of batch.ids()) batch.remove(id);
    pieces = next;
    levels.length = 0;
    matrices.length = 0;
    for (const p of pieces) {
      pos.set(p.x, groundY(ctx.mirror, p.x, p.z), p.z);
      q.setFromAxisAngle(up, (-p.rot * 2 * Math.PI) / 64);
      matrices.push(new Matrix4().compose(pos, q, scl));
      levels.push('high');
    }
    levelsDirty = true;
    dirty = false;
    plantPots();
    if (ctx.env) {
      if (ctx.env.lightWriter.set(STREET_LIGHT_SOURCE, dark ? [] : streetDiscs(pieces))) wrote = true;
    }
    return true;
  }

  /** What somebody has planted in each of the street's pots, by the place it stands (`plantingBoard.ts`). */
  function plantPots(): void {
    if (!ctx) return;
    const board = plantingBoard(ctx.mirror);
    const standing = new Set<string>();
    pieces.forEach((p, i) => {
      if (p.kit !== 'planter') return;
      const [fx, fz] = [Math.round(p.x * TILE_FP), Math.round(p.z * TILE_FP)];
      const id = `street:${fx},${fz}`;
      standing.add(id);
      board.set(
        id,
        decorPlants('planter', 0, decorPlanting('planter', fx, fz)),
        matrices[i]!,
        placeHash(fx, fz, 5),
      );
    });
    board.retain('street:', standing);
  }

  /** Puts the lamps out at midnight, or finds them lit again, when the town has settled so. */
  function douse(): boolean {
    if (!ctx?.env) return false;
    const { hour } = ctx.env.shown;
    const now = hour < 6.5 && customIn(ctx.mirror, 'lamps-out-at-midnight') !== undefined;
    if (now === dark) return false;
    dark = now;
    ctx.env.lightWriter.set(STREET_LIGHT_SOURCE, dark ? [] : streetDiscs(pieces));
    levelsDirty = true;
    return true;
  }

  /** Puts every piece in the batch at its level (nearest level by the camera when there is one). */
  function place(): boolean {
    if (!ctx || !batch) return false;
    const env = ctx.env;
    const detail = env?.detailDistance ?? Infinity;
    let changed = false;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i]!;
      let level: Level = 'high';
      if (env) {
        const d = Math.hypot(env.camera.position.x - p.x, env.camera.position.y, env.camera.position.z - p.z);
        level = levelFor(batch.has(i) ? levels[i] : undefined, d, detail);
      }
      levels[i] = level;
      const look = pieceLook(p);
      const lit = dark && p.lamp ? `${p.kit}~${UNLIT}` : pieceKey(p);
      const kit = look ? `${lit}^${look}` : lit;
      const key = `${kit}:${level}`;
      if (batch.set(i, key, () => geometry(kit, level), matrices[i]!)) changed = true;
    }
    return changed;
  }

  return {
    id: 'street',
    init(c) {
      ctx = c;
      batch = new KeyedBatch(c.scene, c.material, 64, 40_000);
      batch.mesh.name = 'street';
      dirty = true;
      rebuild();
      place();
      c.invalidate();
    },
    update(change) {
      if (!ctx) return;
      if (change.full) {
        dirty = true;
        pending = false;
        if (rebuild()) {
          place();
          ctx.invalidate();
        }
      } else if (
        change.village ||
        change.buildings ||
        change.decor ||
        change.rects.has('road') ||
        change.rects.has('district')
      )
        pending = true;
    },
    frame(dt) {
      if (!ctx || !batch) return false;
      since += dt;
      let drew = false;
      // A district's style or policy, or the valley's lamps taking the new era's light, moves lamps.
      const m = ctx.mirror;
      if (m.districts.value !== seenDistricts || m.era.value !== seenEra) {
        seenDistricts = m.districts.value;
        seenEra = m.era.value;
        if (lampTown(m, m.tick.value).key !== townKey) pending = true;
      } else if (valleyLampEra(m, m.tick.value) !== townValley) pending = true;
      if (pending && since >= RECHECK) {
        pending = false;
        since = 0;
        if (rebuild()) {
          levelsDirty = true;
          drew = true;
        }
      }
      if (!ctx.env) return drew;
      if (douse()) drew = true;
      drew = drew || wrote;
      wrote = false;
      const env = ctx.env;
      const moved = env.camera.position.distanceTo(lastCam) > 1.5;
      if (levelsDirty || moved || env.detailDistance !== lastDetail) {
        lastCam.copy(env.camera.position);
        lastDetail = env.detailDistance;
        levelsDirty = false;
        if (place()) drew = true;
      }
      return drew;
    },
    dispose() {
      ctx?.env?.lightWriter.clear(STREET_LIGHT_SOURCE);
      batch?.dispose();
      batch = null;
      pieces = [];
    },
  };
}
