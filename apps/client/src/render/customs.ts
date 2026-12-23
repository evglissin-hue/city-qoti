// What the town's customs look like (docs/spec/23-two-at-the-table.md, 5): for every petition settled, one
// small thing in the street, and the board outside the hall they are nailed to. A pure plan of the shared
// Mirror through seeded hashes, so both seats see the same slate by the same door; nothing here writes sim
// state. `layers/customs.ts` draws it, `customPoses.ts` puts the people in it, and what a custom does to
// something the town already has (its bell, its lamps, its shutters, its carts) that thing's own module asks
// for (state/settled.ts).
import {
  anchorsFor,
  artKitId,
  BATHING_TREAD,
  bathingTreads,
  type AnchorPoint,
  type BoardPapers,
  type CustomPiece,
  INN_LAMP,
  type KitAnchors,
  kitById,
  TOLL_LAMP,
  WATTLE_RUN,
} from '@qoti/art';
import { content } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  DECOR_ROTATIONS,
  entranceTiles,
  footprintSize,
  MAP_SIZE,
  Road,
  TILE_FP,
  type BuildingView,
  type DecorView,
  type MeetingView,
  type Rot4,
  type SettledCustom,
} from '@qoti/sim';
import type { Matrix4 } from 'three';
import { Vector3 } from 'three';
import { fpToWorld, hash2 } from './coords';
import { drawDef } from './defs';
import { openTile } from './festivalGround';
import { buildingMatrix, standLevel } from './kitGeometry';
import { dayOf, doorstepTiles, propTile, type MomentReads, type Spot } from './moments';
import { groundY, WATER_Y, type SurfaceReader } from './surface';

const S = MAP_SIZE;

/** The Mirror's reads the plan needs (a structural slice, so tests can fake it). */
export interface CustomReads extends MomentReads {
  readonly meeting: { readonly value: MeetingView | null };
  readonly decor: ReadonlyMap<number, DecorView>;
}

/**
 * When a thing is out: always, by night, on the sixth day while the stalls would be open, while snow lies,
 * or on a warm afternoon.
 */
export type When = 'always' | 'night' | 'sixth' | 'snow' | 'warm';

/** One thing that stands somewhere. */
export interface Placed {
  /** One of the customs' own pieces, or a kit's by its id. */
  piece: CustomPiece | `kit:${string}`;
  x: number;
  z: number;
  /** Its height in the world, for what hangs on a wall; absent, it stands on the ground. */
  y?: number;
  heading: number;
  seed: number;
  when: When;
  size?: number;
}

/** A run laid along the ground: a wheel rut, stones worn smooth, a lane swept bare, snow banked at its side. */
export interface Strip {
  look: 'rut' | 'worn' | 'swept' | 'sweptStone' | 'bank';
  a: [x: number, z: number];
  b: [x: number, z: number];
  half: number;
  when: When;
}

/** A washing line across a street, peg to peg. */
export interface StreetLine {
  a: [x: number, z: number];
  b: [x: number, z: number];
  /** The height of its pegs in the world. */
  y: number;
  seed: number;
}

/** The bathing steps: where the top one is, the way down from it, and how far down the river lies. */
export interface Steps {
  x: number;
  y: number;
  z: number;
  heading: number;
  drop: number;
}

/** A cloth tied over a stall. */
export interface StallCloth {
  x: number;
  y: number;
  z: number;
  heading: number;
  w: number;
  h: number;
  seed: number;
}

/** A light that burns by night. */
export interface Glow {
  x: number;
  z: number;
  radius: number;
  color: number;
  intensity: number;
}

/** Hens somewhere they are not kept: a rectangle of ground, in tiles. */
export interface HenYard {
  rect: [x0: number, z0: number, x1: number, z1: number];
  count: number;
  seed: number;
}

export interface CustomsPlan {
  placed: Placed[];
  strips: Strip[];
  lines: StreetLine[];
  cloths: StallCloth[];
  steps: Steps[];
  glows: Glow[];
  hens: HenYard[];
}

// --- Which customs the town has ----------------------------------------------------------------------

/**
 * Where the customs show that bend something the town has already, rather than put something new in it.
 * A test holds this and the plan's own list to every custom there is.
 */
export const SHOWN_IN: Readonly<Record<string, string>> = {
  'bell-on-the-hour': 'audio/bells.ts: the hall bell strikes every hour',
  'bench-where-two-ask': 'the sim: a bench goes up every season, where two friends asked for it',
  'hour-called': 'layers/watchman.ts: a bigger lantern, and a call that carries',
  'let-them-sleep': 'layers/watchman.ts: a round without a word',
  'lamps-out-at-midnight': 'layers/lights.ts and layers/street.ts: the lamps go out at twelve',
  'music-till-eleven': 'customPoses.ts: a fiddler by the tavern door, and the walk home after',
  'shutters-at-nine': 'homes.ts: every shutter goes to at nine',
  'swim-anywhere': 'customPoses.ts: heads in the water (their clothes are in the plan)',
};

// --- Buildings, their doors and their walls ----------------------------------------------------------

interface Frame {
  b: BuildingView;
  matrix: Matrix4;
  anchors: KitAnchors;
  door: AnchorPoint;
  /** How far in from the door's anchor the front wall stands (0 or less, in tiles). */
  wall: number;
}

type GroundReader = MomentReads & Parameters<typeof standLevel>[0] & SurfaceReader;

/** A building with the points its kit gives its door, its sills and its wall. */
function frameOf(m: CustomReads, b: BuildingView): Frame | null {
  const def = drawDef(b.def);
  if (!def) return null;
  const trade = b.trade ? content.tradeById.get(b.trade) : undefined;
  const art = trade ? trade.look : def.art;
  const kit = kitById.get(artKitId(art));
  if (!kit) return null;
  const anchors = anchorsFor(kit, {
    size: def.size,
    entrance: def.entrance,
    ...(art.params ? { params: art.params } : {}),
  });
  if (!anchors.door) return null;
  const door = anchors.door;
  const level = standLevel(m as unknown as GroundReader, b.def, b.x, b.z, b.rot);
  const [fx, fz] = door.facing;
  let wall = -0.3;
  for (const s of anchors.sills ?? [])
    if (s.facing[0] === fx && s.facing[1] === fz)
      wall = Math.max(wall, (s.at[0] - door.at[0]) * fx + (s.at[2] - door.at[2]) * fz);
  return { b, matrix: buildingMatrix(b.def, b.x, b.z, b.rot, level), anchors, door, wall };
}

const point = new Vector3();
const way = new Vector3();

/**
 * A point by one of a building's anchors: `u` along the front (to the right, seen from inside looking
 * out), `v` out from it, facing out. `y` is its height over the building's foot; absent, it stands on the
 * ground there.
 */
function by(f: Frame, p: AnchorPoint, u: number, v: number, y?: number): Spot & { y?: number } {
  const [fx, fz] = p.facing;
  point.set(p.at[0] + fz * u + fx * v, y ?? 0, p.at[2] - fx * u + fz * v).applyMatrix4(f.matrix);
  way.set(fx, 0, fz).transformDirection(f.matrix);
  const spot = { x: point.x, z: point.z, heading: Math.atan2(way.x, way.z) };
  return y === undefined ? spot : { ...spot, y: point.y };
}

/** A point of a building's own ground, by its kit's measures. */
function inside(f: Frame, x: number, z: number): [number, number] {
  point.set(x, 0, z).applyMatrix4(f.matrix);
  return [point.x, point.z];
}

/** The buildings that stand and answer to `ok`, by id, so both seats list them alike. */
function built(m: CustomReads, ok: (b: BuildingView) => boolean): BuildingView[] {
  return [...m.buildings.values()].filter((b) => b.stage === 'built' && ok(b)).sort((a, b) => a.id - b.id);
}

const isHome = (b: BuildingView): boolean => !!content.buildingById.get(b.def)?.housing;

/** A shop, a workshop or an inn: a door with something behind it to buy. Not a farm, and not a stall. */
const isShop = (b: BuildingView): boolean =>
  (!!b.trade && b.def !== 'farmstead') || b.def === 'trading-post' || b.def === 'post-office';

const isStall = (b: BuildingView): boolean => b.def === 'market-stall' || b.def === 'market-square';

/** The market's stalls, by id: the middle of each one's front, and the way out from it. */
export function stallsOf(m: CustomReads): { x: number; z: number; dx: number; dz: number }[] {
  return built(m, isStall).flatMap((b) => {
    const f = frameOf(m, b);
    if (!f) return [];
    const at = by(f, f.door, 0, 0);
    return [{ x: at.x, z: at.z, dx: Math.round(Math.sin(at.heading)), dz: Math.round(Math.cos(at.heading)) }];
  });
}

/** Where the town is: its hall, or the middle of its homes. */
export function heartOf(m: CustomReads): { x: number; z: number } {
  const hall = built(m, (b) => b.def === 'town-hall')[0];
  if (hall) return { x: hall.x + 2, z: hall.z + 2 };
  const homes = built(m, isHome);
  if (homes.length === 0) return { x: S / 2, z: S / 2 };
  return {
    x: homes.reduce((t, h) => t + h.x, 0) / homes.length,
    z: homes.reduce((t, h) => t + h.z, 0) / homes.length,
  };
}

// --- Lanes ------------------------------------------------------------------------------------------

const roadAt = (m: CustomReads, x: number, z: number): number =>
  x < 0 || z < 0 || x >= S || z >= S || m.occupant(x, z) !== 0 ? 0 : m.road(x, z);

/** Which way a road tile runs: 1 along x, 2 along z, 0 for a crossing, a corner or none. */
export function runsAlong(m: CustomReads, x: number, z: number): 0 | 1 | 2 {
  if (roadAt(m, x, z) === 0) return 0;
  const l = roadAt(m, x - 1, z) > 0;
  const r = roadAt(m, x + 1, z) > 0;
  const u = roadAt(m, x, z - 1) > 0;
  const d = roadAt(m, x, z + 1) > 0;
  if ((l || r) && !u && !d) return 1;
  if ((u || d) && !l && !r) return 2;
  return 0;
}

/** Every lane tile within reach of the town's heart, nearest first, a step on dry ground. */
function lanesNear(m: CustomReads, reach: number, most: number): [number, number][] {
  const c = heartOf(m);
  const out: { x: number; z: number; d: number }[] = [];
  const x0 = Math.max(0, Math.floor(c.x - reach));
  const x1 = Math.min(S - 1, Math.ceil(c.x + reach));
  const z0 = Math.max(0, Math.floor(c.z - reach));
  const z1 = Math.min(S - 1, Math.ceil(c.z + reach));
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      if (roadAt(m, x, z) < Road.path || m.water(x, z) !== 0) continue;
      const d = (x + 0.5 - c.x) ** 2 + (z + 0.5 - c.z) ** 2;
      if (d <= reach * reach) out.push({ x, z, d });
    }
  out.sort((a, b) => a.d - b.d || a.z - b.z || a.x - b.x);
  return out.slice(0, most).map((t) => [t.x, t.z]);
}

/** The straight of street a tile is in, end to end. */
export function streetThrough(
  m: CustomReads,
  tile: number,
  most = 16,
): { along: 1 | 2; tiles: [number, number][] } {
  const x = tile % S;
  const z = Math.floor(tile / S);
  const reach = (dx: number, dz: number): number => {
    let n = 0;
    while (n < most && roadAt(m, x + dx * (n + 1), z + dz * (n + 1)) > 0) n++;
    return n;
  };
  const w = reach(-1, 0);
  const e = reach(1, 0);
  const n = reach(0, -1);
  const s = reach(0, 1);
  const tiles: [number, number][] = [];
  if (w + e >= n + s) {
    for (let i = -w; i <= e; i++) tiles.push([x + i, z]);
    return { along: 1, tiles };
  }
  for (let i = -n; i <= s; i++) tiles.push([x, z + i]);
  return { along: 2, tiles };
}

/** The tile in front of a building's door. */
function frontOf(b: BuildingView): [number, number] | null {
  const def = content.buildingById.get(b.def);
  return def ? (entranceTiles(def, b.x, b.z, b.rot as Rot4).front as [number, number]) : null;
}

// --- The river -------------------------------------------------------------------------------------

/** A dry tile with open water beside it and beyond, and which way the water is. */
export interface Bank {
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/** The river's banks near the town, nearest first: where somebody could walk in. */
export function banksNear(m: CustomReads, reach = 40): Bank[] {
  const c = heartOf(m);
  const wet = (x: number, z: number): boolean =>
    x >= 0 && z >= 0 && x < S && z < S && m.water(x, z) !== 0 && m.road(x, z) === 0 && m.occupant(x, z) === 0;
  const out: (Bank & { d: number })[] = [];
  for (let z = Math.max(1, Math.floor(c.z - reach)); z <= Math.min(S - 2, c.z + reach); z++)
    for (let x = Math.max(1, Math.floor(c.x - reach)); x <= Math.min(S - 2, c.x + reach); x++) {
      if (!propTile(m, x + 0.5, z + 0.5)) continue;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (!wet(x + dx, z + dz) || !wet(x + dx * 2, z + dz * 2)) continue;
        out.push({ x, z, dx, dz, d: (x - c.x) ** 2 + (z - c.z) ** 2 });
        break;
      }
    }
  return out.sort((a, b) => a.d - b.d || a.z - b.z || a.x - b.x);
}

/** A few of the banks, spread out, picked by a hash: where the clothes are left and the heads bob. */
export function bathingPlaces(m: CustomReads, most = 7): Bank[] {
  const near = banksNear(m).slice(0, 90);
  const order = near
    .map((b, i) => ({ b, k: i / near.length + hash2(b.x, b.z, 53) * 0.8 }))
    .sort((p, q) => p.k - q.k || p.b.z - q.b.z || p.b.x - q.b.x);
  const out: Bank[] = [];
  for (const { b } of order) {
    if (out.length >= most) break;
    if (out.every((o) => Math.abs(o.x - b.x) + Math.abs(o.z - b.z) >= 3)) out.push(b);
  }
  return out;
}

// --- What each custom puts in the street ------------------------------------------------------------

type Show = (m: CustomReads, c: SettledCustom, out: CustomsPlan) => void;

const LAMP = 0xffc977;

const treeStays: Show = (m, c, out) => {
  // While the tree stands: the players may still take it down themselves.
  if (c.tile === undefined || (m.layers.tree?.[c.tile] ?? 0) === 0) return;
  const x = (c.tile % S) + 0.5;
  const z = Math.floor(c.tile / S) + 0.5;
  out.placed.push({ piece: 'stoneRing', x, z, heading: 0, seed: c.tile, when: 'always' });
};

const laneWidened: Show = (m, c, out) => {
  if (c.tile === undefined) return;
  const tx = c.tile % S;
  const tz = Math.floor(c.tile / S);
  if (m.occupant(tx, tz) !== 0 || m.road(tx, tz) !== 0 || (m.layers.tree?.[c.tile] ?? 0) !== 0) return;
  // The side the lane is on: the stump keeps back from it, and two barrows stop between the two.
  const side = (
    [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ] as const
  ).find(([dx, dz]) => m.road(tx + dx, tz + dz) > 0) ?? [0, 1];
  const [dx, dz] = side;
  const x = tx + 0.5;
  const z = tz + 0.5;
  out.placed.push({
    piece: 'stump',
    x: x - dx * 0.2,
    z: z - dz * 0.2,
    heading: 0,
    seed: c.tile,
    when: 'always',
  });
  const along = Math.atan2(dz, -dx);
  for (const [i, off] of [0.24, 0.47].entries())
    out.placed.push({
      piece: 'kit:yard-wheelbarrow',
      x: x + dx * off + dz * (i ? 0.08 : -0.02),
      z: z + dz * off + dx * (i ? 0.08 : -0.02),
      heading: along + (i ? 0.12 : -0.05),
      seed: 3 + i,
      when: 'always',
      size: 1.15,
    });
};

/** A free tile beside a building for something about a tile wide, nearest its door but not before it. */
function besideOf(m: CustomReads, b: BuildingView, taken: ReadonlySet<number>): Spot | null {
  const def = content.buildingById.get(b.def);
  const front = frontOf(b);
  if (!def || !front) return null;
  const [w, d] = footprintSize(def, b.rot as Rot4);
  const lots = (m.layers as { lot?: ArrayLike<number> }).lot;
  let best: Spot | null = null;
  let bestK = Infinity;
  for (let z = b.z - 1; z <= b.z + d; z++)
    for (let x = b.x - 1; x <= b.x + w; x++) {
      const ox = x < b.x ? -1 : x >= b.x + w ? 1 : 0;
      const oz = z < b.z ? -1 : z >= b.z + d ? 1 : 0;
      if ((ox === 0) === (oz === 0)) continue;
      if ((x === front[0] && z === front[1]) || taken.has(z * S + x)) continue;
      if (!propTile(m, x + 0.5, z + 0.5) || (lots?.[z * S + x] ?? 0) !== 0) continue;
      const k = Math.abs(x - front[0]) + Math.abs(z - front[1]) + hash2(x, z, 61) * 0.5;
      if (k >= bestK) continue;
      bestK = k;
      best = { x: x + 0.5, z: z + 0.5, heading: Math.atan2(ox, oz) };
    }
  return best;
}

const farms = (m: CustomReads, most: number): BuildingView[] =>
  built(m, (b) => b.def === 'farmstead').slice(0, most);

const hensAbout: Show = (m, _c, out) => {
  // Along the lane before each farm and, being hens, along a lane or two where nobody asked them.
  for (const f of farms(m, 6)) {
    const at = frontOf(f);
    if (!at) continue;
    const { along, tiles } = streetThrough(m, at[1] * S + at[0], 3);
    if (tiles.length < 2) continue;
    out.hens.push({ rect: yardOver(along, tiles), count: 4, seed: f.id });
  }
  for (const [i, [x, z]] of lanesNear(m, 20, 400)
    .filter(([lx, lz]) => runsAlong(m, lx, lz) !== 0 && hash2(lx, lz, 67) < 0.05)
    .slice(0, 4)
    .entries()) {
    const { along, tiles } = streetThrough(m, z * S + x, 2);
    if (tiles.length >= 3) out.hens.push({ rect: yardOver(along, tiles), count: 3, seed: 9000 + i });
  }
};

function yardOver(along: 1 | 2, tiles: readonly [number, number][]): HenYard['rect'] {
  const [ax, az] = tiles[0]!;
  const [bx, bz] = tiles[tiles.length - 1]!;
  // The lane and a little of its verge on both sides.
  return along === 1 ? [ax, az - 0.15, bx + 1, bz + 1.15] : [ax - 0.15, az, bx + 1.15, bz + 1];
}

const hensKept: Show = (m, _c, out) => {
  const taken = new Set<number>();
  for (const f of farms(m, 10)) {
    const at = besideOf(m, f, taken);
    if (!at) continue;
    taken.add(Math.floor(at.z) * S + Math.floor(at.x));
    out.placed.push({ piece: 'wattleRun', ...at, seed: f.id, when: 'always' });
    const turned = Math.abs(Math.sin(at.heading)) > 0.5;
    const hx = (turned ? WATTLE_RUN[1] : WATTLE_RUN[0]) - 0.09;
    const hz = (turned ? WATTLE_RUN[0] : WATTLE_RUN[1]) - 0.09;
    out.hens.push({ rect: [at.x - hx, at.z - hz, at.x + hx, at.z + hz], count: 3, seed: f.id });
  }
};

const bakers = (m: CustomReads): Frame[] =>
  built(m, (b) => b.trade === 'baker')
    .map((b) => frameOf(m, b))
    .filter((f) => f !== null);

const onePrice: Show = (m, _c, out) => {
  for (const f of bakers(m))
    out.placed.push({
      piece: 'priceBoard',
      ...by(f, f.door, 0, f.wall + 0.03, 0.66),
      seed: 1,
      when: 'always',
      size: 1.2,
    });
};

const ownPrice: Show = (m, _c, out) => {
  for (const f of bakers(m))
    out.placed.push({
      piece: 'slate',
      ...by(f, f.door, 0.46, -0.02),
      seed: f.b.id,
      when: 'always',
      size: 1.1,
    });
};

/** The nearest wall across a verge from a street tile, or null: where a line can be made fast. */
function wallFrom(m: CustomReads, x: number, z: number, dx: number, dz: number): [number, number] | null {
  for (let i = 1; i <= 3; i++) {
    const tx = x + dx * i;
    const tz = z + dz * i;
    if (tx < 0 || tz < 0 || tx >= S || tz >= S) return null;
    if (m.occupant(tx, tz) === 0) continue;
    // Its near face, and a hand's breadth in, where the drawn wall is.
    return [x + 0.5 + dx * (i - 0.5 + 0.16), z + 0.5 + dz * (i - 0.5 + 0.16)];
  }
  return null;
}

/** The end of a line with no window to go to: the trunk of a tree, or a post of its own, or nowhere. */
function farEnd(
  m: CustomReads,
  x: number,
  z: number,
  dx: number,
  dz: number,
): { at: [number, number]; post: boolean } | null {
  const tx = x + dx;
  const tz = z + dz;
  if ((m.layers.tree?.[tz * S + tx] ?? 0) !== 0) return { at: [tx + 0.5, tz + 0.5], post: false };
  if (!propTile(m, tx + 0.5, tz + 0.5)) return null;
  return { at: [x + 0.5 + dx * 0.95, z + 0.5 + dz * 0.95], post: true };
}

const washingAcross: Show = (m, c, out) => {
  if (c.tile === undefined) return;
  const { along, tiles } = streetThrough(m, c.tile);
  const [dx, dz] = along === 1 ? [0, 1] : [1, 0];
  let last = -9;
  for (const [i, [x, z]] of tiles.entries()) {
    if (out.lines.length >= 9 || i - last < 2) continue;
    const a = wallFrom(m, x, z, -dx, -dz);
    const b = wallFrom(m, x, z, dx, dz);
    // From window to window, or from a window to whatever stands across the way.
    if (!a && !b) continue;
    const over = a ? (b ? null : farEnd(m, x, z, dx, dz)) : farEnd(m, x, z, -dx, -dz);
    const from = a ?? over?.at;
    const to = b ?? over?.at;
    if (!from || !to) continue;
    const ground = groundY(m as unknown as SurfaceReader, x + 0.5, z + 0.5);
    out.lines.push({ a: from, b: to, y: ground + 0.86, seed: x * 31 + z });
    if (over?.post)
      out.placed.push({
        piece: 'linePost',
        x: over.at[0],
        z: over.at[1],
        heading: 0,
        seed: 1,
        when: 'always',
      });
    last = i;
  }
};

const washingBehind: Show = (m, c, out) => {
  if (c.tile === undefined) return;
  const run = new Set(streetThrough(m, c.tile).tiles.map(([x, z]) => z * S + x));
  for (const b of built(m, isHome)) {
    const front = frontOf(b);
    if (!front || !run.has(front[1] * S + front[0])) continue;
    const f = frameOf(m, b);
    for (const [i, s] of (f?.anchors.sills ?? []).slice(0, 2).entries())
      out.placed.push({
        piece: 'windowBox',
        ...by(f!, s, 0, 0.0, s.at[1]),
        seed: b.id * 3 + i,
        when: 'always',
        size: 1.15,
      });
  }
};

const sixthClosed: Show = (m, _c, out) => {
  for (const b of built(m, isStall)) {
    const f = frameOf(m, b);
    if (!f) continue;
    const at = by(f, f.door, 0, -0.1, 0);
    const wide = b.def === 'market-square' ? 2.7 : 0.92;
    out.cloths.push({ x: at.x, y: at.y!, z: at.z, heading: at.heading, w: wide, h: 0.64, seed: b.id });
  }
  for (const b of built(m, isShop)) {
    const f = frameOf(m, b);
    if (f)
      out.placed.push({
        piece: 'closedSign',
        ...by(f, f.door, 0.06, -0.02),
        seed: b.id,
        when: 'sixth',
        size: 1.15,
      });
  }
};

const sixthMarket: Show = (m, _c, out) => {
  for (const b of built(m, isStall)) {
    const f = frameOf(m, b);
    if (!f) continue;
    const spots = b.def === 'market-square' ? [-0.95, 0, 0.95] : [0];
    for (const u of spots)
      out.placed.push({
        piece: 'stallFlags',
        ...by(f, f.door, u, -0.06),
        seed: b.id + u * 10,
        when: 'sixth',
      });
  }
};

const swimAnywhere: Show = (m, _c, out) => {
  for (const [i, b] of bathingPlaces(m).entries())
    out.placed.push({
      piece: 'clothes',
      x: b.x + 0.5 + b.dx * 0.1 + (hash2(b.x, b.z, 71) - 0.5) * 0.5 * Math.abs(b.dz),
      z: b.z + 0.5 + b.dz * 0.1 + (hash2(b.x, b.z, 73) - 0.5) * 0.5 * Math.abs(b.dx),
      heading: hash2(b.x, b.z, 79) * Math.PI * 2,
      seed: b.x * 7 + i,
      when: 'warm',
      size: 1.2,
    });
};

/** Where the bathing steps go down: the nearest bank to the town that has room beside it. */
export function stepsAt(m: CustomReads): Bank | null {
  const banks = banksNear(m);
  const dry = new Set(banks.map((b) => b.z * S + b.x));
  // A bank with banks either side is a straight one, where the steps lie square to the water.
  const straight = banks.find(
    (b) => dry.has((b.z + b.dx) * S + b.x + b.dz) && dry.has((b.z - b.dx) * S + b.x - b.dz),
  );
  return straight ?? banks[0] ?? null;
}

/**
 * How a flight of steps lies best on a bank: starting `back` from the middle of its tile (going the way
 * the water is), from as high as the ground is there, with the last step but one at the water's edge and
 * as little of it as can be under the turf.
 */
export function layOn(
  ground: (d: number) => number,
  water: number,
): { back: number; top: number; drop: number } {
  const [deep, down] = BATHING_TREAD;
  let shore = 0;
  while (shore < 2 && ground(shore) > water) shore += 0.05;
  let best = { back: 0, top: ground(0), drop: ground(0) - water };
  let least = Infinity;
  for (let back = shore - 0.2; back > shore - 1.7; back -= 0.05) {
    const top = ground(back);
    const n = bathingTreads(top - water);
    let cost = Math.abs(back + (n - 1) * deep - shore) * 1.5;
    for (let k = 1; k < n; k++) cost += Math.max(0, ground(back + deep * (k + 0.5)) - (top - k * down)) * 2;
    if (cost >= least) continue;
    least = cost;
    best = { back, top, drop: top - water };
  }
  return best;
}

const bathingFromSteps: Show = (m, _c, out) => {
  const b = stepsAt(m);
  if (!b) return;
  const at = (d: number): [number, number] => [b.x + 0.5 + b.dx * d, b.z + 0.5 + b.dz * d];
  const { back, top, drop } = layOn((d) => groundY(m as unknown as SurfaceReader, ...at(d)), WATER_Y);
  const [x, z] = at(back);
  out.steps.push({ x, z, y: top, heading: Math.atan2(b.dx, b.dz), drop });
};

const cartsAtTheEdge: Show = (m, _c, out) => {
  for (const [x, z] of lanesNear(m, 30, 700)) {
    const along = runsAlong(m, x, z);
    if (along === 0) continue;
    // One a tile, on this side and then that, set where the walking ends and the wheels begin.
    const side = (x + z) % 2 === 0 ? 0.2 : -0.2;
    out.placed.push({
      piece: 'wayStone',
      x: x + 0.5 + (along === 2 ? side : 0),
      z: z + 0.5 + (along === 1 ? side : 0),
      heading: hash2(x, z, 83) * 6,
      seed: 1 + ((x + z) % 3),
      when: 'always',
    });
  }
};

const cartsInTheMiddle: Show = (m, _c, out) => {
  for (const [x, z] of lanesNear(m, 30, 700)) {
    const along = runsAlong(m, x, z);
    if (along === 0) continue;
    for (const o of [-0.13, 0.13])
      out.strips.push({
        a: along === 1 ? [x, z + 0.5 + o] : [x + 0.5 + o, z],
        b: along === 1 ? [x + 1, z + 0.5 + o] : [x + 0.5 + o, z + 1],
        // Worn into the dust of a lane, and only polished into the stones of a street.
        half: m.road(x, z) > Road.lane ? 0.02 : 0.03,
        look: m.road(x, z) > Road.lane ? 'worn' : 'rut',
        when: 'always',
      });
  }
};

const bellTied: Show = (m, _c, out) => {
  const hall = built(m, (b) => b.def === 'town-hall')[0];
  const f = hall && frameOf(m, hall);
  if (f)
    out.placed.push({
      piece: 'bellRibbon',
      ...by(f, f.door, -0.62, f.wall + 0.05, 0),
      seed: 1,
      when: 'always',
      size: 1.25,
    });
};

/** Benches with a back to put a plate on, and how high up it the plate goes. */
const PLATE_AT: Readonly<Record<string, readonly [y: number, z: number]>> = {
  bench: [0.2, -0.02],
  'curved-bench': [0.21, 0.05],
  'iron-bench': [0.22, -0.04],
};

const benchesNumbered: Show = (m, _c, out) => {
  for (const d of [...m.decor.values()].sort((a, b) => a.id - b.id)) {
    const at = PLATE_AT[content.decorById.get(d.def)?.art.kit ?? ''];
    if (!at) continue;
    const heading = (-d.rot * Math.PI * 2) / DECOR_ROTATIONS;
    const x = fpToWorld(d.fx) + Math.sin(heading) * at[1];
    const z = fpToWorld(d.fz) + Math.cos(heading) * at[1];
    const y = groundY(m as unknown as SurfaceReader, fpToWorld(d.fx), fpToWorld(d.fz)) + at[0];
    out.placed.push({ piece: 'brassPlate', x, z, y, heading, seed: 1, when: 'always', size: 1.5 });
  }
};

const orchards = (m: CustomReads): Frame[] =>
  built(m, (b) => b.trade === 'orchard')
    .map((b) => frameOf(m, b))
    .filter((f) => f !== null);

const orchardOpen: Show = (m, _c, out) => {
  for (const f of orchards(m)) {
    out.placed.push({
      piece: 'gateOff',
      ...by(f, f.door, 0, -0.03),
      seed: f.b.id,
      when: 'always',
      size: 1.15,
    });
    for (const [i, [lx, lz]] of [
      [0.85, 2.05],
      [2.1, 1.3],
    ].entries()) {
      const [x, z] = inside(f, lx!, lz!);
      out.placed.push({
        piece: 'baskets',
        x,
        z,
        heading: i * 2.1,
        seed: f.b.id + i,
        when: 'always',
        size: 1.1,
      });
    }
  }
};

const orchardShut: Show = (m, _c, out) => {
  for (const f of orchards(m))
    out.placed.push({ piece: 'gateKept', ...by(f, f.door, 0, -0.03), seed: 1, when: 'always', size: 1.2 });
};

/** Homes with a bed nobody is in. */
export function roomToSpare(m: CustomReads): BuildingView[] {
  const at = new Map<number, number>();
  for (const r of m.residents.values()) at.set(r.homeId, (at.get(r.homeId) ?? 0) + 1);
  return built(m, isHome).filter(
    (b) => (at.get(b.id) ?? 0) < (content.buildingById.get(b.def)?.housing?.residents ?? 0),
  );
}

const strangersAskedIn: Show = (m, _c, out) => {
  for (const b of roomToSpare(m).slice(0, 60)) {
    const f = frameOf(m, b);
    const sill = f?.anchors.sills?.[0];
    if (!f || !sill) continue;
    const at = by(f, sill, 0, 0.045, sill.at[1] + 0.005);
    out.placed.push({ piece: 'kit:yard-window-candle', ...at, seed: b.id, when: 'night', size: 2 });
    out.glows.push({ x: at.x, z: at.z, radius: 1.15, color: LAMP, intensity: 0.6 });
  }
};

const strangersAtTheInn: Show = (m, _c, out) => {
  for (const b of built(m, (x) => x.def === 'inn')) {
    const f = frameOf(m, b);
    if (!f) continue;
    out.placed.push({ piece: 'innLamp', ...by(f, f.door, 0, f.wall, 0), seed: 1, when: 'always', size: 1.2 });
    const lit = by(f, f.door, 0, f.wall + INN_LAMP[2] * 1.2);
    out.glows.push({ x: lit.x, z: lit.z, radius: 3, color: LAMP, intensity: 1.35 });
  }
};

const ownStep: Show = (m, _c, out) => {
  for (const b of built(m, isHome)) {
    const f = frameOf(m, b);
    const front = frontOf(b);
    if (!f || !front) continue;
    // From the step out to where the feet of the town keep the lane clear.
    const a = by(f, f.door, 0, f.wall + 0.04);
    const c = by(f, f.door, 0, roadAt(m, front[0], front[1]) > 0 ? 0.42 : 0.9);
    out.strips.push({ look: 'swept', a: [a.x, a.z], b: [c.x, c.z], half: 0.17, when: 'snow' });
    if (hash2(b.id, 3, 89) > 0.3) continue;
    const def = content.buildingById.get(b.def)!;
    const { entrance } = entranceTiles(def, b.x, b.z, b.rot as Rot4);
    const door = {
      x: entrance[0] + 0.5,
      z: entrance[1] + 0.5,
      dx: front[0] - entrance[0],
      dz: front[1] - entrance[1],
      fx: front[0],
      fz: front[1],
    };
    const t = doorstepTiles(m, b, door, 91)[0];
    if (t)
      out.placed.push({
        piece: 'snowman',
        x: t[0] + 0.5,
        z: t[1] + 0.5,
        heading: Math.atan2(door.dx, door.dz) + (hash2(b.id, 5, 97) - 0.5),
        seed: b.id,
        when: 'snow',
        size: 1.05,
      });
  }
};

const snowSwept: Show = (m, _c, out) => {
  const doors = new Set<number>();
  for (const b of built(m, () => true)) {
    const f = frontOf(b);
    if (f) doors.add(f[1] * S + f[0]);
  }
  for (const [x, z] of lanesNear(m, 30, 700)) {
    const along = runsAlong(m, x, z);
    const mid: [number, number] = [x + 0.5, z + 0.5];
    // What it is swept down to: the dust of a lane, or the stones of a street.
    const look = m.road(x, z) > Road.lane ? 'sweptStone' : 'swept';
    if (along === 0) {
      // A crossing or a corner: bare towards every way it goes.
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        if (roadAt(m, x + dx, z + dz) > 0)
          out.strips.push({
            look,
            a: mid,
            b: [mid[0] + dx * 0.5, mid[1] + dz * 0.5],
            half: 0.3,
            when: 'snow',
          });
      continue;
    }
    const a: [number, number] = along === 1 ? [x, z + 0.5] : [x + 0.5, z];
    const b: [number, number] = along === 1 ? [x + 1, z + 0.5] : [x + 0.5, z + 1];
    out.strips.push({ look, a, b, half: 0.3, when: 'snow' });
    // Banked along both sides, but never against anybody's door.
    if (doors.has(z * S + x)) continue;
    for (const o of [-0.43, 0.43])
      out.strips.push({
        look: 'bank',
        a: along === 1 ? [a[0], a[1] + o] : [a[0] + o, a[1]],
        b: along === 1 ? [b[0], b[1] + o] : [b[0] + o, b[1]],
        half: 0.085,
        when: 'snow',
      });
  }
  const hall = built(m, (b) => b.def === 'town-hall')[0];
  const f = hall && frameOf(m, hall);
  if (f)
    out.placed.push({
      piece: 'shovel',
      ...by(f, f.door, 0.7, f.wall + 0.09),
      seed: 1,
      when: 'snow',
      size: 1.15,
    });
};

/** Decor the town's lamplighter climbs to. */
const isLamp = (d: DecorView): boolean => {
  const kit = content.decorById.get(d.def)?.art.kit;
  return kit === 'lamp-post' || kit === 'lantern' || kit === 'gas-lamp' || kit === 'old-town-lantern';
};

const lampsAllNight: Show = (m, _c, out) => {
  const c = heartOf(m);
  const near = [...m.decor.values()]
    .filter(isLamp)
    .map((d) => ({ d, k: (fpToWorld(d.fx) - c.x) ** 2 + (fpToWorld(d.fz) - c.z) ** 2 }))
    .sort((a, b) => a.k - b.k || a.d.id - b.d.id)[0];
  if (!near) return;
  out.placed.push({
    piece: 'ladder',
    x: fpToWorld(near.d.fx),
    z: fpToWorld(near.d.fz),
    heading: Math.PI * 0.25,
    seed: 1,
    when: 'always',
    size: 1.1,
  });
};

/** The town's gates, each once: two leaves side by side across a street are one gate, and its first keeps it. */
const gates = (m: CustomReads): Frame[] => {
  const all = built(m, (b) => b.def === 'gate');
  const beside = (a: BuildingView, b: BuildingView): boolean =>
    Math.abs(a.x - b.x) + Math.abs(a.z - b.z) === 1;
  return all
    .filter((g, i) => !all.slice(0, i).some((o) => beside(o, g)))
    .map((b) => frameOf(m, b))
    .filter((f) => f !== null);
};

const gateOpen: Show = (m, _c, out) => {
  for (const f of gates(m))
    for (const u of [-0.36, 0.36])
      out.placed.push({
        piece: 'geraniums',
        ...by(f, f.door, u, 0.1),
        seed: f.b.id + (u > 0 ? 1 : 0),
        when: 'always',
        size: u > 0 ? 1.25 : 1,
      });
};

const gatePenny: Show = (m, _c, out) => {
  for (const f of gates(m)) {
    out.placed.push({ piece: 'toll', ...by(f, f.door, 0.46, 0.14), seed: 1, when: 'always', size: 1.15 });
    const lit = by(f, f.door, 0.46 + TOLL_LAMP[0], 0.14);
    out.glows.push({ x: lit.x, z: lit.z, radius: 1.5, color: LAMP, intensity: 0.8 });
  }
};

/** What each custom puts in the street, alphabetical; the rest are in `SHOWN_IN`. */
export const SHOWS: Readonly<Record<string, Show>> = {
  'bathing-steps': bathingFromSteps,
  'bell-when-it-matters': bellTied,
  'benches-by-plan': benchesNumbered,
  'carts-keep-to-the-edge': cartsAtTheEdge,
  'carts-take-the-middle': cartsInTheMiddle,
  'gate-stands-open': gateOpen,
  'hens-behind-fences': hensKept,
  'hens-in-the-lanes': hensAbout,
  'lamps-all-night': lampsAllNight,
  'lane-widened': laneWidened,
  'market-on-the-sixth': sixthMarket,
  'old-tree-stays': treeStays,
  'one-price': onePrice,
  'orchard-for-all': orchardOpen,
  'orchard-kept': orchardShut,
  'own-price': ownPrice,
  'own-step': ownStep,
  'penny-at-the-gate': gatePenny,
  'sixth-day-closed': sixthClosed,
  'snow-by-the-hall': snowSwept,
  'strangers-asked-in': strangersAskedIn,
  'strangers-at-the-inn': strangersAtTheInn,
  'swim-anywhere': swimAnywhere,
  'washing-across': washingAcross,
  'washing-behind': washingBehind,
};

export function planCustoms(m: CustomReads, only?: readonly string[]): CustomsPlan {
  const out: CustomsPlan = { placed: [], strips: [], lines: [], cloths: [], steps: [], glows: [], hens: [] };
  for (const c of m.meeting.value?.settled ?? []) if (!only || only.includes(c.id)) SHOWS[c.id]?.(m, c, out);
  return out;
}

/** The hens the customs have let out, or fenced in, for the animals layer. */
export function hensOut(m: CustomReads): HenYard[] {
  return planCustoms(m, ['hens-behind-fences', 'hens-in-the-lanes']).hens;
}

// --- When things are out -----------------------------------------------------------------------------

/** The day as the picture shows it (render/env.ts), which a photo or a debug pin may hold still. */
export interface SkyReads {
  hour: number;
  /** 0 spring to 3 winter, and the day of it, 1 to 6. */
  season: number;
  day: number;
  /** The snow that lies, and how wet it is, 0 to 1. */
  snow: number;
  wet: number;
}

/** Whether what is out only sometimes is out now. */
export function isOut(when: When, sky: SkyReads): boolean {
  const { hour } = sky;
  switch (when) {
    case 'night':
      return hour >= 18.5 || hour < 6.5;
    case 'sixth':
      return sky.day === DAYS_PER_SEASON && hour >= 5.5 && hour < 19;
    case 'snow':
      return sky.snow > 0.3;
    case 'warm':
      return warmNow(sky);
    default:
      return true;
  }
}

/** A warm afternoon: any summer's that is dry. */
export function warmNow(sky: Pick<SkyReads, 'hour' | 'season' | 'wet'>): boolean {
  return sky.season === 1 && sky.hour >= 10.5 && sky.hour < 19 && sky.wet < 0.25;
}

// --- The board by the hall ------------------------------------------------------------------------------

export interface Board extends Spot {
  papers: BoardPapers;
}

/**
 * Where the board stands: on open ground beside the way in to the hall, to one side of the door and
 * facing the way folk come. Null in a town with no hall, or nowhere to put it.
 */
export function boardSpot(m: CustomReads): Spot | null {
  const hall = built(m, (b) => b.def === 'town-hall')[0];
  const def = hall && content.buildingById.get(hall.def);
  if (!hall || !def) return null;
  const { entrance, front } = entranceTiles(def, hall.x, hall.z, hall.rot as Rot4);
  const dx = front[0] - entrance[0];
  const dz = front[1] - entrance[1];
  let best: Spot | null = null;
  let bestK = Infinity;
  for (let out = 0; out <= 3; out++)
    for (let side = -4; side <= 4; side++) {
      // Never in the doorway, nor on the way to it.
      if (Math.abs(side) < 2) continue;
      const x = front[0] + dx * out + Math.abs(dz) * side + 0.5;
      const z = front[1] + dz * out + Math.abs(dx) * side + 0.5;
      const clear = propTile(m, x, z);
      if (!clear && !openTile(m, x, z)) continue;
      // Off the road if there is anywhere off it; near the door; and with somewhere to stand before it.
      const room = openTile(m, x + dx, z + dz) ? 0 : 6;
      // Nothing between it and whoever is reading: a lamp post, a planter.
      const hidden =
        m.decorNear?.((x + dx * 0.8) * TILE_FP, (z + dz * 0.8) * TILE_FP, 0.75 * TILE_FP).length ?? 0;
      const k = out * 1.2 + Math.abs(side) + (clear ? 0 : 8) + room + hidden * 3 + (side < 0 ? 0.1 : 0);
      if (k >= bestK) continue;
      bestK = k;
      best = { x, z, heading: Math.atan2(dx, dz) };
    }
  return best;
}

/** The board as it stands: there from the first petition the town ever had, with whatever is on it now. */
export function boardAt(m: CustomReads, tick: number): Board | null {
  const view = m.meeting.value;
  if (!view || (!view.now && view.settled.length === 0)) return null;
  const spot = boardSpot(m);
  if (!spot) return null;
  let papers: BoardPapers = 'none';
  const { last } = view;
  if (view.now) papers = 'up';
  else if (last && Math.floor(dayOf(tick) / DAYS_PER_SEASON) === last.season) {
    const row = view.settled.find((r) => r.petition === last.petition);
    papers = row?.id === last.sides[1].custom ? 'sealed-1' : 'sealed-0';
  }
  return { ...spot, papers };
}
