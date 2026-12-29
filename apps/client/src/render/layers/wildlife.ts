import {
  blendRabbit,
  buckAntlers,
  carry,
  DEER_TROT,
  DEER_WALK,
  deerBound,
  deerCoat,
  deerGraze,
  FOX_TROT,
  foxCarries,
  foxGo,
  foxPaw,
  foxPounce,
  foxPounceLook,
  heronFly,
  heronStalk,
  heronStand,
  heronStrike,
  mixQuadPose,
  newDeerLook,
  newFoxLook,
  newHeronPose,
  newQuadPose,
  newRabbitPose,
  newWildFrame,
  poseDeer,
  poseFox,
  poseHeron,
  poseRabbit,
  BADGER_WALK,
  poseBadger,
  poseHedgehog,
  poseOtterFloat,
  poseOtterSwim,
  poseSquirrelGoing,
  poseSquirrelSat,
  quadGait,
  quadRest,
  quadSolve,
  quadStride,
  RABBIT_COATS,
  rabbitHop,
  rabbitRest,
  WILD_KINDS,
  wildMaking,
  type QuadGaitDef,
  type QuadGaitName,
  type QuadLegs,
  type FoxLook,
  type RabbitDo,
  type RabbitPose,
  type WildArt,
  type WildKind,
  writeFlex,
  type Flex,
} from '@qoti/art';
import { AGENT_STRIDE, MAP_SIZE, TICKS_PER_SECOND, type WildsView } from '@qoti/sim';
import {
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
  type Scene,
} from 'three';
import { spotRange, wetDamp } from '../../audio/street';
import { hash2 } from '../coords';
import { bendable } from '../pool';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from '../soundSpots';
import { groundY, SurfaceTiles, WATER_Y, type SurfaceReader } from '../surface';
import { swimRoom, wadeY, wadingSpot } from '../waterside';
import { planShy, SHY_CAP, shyAbout, type ShyReader } from '../wildPlan';
import { WILD_SIZE, wildSize } from '../wildSize';
import { standing, trunkAt } from '../woods';
import { animalNear } from './animals';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

/**
 * Wildlife: the larger, rarer creatures beyond the village, for looks only. Deer graze at the
 * forest's edge at dawn and dusk, rabbits sit about meadows and field edges by day (more in
 * spring), a fox crosses open ground at night now and then, a heron stands in the river's
 * shallows by day, and starlings wheel over the fields at dusk in autumn and winter (and on the odd
 * summer evening). Where they are comes from the shared Mirror (the tiles, the hour, the day, the
 * season) through seeded hashes, so both seats see the same animals in the same places; the local
 * clock only moves them. Deer, rabbits and the heron take flight when folk come near (the sim's
 * own walkers), bound or dart into cover, and stay away until the view moves on or the hour turns.
 * Counts follow `QualityPreset.critters` (none on Low, a handful on Medium, a few more on High),
 * only near the focus: a moving layer of a few instanced draws.
 */

/** What the planner reads of the map (the Mirror, or a test's fake). */
export interface WildReader extends Pick<ShyReader, 'room'> {
  terrain(x: number, z: number): number;
  water(x: number, z: number): number;
  road(x: number, z: number): number;
  tree(x: number, z: number): number;
  occupant(x: number, z: number): number;
  /** A tended field (or field ground) on the tile. */
  field(x: number, z: number): boolean;
}

/** The Mirror as a WildReader (fields are the tiles a farmhouse tends). */
export function mirrorReader(mm: LayerContext['mirror']): WildReader {
  const tiles = new SurfaceTiles(mm);
  return {
    room: (x, z) => swimRoom(tiles, x, z),
    terrain: (x, z) => mm.terrain(x, z),
    water: (x, z) => mm.water(x, z),
    road: (x, z) => mm.road(x, z),
    tree: (x, z) => mm.tree(x, z),
    occupant: (x, z) => mm.occupant(x, z),
    field: (x, z) => {
      const i = z * MAP_SIZE + x;
      return (mm.layers.fieldOwner?.[i] ?? 0) > 0 || mm.terrain(x, z) === T_FIELD;
    },
  };
}

export interface WildPlanInput {
  focusX: number;
  focusZ: number;
  hour: number;
  /** 0 spring to 3 winter. */
  season: number;
  day: number;
  level: 'none' | 'some' | 'all';
  frozen?: boolean;
  /** The lawns the deer keep to in winter (the valley's turn), each by its middle tile. */
  lawns?: readonly number[];
}

/** Every lawn the wood has sent its deer down to: this winter's, and those of all the winters before. */
export function deerLawns(w: Pick<WildsView, 'moves' | 'past'> | null): number[] {
  const made = [...(w?.past ?? []), ...(w?.moves ?? [])];
  return made.flatMap((m) => (m.turn === 'deer' && m.standing === 'made' ? [m.tile] : []));
}

export interface Wild {
  kind: WildKind;
  seed: number;
  /** Home (where it grazes or stands), world units. */
  x: number;
  z: number;
  /** Cover it runs for (deer, rabbits) or where its crossing ends (fox). */
  cx: number;
  cz: number;
  /** Size (a fawn is smaller). */
  scale: number;
  /** One of two hares boxing (0 or 1). */
  pair?: number;
}

const T_GRASS = 0;
const T_MEADOW = 1;
const T_FOREST = 2;
const T_FIELD = 7;
const RIVER = 1;

/** A count of each kind, at none. */
function nobody(): Record<WildKind, number> {
  return Object.fromEntries(WILD_KINDS.map((k) => [k, 0])) as Record<WildKind, number>;
}

/** Most of each kind about the focus, per preset level. */
export const WILD_CAP: Record<'none' | 'some' | 'all', Record<WildKind, number>> = {
  none: { deer: 0, rabbit: 0, fox: 0, heron: 0, starling: 0, ...SHY_CAP.none },
  some: { deer: 4, rabbit: 5, fox: 1, heron: 1, starling: 90, ...SHY_CAP.some },
  all: { deer: 7, rabbit: 9, fox: 1, heron: 2, starling: 170, ...SHY_CAP.all },
};

/** How far from the focus wildlife is placed (tiles). */
export const WILD_REACH = 22;
/** The season the deer come down in, and how many of them keep to one lawn. */
const WINTER = 3;
const WINTERING = 4;
/** The plots wildlife is chanced in (tiles a side). */
const PLOT = 8;

/** Who is about by the hour and season. */
export function wildAbout(hour: number, season: number, day: number, frozen = false): Set<WildKind> {
  const on = new Set<WildKind>(shyAbout(hour, season, day, frozen));
  if ((hour >= 4.5 && hour < 8.5) || (hour >= 17.5 && hour < 21)) on.add('deer');
  if (hour >= 5.5 && hour < 20.5) on.add('rabbit');
  if (hour >= 19.5 || hour < 5) on.add('fox');
  // (It rows home between half past six and seven: `heronLeaves`.)
  if (hour >= 7 && hour < 19.2 && !frozen) on.add('heron');
  // Murmurations are an autumn and winter sight; a summer evening gets one now and then.
  if (hour >= 17.5 && hour < 20.5 && (season >= 2 || hash2(day, season, 913) < 0.3)) on.add('starling');
  return on;
}

function inMap(x: number, z: number): boolean {
  return x >= 1 && z >= 1 && x < MAP_SIZE - 1 && z < MAP_SIZE - 1;
}

/** Dry open ground: no water, building, road or tree. */
export function openTile(m: WildReader, x: number, z: number): boolean {
  if (!inMap(x, z)) return false;
  const t = m.terrain(x, z);
  if (t !== T_GRASS && t !== T_MEADOW && t !== T_FOREST && t !== T_FIELD) return false;
  return !m.water(x, z) && !m.occupant(x, z) && !m.road(x, z) && !m.tree(x, z);
}

/** The pull towards nearby tiles that match, as a unit vector (null when none within r). */
function pull(
  x: number,
  z: number,
  r: number,
  f: (x: number, z: number) => boolean,
): [number, number] | null {
  let sx = 0;
  let sz = 0;
  let n = 0;
  for (let dz = -r; dz <= r; dz++)
    for (let dx = -r; dx <= r; dx++) {
      if ((dx || dz) && f(x + dx, z + dz)) {
        sx += dx;
        sz += dz;
        n++;
      }
    }
  const l = Math.sqrt(sx * sx + sz * sz);
  if (!n) return null;
  if (l < 1e-6) return [0, 1];
  return [sx / l, sz / l];
}

function count(x: number, z: number, r: number, f: (x: number, z: number) => boolean): number {
  let n = 0;
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if ((dx || dz) && f(x + dx, z + dz)) n++;
  return n;
}

/**
 * Where the wildlife is, from the map, the hour, the day and the focus: the same on both seats.
 * Plots nearest the focus first, each a seeded chance per kind, so the caps keep the ones in view.
 */
export function planWildlife(m: WildReader, inp: WildPlanInput): Wild[] {
  const cap = WILD_CAP[inp.level];
  const out: Wild[] = [];
  if (inp.level === 'none') return out;
  const about = wildAbout(inp.hour, inp.season, inp.day, inp.frozen);
  if (!about.size) return out;
  const n = nobody();
  const day = inp.day + inp.season * 40;
  const p0x = Math.floor((inp.focusX - WILD_REACH) / PLOT);
  const p1x = Math.floor((inp.focusX + WILD_REACH) / PLOT);
  const p0z = Math.floor((inp.focusZ - WILD_REACH) / PLOT);
  const p1z = Math.floor((inp.focusZ + WILD_REACH) / PLOT);
  const plots: [number, number, number][] = [];
  for (let pz = p0z; pz <= p1z; pz++)
    for (let px = p0x; px <= p1x; px++) {
      const dx = (px + 0.5) * PLOT - inp.focusX;
      const dz = (pz + 0.5) * PLOT - inp.focusZ;
      plots.push([px, pz, dx * dx + dz * dz]);
    }
  plots.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  const isTree = (x: number, z: number) => inMap(x, z) && m.tree(x, z) > 0;
  const isField = (x: number, z: number) =>
    inMap(x, z) && m.field(x, z) && !m.occupant(x, z) && !m.road(x, z);
  const rabbitShare = [1, 0.75, 0.55, 0.3][inp.season] ?? 0.5;
  // A day's chance per stretch of land (24 tiles): deer some mornings and not others, rabbits in a
  // group or two, the heron on most days.
  const area = (salt: number) =>
    hash2(day * 7 + Math.floor(inp.focusX / 24) * 13, Math.floor(inp.focusZ / 24) * 29 + day, salt);
  const deerDay = area(71) < 0.45;
  const rabbitDay = area(72) < 0.85 * rabbitShare;
  const heronDay = area(73) < 0.65;
  let herds = 0;
  let warrens = 0;
  // Those that came down for the winter are on their lawn all day, and every day of it.
  if (inp.season === WINTER && inp.hour >= 6 && inp.hour < 20)
    for (const tile of inp.lawns ?? []) {
      const [x, z] = [(tile % MAP_SIZE) + 0.5, Math.floor(tile / MAP_SIZE) + 0.5];
      if (Math.hypot(x - inp.focusX, z - inp.focusZ) > WILD_REACH) continue;
      const into = pull(Math.floor(x), Math.floor(z), 7, isTree) ?? [0, 1];
      herds++;
      for (let i = 0; i < WINTERING && n.deer < cap.deer; i++) {
        const h = (salt: number): number => hash2(tile + i * 7, day * 3 + i, salt);
        // Round about the middle, each with a piece of grass of its own.
        const a = (i / WINTERING) * 6.283 + h(41) * 0.9;
        const r = 0.7 + h(42) * 1.1;
        const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
        if (!openTile(m, Math.floor(px), Math.floor(pz))) continue;
        out.push({
          kind: 'deer',
          seed: Math.floor(h(43) * 1e6),
          x: px,
          z: pz,
          cx: x + into[0] * 5,
          cz: z + into[1] * 5,
          scale: i === 3 ? 0.72 : 0.95 + h(44) * 0.1,
        });
        n.deer++;
      }
    }
  // Rabbits and deer keep to the half-hour: the same spots all morning, new ones each day.
  for (const [px, pz] of plots) {
    const h = (salt: number, i = 0) => hash2(px * 31 + i, pz * 17 + day * 3, salt);
    const tileIn = (salt: number, i: number): [number, number] => [
      px * PLOT + Math.floor(h(salt, i) * PLOT),
      pz * PLOT + Math.floor(h(salt + 1, i) * PLOT),
    ];
    if (about.has('deer') && deerDay && herds === 0 && n.deer < cap.deer && h(11) < 0.45) {
      for (let t = 0; t < 10; t++) {
        const [x, z] = tileIn(12, t);
        // A quiet edge: trees on one side, no road or building close by.
        if (!openTile(m, x, z) || count(x, z, 1, isTree) > 0 || count(x, z, 3, isTree) < 5) continue;
        if (count(x, z, 4, (a, b) => inMap(a, b) && (m.road(a, b) > 0 || m.occupant(a, b) > 0))) continue;
        const into = pull(x, z, 3, isTree) ?? [0, 1];
        const herd = 2 + Math.floor(h(14) * 3);
        herds++;
        for (let i = 0; i < herd && n.deer < cap.deer; i++) {
          const ox = i === 0 ? 0 : (h(15, i) - 0.5) * 2.4;
          const oz = i === 0 ? 0 : (h(16, i) - 0.5) * 2.4;
          if (!openTile(m, Math.floor(x + 0.5 + ox), Math.floor(z + 0.5 + oz))) continue;
          out.push({
            kind: 'deer',
            seed: Math.floor(h(17, i) * 1e6),
            x: x + 0.5 + ox,
            z: z + 0.5 + oz,
            cx: x + 0.5 + into[0] * 4,
            cz: z + 0.5 + into[1] * 4,
            scale: i > 0 && h(18, i) < 0.3 ? 0.72 : 0.95 + h(19, i) * 0.1,
          });
          n.deer++;
        }
        break;
      }
    }
    if (about.has('rabbit') && rabbitDay && warrens < 2 && n.rabbit < cap.rabbit && h(21) < 0.6) {
      for (let t = 0; t < 6; t++) {
        const [x, z] = tileIn(22, t);
        const ter = inMap(x, z) ? m.terrain(x, z) : -1;
        if (!openTile(m, x, z) || m.field(x, z)) continue;
        // Meadows, or grass by a field's hedgerow or the trees: somewhere to dart for.
        const cover = pull(x, z, 2, (a, b) => isField(a, b) || isTree(a, b));
        if (!cover && ter !== T_MEADOW) continue;
        const run = cover ?? [Math.cos(h(23) * 6.283), Math.sin(h(23) * 6.283)];
        const few = 1 + Math.floor(h(24) * 3);
        warrens++;
        for (let i = 0; i < few && n.rabbit < cap.rabbit; i++) {
          const ox = i === 0 ? 0 : (h(25, i) - 0.5) * 2;
          const oz = i === 0 ? 0 : (h(26, i) - 0.5) * 2;
          if (!openTile(m, Math.floor(x + 0.5 + ox), Math.floor(z + 0.5 + oz))) continue;
          out.push({
            kind: 'rabbit',
            seed: Math.floor(h(27, i) * 1e6),
            x: x + 0.5 + ox,
            z: z + 0.5 + oz,
            cx: x + 0.5 + ox + run[0] * 2.2,
            cz: z + 0.5 + oz + run[1] * 2.2,
            scale: 0.92 + h(28, i) * 0.16,
          });
          n.rabbit++;
        }
        break;
      }
    }
    if (about.has('heron') && heronDay && n.heron < cap.heron && h(31) < 0.5) {
      for (let t = 0; t < 10; t++) {
        const [x, z] = tileIn(32, t);
        if (!inMap(x, z) || m.water(x, z) !== RIVER) continue;
        // The shallows: a river tile by the bank, standing a little in from it.
        const bank = pull(x, z, 1, (a, b) => inMap(a, b) && !m.water(a, b));
        if (!bank) continue;
        const [hx, hz] = wadingSpot(m as unknown as SurfaceReader, x, z, bank[0], bank[1]);
        out.push({
          kind: 'heron',
          seed: Math.floor(h(33) * 1e6),
          x: hx,
          z: hz,
          cx: x + 0.5 - bank[0] * 12,
          cz: z + 0.5 - bank[1] * 12,
          scale: 1,
        });
        n.heron++;
        break;
      }
    }
  }
  for (const w of planShy(m, inp)) {
    out.push(w);
    n[w.kind]++;
  }
  const slot = Math.floor(inp.hour * 2);
  const g = (salt: number, i = 0) =>
    hash2(day * 13 + i, slot * 7 + Math.floor(inp.focusX / 24) * 5, salt + Math.floor(inp.focusZ / 24) * 11);
  // A fox going by, now and then: a straight run past the focus, along a hedge or the edge of a wood if there is one.
  if (about.has('fox') && cap.fox > 0 && g(41) < 0.7) {
    let best: Wild | null = null;
    let most = -1;
    for (let t = 0; t < 60; t++) {
      const sx = Math.floor(inp.focusX + (g(42, t) - 0.5) * WILD_REACH * 1.6);
      const sz = Math.floor(inp.focusZ + (g(43, t) - 0.5) * WILD_REACH * 1.6);
      const a = g(44, t) * Math.PI * 2;
      const len = 9 + Math.floor(g(46, t) * 6);
      const ex = sx + Math.sin(a) * len;
      const ez = sz + Math.cos(a) * len;
      let clear = true;
      // How much of its way has a hedge, a wood's edge or a wall beside it: a fox does not care to be seen.
      let cover = 0;
      for (let s = 0; s <= len && clear; s++) {
        const x = Math.floor(sx + 0.5 + Math.sin(a) * s);
        const z = Math.floor(sz + 0.5 + Math.cos(a) * s);
        const ok = inMap(x, z) && !m.water(x, z) && !m.occupant(x, z) && !m.road(x, z) && !m.tree(x, z);
        if (!ok) clear = false;
        const side = (k: number): boolean => {
          const [bx, bz] = [x + Math.round(Math.cos(a) * k), z - Math.round(Math.sin(a) * k)];
          return inMap(bx, bz) && (m.tree(bx, bz) > 0 || m.occupant(bx, bz) > 0);
        };
        if (side(1) || side(-1)) cover += 1;
        else if (side(2) || side(-2)) cover += 0.6;
      }
      if (!clear || cover / len <= most) continue;
      most = cover / len;
      best = {
        kind: 'fox',
        seed: Math.floor(g(45, t) * 1e6),
        x: sx + 0.5,
        z: sz + 0.5,
        cx: ex + 0.5,
        cz: ez + 0.5,
        scale: 1,
      };
    }
    if (best) out.push(best);
  }
  // A murmuration over the nearest field (or open ground), well up in the sky.
  if (about.has('starling') && cap.starling > 0) {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let z = Math.floor(inp.focusZ - WILD_REACH); z <= inp.focusZ + WILD_REACH; z += 2)
      for (let x = Math.floor(inp.focusX - WILD_REACH); x <= inp.focusX + WILD_REACH; x += 2) {
        if (!isField(x, z)) continue;
        const d = (x - inp.focusX) ** 2 + (z - inp.focusZ) ** 2;
        if (d < bd) {
          bd = d;
          best = [x, z];
        }
      }
    const [x, z] = best ?? [Math.floor(inp.focusX), Math.floor(inp.focusZ)];
    out.push({
      kind: 'starling',
      seed: Math.floor(g(51) * 1e6),
      x: x + 0.5,
      z: z + 0.5,
      cx: x + 0.5,
      cz: z + 0.5,
      scale: cap.starling,
    });
  }
  return out;
}

/** Seeded 0..1 for an animal's k-th moment. */
function rnd(seed: number, k: number, salt: number): number {
  return hash2(seed % 100003, k, salt);
}

function angleLerp(a: number, b: number, u: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * u;
}

export interface Pose {
  x: number;
  z: number;
  heading: number;
  /** 0 standing still, 1 walking or hopping. */
  moving: number;
  /** 0..1 within the current move (for gaits and hops). */
  u: number;
  /** Index of the current rest-and-move slot, and how far into its rest (0..1, 1 when moving). */
  k: number;
  rest: number;
  /** Seconds into this rest (or into this move), and how long it lasts. */
  since: number;
  span: number;
  /** The move's ends (its start and the next rest's spot), when moving. */
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

/**
 * A grazer's wander, a pure function of its seed and the time: it rests a while at a seeded spot
 * near home, then walks (or hops) to the next, and so on. `ok` keeps the spots on open ground.
 * `moveShare` is the share of each slot spent moving (0.28; the deer take longer, to walk).
 */
export function wander(
  w: Wild,
  t: number,
  radius: number,
  ok: (x: number, z: number) => boolean,
  moveShare = 0.28,
): Pose {
  const len = 7 + rnd(w.seed, 0, 3) * 6;
  const tt = t + rnd(w.seed, 1, 5) * len * 10;
  const k = Math.floor(tt / len);
  const ph = tt / len - k;
  const spot = (i: number): [number, number] => {
    const x = w.x + (rnd(w.seed, i, 7) - 0.5) * 2 * radius;
    const z = w.z + (rnd(w.seed, i, 9) - 0.5) * 2 * radius;
    return ok(Math.floor(x), Math.floor(z)) ? [x, z] : [w.x, w.z];
  };
  const [ax, az] = spot(k);
  const [bx, bz] = spot(k + 1);
  const [px, pz] = spot(k - 1);
  const before = Math.atan2(ax - px, az - pz);
  const ahead = Math.atan2(bx - ax, bz - az);
  const restShare = 1 - moveShare;
  if (ph < restShare || (Math.abs(bx - ax) < 1e-3 && Math.abs(bz - az) < 1e-3)) {
    const settled =
      Math.abs(ax - px) < 1e-3 && Math.abs(az - pz) < 1e-3 ? rnd(w.seed, k, 13) * 6.283 : before;
    return {
      x: ax,
      z: az,
      heading: settled,
      moving: 0,
      u: 0,
      k,
      rest: Math.min(1, ph / restShare),
      since: ph * len,
      span: restShare * len,
      ax,
      az,
      bx: ax,
      bz: az,
    };
  }
  const u = (ph - restShare) / (1 - restShare);
  const e = u * u * (3 - 2 * u);
  return {
    x: ax + (bx - ax) * e,
    z: az + (bz - az) * e,
    heading: angleLerp(before, ahead, Math.min(1, u * 4)),
    moving: 1,
    u,
    k,
    rest: 1,
    since: (ph - restShare) * len,
    span: (1 - restShare) * len,
    ax,
    az,
    bx,
    bz,
  };
}

/** How close folk come before each kind takes flight (tiles). */
export const SHY: Partial<Record<WildKind, number>> = { deer: 3, rabbit: 2.5, heron: 3.5, hare: 4 };

/** The nearest walker to a point within `r` (the sim's agents frame), or null. */
export function folkNear(frame: Float32Array, x: number, z: number, r: number): [number, number] | null {
  let best: [number, number] | null = null;
  let bd = r * r;
  for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) {
    if (!frame[o] && !frame[o + 1] && !frame[o + 2]) continue;
    const dx = frame[o + 1]! - x;
    const dz = frame[o + 2]! - z;
    const d = dx * dx + dz * dz;
    if (d < bd) {
      bd = d;
      best = [frame[o + 1]!, frame[o + 2]!];
    }
  }
  return best;
}

/** One drawn wild animal as its sound hears it; `fled` is seconds since it took flight, or -1. */
export interface WildSound {
  kind: WildKind;
  seed: number;
  x: number;
  z: number;
  fled: number;
}

/** A flight's sound is due for this long after it starts (the heron's croak, the deer's snap). */
export const FLIGHT_WINDOW = 3;

/**
 * The wildlife's sound spots (docs/build/cycle-p7a-world-sounds.md), from what is drawn: the
 * heron's croak and wingbeats as it lifts (once a flight), a twig snap as deer bolt (once for the
 * group, wherever it was), a fox's bark now and then on a night it crosses, and the starlings' rush
 * now and then while the murmuration wheels. Rabbits stay silent.
 */
export function wildSoundSpots(drawn: readonly WildSound[], damp: number, q: SpotQuery): SoundSpot[] {
  const out: SoundSpot[] = [];
  for (const w of drawn) {
    const flying = w.fled >= 0 && w.fled < FLIGHT_WINDOW;
    if (w.kind === 'heron' && flying)
      out.push({
        key: `wildlife:heron:${w.seed}`,
        sound: 'heron-croak',
        x: w.x,
        z: w.z,
        play: 'once',
        every: [45, 90],
        gain: 0.55 * damp,
        range: spotRange(20, q.distance),
        priority: 1,
      });
    else if (w.kind === 'deer' && flying)
      out.push({
        // One snap for the group: deer bolting together share a key by where they were.
        key: `wildlife:deer:${Math.round(w.x / 6)}:${Math.round(w.z / 6)}`,
        sound: 'deer-bolt',
        x: w.x,
        z: w.z,
        play: 'once',
        every: [30, 60],
        gain: 0.45 * damp,
        range: spotRange(14, q.distance),
        priority: 1,
      });
    else if (w.kind === 'fox')
      out.push({
        key: `wildlife:fox:${w.seed}`,
        sound: 'fox-bark',
        x: w.x,
        z: w.z,
        play: 'every',
        every: [240, 600],
        gain: 0.45 * damp,
        range: spotRange(24, q.distance),
      });
    else if (w.kind === 'starling')
      out.push({
        key: `wildlife:starlings:${w.seed}`,
        sound: 'starlings-rush',
        x: w.x,
        z: w.z,
        play: 'every',
        every: [40, 90],
        gain: 0.4 * damp,
        range: spotRange(24, q.distance),
      });
  }
  return out;
}

interface Flight {
  at: number;
  x: number;
  z: number;
  /** Unit direction of flight. */
  dx: number;
  dz: number;
  dist: number;
  /** How high it climbs, for one that flies (3 tiles). */
  high?: number;
}

/** Counts by kind of what the layer drew last (debug and tests). */
export const wildlifeShown = nobody();
/** The hour a heron has had enough of the river and goes home to its wood. */
export function heronLeaves(seed: number): number {
  return 18.4 + 0.6 * rnd(seed, 0, 45);
}

/** Debug shots: seconds to skip the wildlife's own clock ahead by, on the next frame. */
export const wildlifeSkip = { seconds: 0, hold: false, days: 0 };
/** Counts by kind of what the layer's plan holds now (some are between crossings or fled). */
export const wildlifePlanned = nobody();
/** Where each animal drawn last frame stood (debug shots): kind, x, z. */
export const wildlifeSpots: [WildKind, number, number][] = [];

/**
 * A growable instanced pool with a tint per instance (FramePool's, with the instance color):
 * the shared stick and ear take their color from it, the rabbits their coats.
 */
class WildPool {
  mesh: InstancedMesh;
  n = 0;
  private bends!: [InstancedBufferAttribute, InstancedBufferAttribute];

  constructor(
    private readonly scene: Scene,
    private readonly geometry: BufferGeometry,
    private readonly material: Material,
    capacity = 16,
  ) {
    this.mesh = this.make(capacity);
  }

  private make(capacity: number): InstancedMesh {
    const { geometry, bends } = bendable(this.geometry, capacity);
    this.bends = bends;
    const mesh = new InstancedMesh(geometry, this.material, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.instanceColor.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.scene.add(mesh);
    return mesh;
  }

  push(m: Matrix4, c?: Color, flex?: Readonly<Flex>): void {
    if (this.n >= this.mesh.instanceMatrix.count) {
      const old = this.mesh;
      const keepM = old.instanceMatrix.array as Float32Array;
      const keepC = old.instanceColor!.array as Float32Array;
      const was = this.bends;
      this.mesh = this.make(old.instanceMatrix.count * 2);
      for (const k of [0, 1] as const)
        (this.bends[k].array as Float32Array).set(was[k].array as Float32Array);
      (this.mesh.instanceMatrix.array as Float32Array).set(keepM);
      (this.mesh.instanceColor!.array as Float32Array).set(keepC);
      this.scene.remove(old);
      old.dispose();
    }
    m.toArray(this.mesh.instanceMatrix.array as Float32Array, this.n * 16);
    const ca = this.mesh.instanceColor!.array as Float32Array;
    if (c) c.toArray(ca, this.n * 3);
    else ca.fill(1, this.n * 3, this.n * 3 + 3);
    writeFlex(this.bends[0].array as Float32Array, this.bends[1].array as Float32Array, this.n, flex);
    this.n++;
  }

  begin(): void {
    this.n = 0;
  }

  finish(): void {
    this.mesh.count = this.n;
    if (this.n === 0) return;
    for (const a of [
      this.mesh.instanceMatrix,
      this.mesh.instanceColor!,
      ...this.bends,
    ] as InstancedBufferAttribute[]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.dispose();
  }
}

/** The rabbit's doings at rest, by weight (it nibbles most, sits up now and then). */
const RABBIT_DOINGS: [RabbitDo, number][] = [
  ['nibble', 0.38],
  ['sit', 0.26],
  ['up', 0.16],
  ['wash', 0.13],
  ['freeze', 0.07],
];
/** Seconds a rabbit keeps at one doing, and the blend into the next. */
const DOING = 2.6;
const BLEND = 0.35;
/** A rabbit's unhurried hop at scale 1 (tiles), and the ground it covers so (tiles a second). */
const HOP = 0.27;
const HOP_PACE = 0.72;
/** A bound of its bolt at scale 1 (tiles). */
const BOUND = 0.77;
/** A larger one's hop is longer, but not by as much (the share of its size that goes into its hop, as a power). */
const HOP_GROWS = 0.55;
/** How fast each flees (tiles a second). */
const FLEE: Partial<Record<WildKind, number>> = { deer: 2.6, rabbit: 3.2, hare: 4.2 };
/** A bound of a deer's flight at scale 1 (tiles). */
const LEAP = 1.15;
/** Two of a heron's slow steps, at scale 1 (tiles). */
const STALK = 0.16;
/** The round two hares take when the boxing turns to a chase (tiles). */
const CHASE = 0.42;
/** A folk's step this near rolls a hedgehog up (tiles), and it stays so for a while after (seconds). */
const HEDGEHOG_FEAR = 1.1;
const HEDGEHOG_WAIT = 5;
/** A fox crossing's pace (tiles a second), and its pause halfway (seconds). */
const FOX_PACE = 0.75;
const FOX_PAUSE = 3.2;

/** From 0 to 1 with no speed at either end. */
const ease = (u: number): number => u * u * (3 - 2 * u);

/** One look of the fox's eased toward another. */
function blendFox(a: FoxLook, b: FoxLook, u: number): void {
  for (const k of Object.keys(a) as (keyof FoxLook)[]) a[k] += (b[k] - a[k]) * u;
}

function pickDoing(r: number): RabbitDo {
  let acc = 0;
  for (const [d, wgt] of RABBIT_DOINGS) {
    acc += wgt;
    if (r < acc) return d;
  }
  return 'sit';
}

export function wildlifeLayer(): RenderLayer & { setNear(distance: number): void } {
  let ctx: LayerContext | null = null;
  let blobs: BlobChannel | null = null;
  let wilds: Wild[] = [];
  /** One pool per part's geometry (the shared stick and ear one each, whoever draws them). */
  const pools = new Map<BufferGeometry, WildPool>();
  /** Animals within this many tiles are drawn in the near make (kits/wildlife.ts); 0 is off. */
  let figureNear = 0;
  const flights = new Map<number, Flight>();
  /** Rabbits that heard folk coming (not yet close enough to bolt): they freeze. */
  const wary = new Set<number>();
  /** What was drawn last frame, for the sound. */
  const sounding: WildSound[] = [];
  let offSpots: (() => void) | null = null;
  let key = '';
  let dirty = true;
  let clock = -1;
  let nextLook = 0;
  let lastDrawn = false;
  let season = 0;
  /** How large the one being drawn is, by its kind and its distance (wildSize.ts). */
  let grown = 1;
  const m = new Matrix4();
  const base = new Matrix4();
  const q = new Quaternion();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const sc = new Vector3(1, 1, 1);
  const camPos = new Vector3();
  const frame = newWildFrame();
  const rabbitA = newRabbitPose();
  const rabbitB = newRabbitPose();
  const quad = newQuadPose();
  const still = newQuadPose();
  const deerLook = newDeerLook();
  const foxLook = newFoxLook();
  const foxLookB = newFoxLook();
  const badgerLook = { neck: 0, poll: 0, yaw: 0 };
  const heron = newHeronPose();
  const coat = new Color();

  function poolFor(g: BufferGeometry): WildPool | null {
    if (!ctx) return null;
    let pl = pools.get(g);
    if (!pl) {
      pl = new WildPool(ctx.scene, g, ctx.figures ?? ctx.material);
      pools.set(g, pl);
    }
    return pl;
  }

  /** A kind's parts, or its far ones while the near ones are being made; null while there is neither. */
  function artFor(kind: WildKind, close: boolean, coat: ReturnType<typeof deerCoat>): WildArt | null {
    const m = wildMaking(kind, close ? 'near' : 'far', coat);
    if (ctx?.ahead?.has(m) ?? true) return m.get();
    return close ? artFor(kind, false, coat) : null;
  }

  /** Draws what the frame holds into the pools. */
  function flush(): void {
    for (let i = 0; i < frame.n; i++) poolFor(frame.geo[i]!)?.push(frame.m[i]!, frame.tint[i], frame.bend[i]);
    frame.n = 0;
  }

  let reader: WildReader | null = null;
  const open = (x: number, z: number) => !!reader && openTile(reader, x, z);

  /** The body's frame: position, heading, a pitch and a scale. */
  function place(x: number, y: number, z: number, heading: number, pitch: number, s: number): Matrix4 {
    e.set(pitch, heading, 0);
    q.setFromEuler(e);
    p.set(x, y, z);
    sc.set(s, s, s);
    return base.compose(p, q, sc);
  }

  /** Starts a flight for any shy animal folk have come near (checked a few times a second). */
  function lookForFolk(): void {
    if (!ctx) return;
    const frameA = ctx.mirror.folk;
    wary.clear();
    if (!frameA.length) return;
    for (const w of wilds) {
      const r = SHY[w.kind];
      if (!r || flights.has(w.seed)) continue;
      const at = where(w);
      // A rabbit freezes when it hears folk coming, a little before it bolts.
      if (w.kind === 'rabbit' && folkNear(frameA, at[0], at[1], r * 1.8)) wary.add(w.seed);
      const f = folkNear(frameA, at[0], at[1], r);
      if (!f) continue;
      // Deer and rabbits run for their cover; the heron flies off away from them.
      let dx = w.kind === 'heron' ? at[0] - f[0] : w.cx - at[0];
      let dz = w.kind === 'heron' ? at[1] - f[1] : w.cz - at[1];
      const l = Math.sqrt(dx * dx + dz * dz) || 1;
      dx /= l;
      dz /= l;
      flights.set(w.seed, {
        at: clock,
        x: at[0],
        z: at[1],
        dx,
        dz,
        dist: w.kind === 'heron' ? 14 : Math.max(2, l + 0.6),
      });
    }
  }

  /**
   * The ground one cycle of a gait covers (tiles): asked of the animal at its size near the eye, so no zoom changes its
   * step. Long and unhurried: it goes a little lower for it.
   */
  function groundStride(w: Wild, legs: QuadLegs, gait: QuadGaitName | QuadGaitDef, speed: number): number {
    const own = w.scale * WILD_SIZE[w.kind]![0];
    return quadStride(legs, gait, speed / own, w.kind === 'badger' ? 0.08 : 0.05) * own;
  }

  function here(w: Wild): Pose {
    return wander(
      w,
      clock,
      w.kind === 'deer' ? 1.6 : w.kind === 'rabbit' ? 1.1 : 0.25,
      open,
      w.kind === 'deer' ? 0.55 : 0.28,
    );
  }

  /** Where an animal is drawn now (a rabbit hops its way at its own cadence, not wander's easing). */
  function where(w: Wild): [number, number] {
    const pose = here(w);
    if (w.kind !== 'rabbit' || !pose.moving) return [pose.x, pose.z];
    const { done } = hopsAlong(pose, 1);
    return [pose.ax + (pose.bx - pose.ax) * done, pose.az + (pose.bz - pose.az) * done];
  }

  /**
   * A rabbit's hops along a move: how many, the phase through them, the share of the way done, a hop's length (tiles)
   * and the seconds since the last. The way goes by the clock alone; its size `s` says in how many hops.
   */
  function hopsAlong(
    pose: Pose,
    s: number,
  ): { n: number; ph: number; done: number; len: number; rested: number } {
    const dist = Math.hypot(pose.bx - pose.ax, pose.bz - pose.az);
    const n = Math.max(1, Math.round(dist / (HOP * Math.pow(s, HOP_GROWS))));
    const time = Math.min(pose.span, Math.max(0.3, dist / HOP_PACE));
    const done = Math.min(1, pose.since / time);
    return { n, ph: done * n, done, len: dist / n, rested: pose.since - time };
  }

  /** A hopper on its way (a rabbit, a hare): out of its sitting into the first hop, and down to sit after the last. */
  function hopping(w: Wild, at: Pose, s: number, art: WildArt, coatHex: number): boolean {
    const hop = hopsAlong(at, s);
    const [dx, dz] = [at.bx - at.ax, at.bz - at.az];
    const l = Math.hypot(dx, dz) || 1;
    const pose = rabbitHop(hop.ph, hop.len / s, false, rabbitA);
    const go = hop.done * l + (hop.done < 1 ? pose.ahead * s : 0);
    pose.ahead = 0;
    const into = Math.min(1, hop.ph / 0.15);
    const settled = Math.min(1, Math.max(0, hop.rested) / BLEND);
    const sit = rabbitRest('sit', clock, w.seed, rabbitB);
    if (into < 1) blendRabbit(sit, pose, into, pose);
    if (settled > 0) blendRabbit(pose, sit, settled, pose);
    return put(art, pose, at.ax + (dx / l) * go, at.az + (dz / l) * go, Math.atan2(dx, dz), s, coatHex);
  }

  /** A hopper bolting along `fl`, `run` tiles into it. */
  function bolting(
    w: Wild,
    fl: Flight,
    run: number,
    bound: number,
    s: number,
    art: WildArt,
    coatHex: number,
  ): boolean {
    const len = bound * Math.pow(s, HOP_GROWS);
    const pose = rabbitHop(run / len, len / s, true, rabbitA);
    // Out of its crouch into the first bound.
    if (run < len * 0.3)
      blendRabbit(rabbitRest('sit', clock, w.seed, rabbitB), pose, run / (len * 0.3), pose);
    const go = run + pose.ahead * s;
    pose.ahead = 0;
    return put(art, pose, fl.x + fl.dx * go, fl.z + fl.dz * go, Math.atan2(fl.dx, fl.dz), s, coatHex);
  }

  function draw(dt: number): boolean {
    if (!ctx || !ctx.env) return false;
    const env = ctx.env;
    // It starts at the Mirror's own second, so the valley's two seats begin in step.
    if (clock < 0) clock = ctx.mirror.tick.value / TICKS_PER_SECOND;
    clock += (wildlifeSkip.hold ? 0 : dt) + wildlifeSkip.seconds;
    wildlifeSkip.seconds = 0;
    season = env.shown.season;
    if (dirty || clock >= nextLook) {
      const { hour } = env.shown;
      const day = env.shown.day + wildlifeSkip.days;
      const f = env.focus;
      const k = [
        Math.round(f.x / 6),
        Math.round(f.z / 6),
        Math.floor(hour * 2),
        season,
        day,
        env.critters,
      ].join('|');
      if (dirty || k !== key) {
        key = k;
        dirty = false;
        reader ??= mirrorReader(ctx.mirror);
        wilds = planWildlife(reader, {
          focusX: f.x,
          focusZ: f.z,
          hour,
          season,
          day,
          level: env.motion ? env.critters : 'none',
          frozen: env.frozen.value > 0.5,
          lawns: deerLawns(ctx.mirror.wilds?.peek() ?? null),
        });
        for (const k of Object.keys(wildlifePlanned) as WildKind[]) wildlifePlanned[k] = 0;
        for (const w of wilds) wildlifePlanned[w.kind]++;
        // Flights are forgotten after a minute: whoever fled may come back on the next look.
        for (const [s, fl] of flights) if (clock - fl.at > 60) flights.delete(s);
      }
      lookForFolk();
      nextLook = clock + 0.3;
    }
    for (const pl of pools.values()) pl.begin();
    blobs?.begin();
    for (const k of Object.keys(wildlifeShown) as WildKind[]) wildlifeShown[k] = 0;
    wildlifeSpots.length = 0;
    sounding.length = 0;
    camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
    for (const w of wilds) {
      const close = w.kind !== 'starling' && animalNear(w.x - camPos.x, w.z - camPos.z, camPos.y, figureNear);
      grown = wildSize(w.kind, Math.hypot(w.x - camPos.x, w.z - camPos.z, camPos.y));
      const art = artFor(w.kind, close, deerCoat(season, env.shown.day));
      if (!art) continue;
      let fl = flights.get(w.seed);
      if (!fl && w.kind === 'heron' && env.shown.hour >= heronLeaves(w.seed)) {
        // Home over the roofs, the same way every evening, a long slow row of it.
        const way = rnd(7, 0, 47) * Math.PI * 2;
        fl = { at: clock, x: w.x, z: w.z, dx: Math.sin(way), dz: Math.cos(way), dist: 60, high: 4.6 };
        flights.set(w.seed, fl);
      }
      frame.n = 0;
      if (w.kind === 'rabbit') {
        if (!drawRabbit(w, art, fl)) continue;
      } else if (w.kind === 'deer') {
        if (!drawDeer(w, art, fl)) continue;
      } else if (w.kind === 'heron') {
        if (!drawHeron(w, art, fl)) continue;
      } else if (w.kind === 'fox') {
        if (!drawFox(w, art)) continue;
      } else if (w.kind === 'hare') {
        if (!drawHare(w, art, fl)) continue;
      } else if (w.kind === 'badger') {
        if (!drawBadger(w, art)) continue;
      } else if (w.kind === 'hedgehog') {
        if (!drawHedgehog(w, art)) continue;
      } else if (w.kind === 'squirrel') {
        if (!drawSquirrel(w, art)) continue;
      } else if (w.kind === 'otter') {
        if (!drawOtter(w, art)) continue;
      } else {
        drawFlock(w, art);
        sounding.push({ kind: w.kind, seed: w.seed, x: w.x, z: w.z, fled: -1 });
        continue;
      }
      flush();
      wildlifeShown[w.kind]++;
      wildlifeSpots.push([w.kind, base.elements[12]!, base.elements[14]!]);
      if (w.kind !== 'rabbit')
        sounding.push({
          kind: w.kind,
          seed: w.seed,
          x: base.elements[12]!,
          z: base.elements[14]!,
          fled: fl ? clock - fl.at : -1,
        });
    }
    for (const pl of pools.values()) pl.finish();
    blobs?.end();
    const drawn = Object.values(wildlifeShown).some((v) => v > 0);
    const changed = drawn || lastDrawn;
    lastDrawn = drawn;
    return changed;
  }

  /**
   * A rabbit: at rest it nibbles, sits, sits up tall, washes, or freezes when folk are about;
   * it moves in a short run of hops (push, stretch, land on the forefeet, gather); it bolts for cover
   * in long low bounds with its scut up.
   */
  function drawRabbit(w: Wild, art: WildArt, fl: Flight | undefined): boolean {
    const s = w.scale * grown;
    const coatHex = RABBIT_COATS[w.seed % RABBIT_COATS.length]!;
    if (fl) {
      const run = (clock - fl.at) * FLEE.rabbit!;
      return run < fl.dist && bolting(w, fl, run, BOUND, s, art, coatHex);
    }
    const at = here(w);
    if (at.moving) return hopping(w, at, s, art, coatHex);
    // Doings of a few seconds each, chosen by seed; the first after a run of hops is a sit.
    const i = Math.floor(at.since / DOING);
    const doing = (j: number): RabbitDo =>
      wary.has(w.seed) ? 'freeze' : j === 0 ? 'sit' : pickDoing(rnd(w.seed, at.k * 31 + j, 51));
    const pose = rabbitRest(doing(i), clock, w.seed, rabbitA);
    const into = (at.since - i * DOING - (DOING - BLEND)) / BLEND;
    if (into > 0 && at.since < at.span - BLEND)
      blendRabbit(pose, rabbitRest(doing(i + 1), clock, w.seed, rabbitB), Math.min(1, into), pose);
    return put(art, pose, at.x, at.z, at.heading, s, coatHex);
  }

  /**
   * A deer grazes with a look up now and then, its ears flicking; walks between spots in four
   * beats (or trots, when the way is long); bounds for cover when folk come near.
   */
  function drawDeer(w: Wild, art: WildArt, fl: Flight | undefined): boolean {
    if (!ctx) return false;
    const s = w.scale * grown;
    const legs = art.legs!;
    let x: number;
    let z: number;
    let heading: number;
    Object.assign(deerLook, { headYaw: 0, prick: 0.5 });
    deerLook.flick[0] = deerLook.flick[1] = 0;
    const grownUp = w.scale > 0.9;
    const antlers = buckAntlers(season, ctx.env!.shown.day);
    deerLook.antlers = grownUp && rnd(w.seed, 0, 71) < 0.4 ? antlers.grown : 0;
    deerLook.velvet = antlers.velvet;
    deerLook.spots = !grownUp && season <= 1;
    if (fl) {
      const run = (clock - fl.at) * FLEE.deer!;
      if (run >= fl.dist) return false;
      x = fl.x + fl.dx * run;
      z = fl.z + fl.dz * run;
      heading = Math.atan2(fl.dx, fl.dz);
      const leap = LEAP * w.scale;
      deerBound(legs, run / leap, leap / s, quad);
      carry(deerLook, 'bound').prick = 0.1;
    } else {
      const at = here(w);
      x = at.x;
      z = at.z;
      heading = at.heading;
      if (at.moving) {
        const dist = Math.hypot(at.bx - at.ax, at.bz - at.az);
        const speed = dist / Math.max(0.5, at.span);
        const trots = speed > 0.5;
        const gait = trots ? DEER_TROT : DEER_WALK;
        const stride = groundStride(w, legs, gait, speed);
        const e = at.u * at.u * (3 - 2 * at.u);
        quadGait(legs, gait, (e * dist) / stride, stride / s, quad);
        // Into it from standing and out of it again.
        const go = Math.min(1, at.u * 6, (1 - at.u) * 6);
        if (go < 1) mixQuadPose(quadRest(legs, 'stand', clock * 0.3, still), quad, go, quad);
        carry(deerLook, 'graze', trots ? 'trot' : 'walk', Math.min(1, at.u * 5, (1 - at.u) * 5));
      } else {
        // Grazing, with a look up now and then (head high, ears pricked), the ears flicking at flies.
        const look = rnd(w.seed, at.k, 21) < 0.5 && at.rest > 0.35 && at.rest < 0.65;
        const up = look ? ease(Math.min(1, Math.min(at.rest - 0.35, 0.65 - at.rest) * 12)) : 0;
        deerGraze(legs, 1 - up, clock * 0.3, quad);
        carry(deerLook, 'graze', 'alert', up);
        // The jaw at work, and the muzzle going from tuft to tuft.
        deerLook.poll += Math.sin(clock * 9 + w.seed) * 0.018 * (1 - up);
        deerLook.neck += Math.sin(clock * 0.8 + w.seed) * 0.05 * (1 - up);
        deerLook.headYaw =
          (Math.sin(clock * 0.5 + w.seed) * 0.15 + 0.4 * Math.sin(clock * 0.31 + w.seed * 2)) * up +
          Math.sin(clock * 0.43 + w.seed) * 0.22 * (1 - up);
        deerLook.prick = 0.2 + 0.8 * up;
        for (const side of [0, 1]) {
          const f = Math.sin(clock * 0.7 + w.seed * (side + 1.3));
          deerLook.flick[side] = Math.max(0, (f - 0.93) / 0.07);
        }
      }
    }
    const y = groundY(ctx.mirror, x, z);
    place(x, y, z, heading, 0, s);
    poseDeer(art, quad, base, deerLook, frame);
    blobs?.push(x, y, z, art.shadow * s, art.shadow * s * 1.6, heading);
    return true;
  }

  /**
   * The heron: long stillnesses, hunched or tall; a few slow steps to the next spot near home,
   * the neck in its hunting S; a strike; when folk come near it lifts off on slow deep beats with its
   * neck drawn in and its legs trailing.
   */
  function drawHeron(w: Wild, art: WildArt, fl: Flight | undefined): boolean {
    if (!ctx) return false;
    const m = ctx.mirror;
    const s = w.scale * grown;
    if (fl) {
      const t = clock - fl.at;
      const run = Math.max(0, t - 0.25) * 1.6 * Math.min(1, t);
      if (run >= fl.dist) return false;
      const x = fl.x + fl.dx * run;
      const z = fl.z + fl.dz * run;
      const y = wadeY(m, fl.x, fl.z) + Math.min(fl.high ?? 3, Math.max(0, t - 0.15) * 0.9);
      place(x, y, z, Math.atan2(fl.dx, fl.dz), -0.12 * Math.min(1, t), s);
      poseHeron(art, heronFly(t, heron), base, frame, t > 0.2);
      return true;
    }
    // A cycle: standing (hunched or tall by seed), a few steps to the next spot, a strike, standing.
    const cyc = 9 + rnd(w.seed, 0, 31) * 5;
    const tt = clock + rnd(w.seed, 1, 33) * cyc;
    const k = Math.floor(tt / cyc);
    const ph = tt / cyc - k;
    const spot = (i: number): [number, number] => [
      w.x + (rnd(w.seed, i, 37) - 0.5) * 0.3,
      w.z + (rnd(w.seed, i, 39) - 0.5) * 0.3,
    ];
    const [ax, az] = spot(k);
    const [bx, bz] = spot(k + 1);
    const [px, pz] = spot(k - 1);
    const dist = Math.hypot(bx - ax, bz - az);
    const before = Math.atan2(ax - px, az - pz);
    const ahead = Math.atan2(bx - ax, bz - az);
    const walk0 = 0.3;
    const walk1 = 0.55;
    const steps = Math.max(1, Math.round(dist / (STALK * WILD_SIZE.heron![0])));
    let x = ax;
    let z = az;
    let heading = angleLerp(before, ahead, Math.min(1, Math.max(0, (ph - 0.12) / 0.15)));
    if (ph < walk0) heronStand(rnd(w.seed, k, 41) < 0.6 ? 0 : 1, clock, w.seed, heron);
    else if (ph < walk1) {
      const u = (ph - walk0) / (walk1 - walk0);
      heronStalk(u * steps, dist / steps / s, heron);
      const go = u * dist + heron.ahead * s;
      x = ax + (bx - ax) * (go / (dist || 1));
      z = az + (bz - az) * (go / (dist || 1));
      heron.ahead = 0;
      heading = ahead;
    } else {
      x = bx;
      z = bz;
      heading = ahead;
      const u = (ph - walk1) / 0.14;
      if (u < 1) heronStrike(u, heron);
      else heronStand(rnd(w.seed, k, 43) < 0.5 ? 0 : 1, clock, w.seed, heron);
    }
    // (On its stone, or with its feet on the bed.)
    place(x, wadeY(m, x, z), z, heading, 0, s);
    poseHeron(art, heron, base, frame);
    return true;
  }

  /**
   * The fox crosses open ground at night at a trot, its brush level; halfway it stops to look
   * with a forepaw raised, or pounces on something in the grass; then on its way.
   */
  function drawFox(w: Wild, art: WildArt): boolean {
    if (!ctx) return false;
    const s = w.scale * grown;
    const legs = art.legs!;
    const dx = w.cx - w.x;
    const dz = w.cz - w.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    const run = len / FOX_PACE;
    const cyc = 80 + rnd(w.seed, 0, 41) * 30;
    const tt = clock + rnd(w.seed, 1, 43) * cyc;
    const k = Math.floor(tt / cyc);
    const t = tt - k * cyc;
    if (t >= run + FOX_PAUSE) return false;
    const half = run * 0.45;
    const pounce = rnd(w.seed, k, 45) < 0.4;
    // The way covered (tiles): up to the pause, held there, then on.
    const along =
      t < half ? t * FOX_PACE : t < half + FOX_PAUSE ? half * FOX_PACE : (t - FOX_PAUSE) * FOX_PACE;
    const back = k % 2 === 1;
    const u = back ? 1 - along / len : along / len;
    let x = w.x + dx * u;
    let z = w.z + dz * u;
    const heading = Math.atan2(back ? -dx : dx, back ? -dz : dz);
    const stride = groundStride(w, legs, FOX_TROT, FOX_PACE);
    foxGo(legs, FOX_TROT, along / stride, stride / s, quad);
    foxCarries(foxLook, 'trot', along / stride);
    if (t >= half && t < half + FOX_PAUSE) {
      const p = (t - half) / FOX_PAUSE;
      // Out of its trot and back into it.
      const into = ease(Math.min(1, p * 9, (1 - p) * 9));
      if (pounce) {
        // A short leap forward onto the mouse.
        const pu = Math.min(0.999, p * 1.25);
        mixQuadPose(quad, foxPounce(legs, pu, still), into, quad);
        const hop = 0.24 * s * Math.min(1, Math.max(0, (pu - 0.34) / 0.42));
        x += Math.sin(heading) * hop;
        z += Math.cos(heading) * hop;
        blendFox(foxLook, foxPounceLook(foxLookB, pu), into);
      } else {
        // Stopped, a forepaw up, looking off to one side and back.
        mixQuadPose(
          quad,
          foxPaw(legs, ease(Math.min(1, p * 5, (1 - p) * 5)), clock * 0.3, still),
          into,
          quad,
        );
        Object.assign(foxLookB, { neck: -0.12, poll: 0.02, brushLift: -0.8, brushCurl: 0.8, brushSway: 0 });
        foxLookB.headYaw = 0.75 * Math.sin(Math.PI * p) * (rnd(w.seed, k, 47) < 0.5 ? 1 : -1);
        foxLookB.brushSweep = 0.12 * Math.sin(clock * 2.1);
        blendFox(foxLook, foxLookB, into);
      }
    }
    const y = groundY(ctx.mirror, x, z);
    place(x, y, z, heading, 0, s);
    poseFox(art, quad, base, foxLook, frame);
    blobs?.push(x, y, z, art.shadow * s, art.shadow * s * 1.8, heading);
    return true;
  }

  /**
   * Hares: two up on their hind legs, boxing, a leap now and then, until one runs and the other after it,
   * round and round, and they sit and get their breath. One alone lies low, sits up tall, or lopes off.
   */
  function drawHare(w: Wild, art: WildArt, fl: Flight | undefined): boolean {
    const s = w.scale * grown;
    if (fl) {
      const run = (clock - fl.at) * FLEE.hare!;
      return run < fl.dist * 2.2 && bolting(w, fl, run, BOUND * 1.2, s, art, 0xffffff);
    }
    if (w.pair === undefined) {
      const at = here(w);
      if (at.moving) return hopping(w, at, s, art, 0xffffff);
      const what: RabbitDo =
        at.rest < 0.25 ? 'sit' : at.rest < 0.6 ? 'freeze' : rnd(w.seed, at.k, 61) < 0.5 ? 'up' : 'nibble';
      return put(art, rabbitRest(what, clock, w.seed, rabbitA), at.x, at.z, at.heading, s);
    }
    // The two share a seed, so they share the bout: boxing, a chase round, breath.
    const side = w.pair === 0 ? 1 : -1;
    const bout = 17 + rnd(w.seed, 0, 63) * 5;
    const tt = clock + rnd(w.seed, 1, 65) * bout;
    const k = Math.floor(tt / bout);
    const t = tt - k * bout;
    const turn = rnd(w.seed, k, 67) * Math.PI * 2;
    const box = 6.5;
    const chase = 4.4;
    if (t < box) {
      // Round each other slowly as they spar; every so often one goes straight up in the air.
      const a = turn + t * 0.25;
      const gap = 0.088 * s + 0.012 * Math.sin(t * 5.3);
      const x = w.x + Math.sin(a) * gap * side;
      const z = w.z + Math.cos(a) * gap * side;
      const p = rabbitRest('up', clock, w.seed + w.pair, rabbitA);
      const leap = (t * 0.55 + w.pair * 0.5) % 1;
      const jump = leap < 0.16 && t > 0.8 ? Math.sin((leap / 0.16) * Math.PI) : 0;
      p.pitch -= 0.08 + 0.12 * Math.sin(t * 6 + w.pair * 2);
      p.rise += jump * 0.05;
      for (const f of [0, 1] as const) {
        const punch = Math.max(0, Math.sin(t * 17 + f * Math.PI + w.pair * 1.3));
        // (Upright, the body's own -y is before it and its +z up.)
        const paw = p.foreBody[f];
        paw[1] -= 0.006 + 0.022 * punch;
        paw[2] += 0.012 + 0.012 * punch;
        p.paw[f] = 0.9 - 0.7 * punch;
        if (jump > 0) p.hind[f][1] += jump * 0.018;
      }
      p.head[0] -= 0.25;
      const into = Math.min(1, t / 0.4, (box - t) / 0.3);
      if (into < 1) blendRabbit(rabbitRest('sit', clock, w.seed, rabbitB), p, Math.max(0, into), p);
      return put(art, p, x, z, a + (side > 0 ? Math.PI : 0), s);
    }
    // Never both on one spot: across from each other as the chase begins and ends, one behind the other in it.
    const apart = (grow: number): number => (w.pair ? Math.PI + (0.95 - Math.PI) * grow : 0);
    if (t < box + chase) {
      const u = t - box;
      const speed = 2.1;
      const grow = Math.min(1, u / 0.5) * Math.min(1, (chase - u) / 0.5);
      const a = turn + 1.6 + (speed * u) / CHASE - apart(grow);
      const r = 0.12 * s + (CHASE - 0.12 * s) * grow;
      const len = BOUND * 0.8 * Math.pow(s, HOP_GROWS);
      const p = rabbitHop((speed * u) / len, len / s, true, rabbitA);
      p.ahead = 0;
      return put(art, p, w.x + Math.sin(a) * r, w.z + Math.cos(a) * r, a + Math.PI / 2, s);
    }
    // Breath, and then a hop or two round to where the next bout begins.
    const a = turn + 1.6 + (2.1 * chase) / CHASE - apart(0);
    const back = Math.max(0, 1 - (bout - t) / 0.7);
    if (back > 0) {
      const next = rnd(w.seed, k + 1, 67) * Math.PI * 2 - apart(0);
      const round = Math.atan2(Math.sin(next - a), Math.cos(next - a));
      const at = a + round * back;
      const r = (0.2 - 0.112 * back) * s;
      const p = rabbitHop(back * 2, 0.24, false, rabbitA);
      p.ahead = 0;
      return put(
        art,
        p,
        w.x + Math.sin(at) * r,
        w.z + Math.cos(at) * r,
        at + (round < 0 ? -1 : 1) * (Math.PI / 2),
        s,
      );
    }
    const p = rabbitRest(w.pair === 0 ? 'sit' : 'up', clock, w.seed + w.pair, rabbitA);
    return put(art, p, w.x + Math.sin(a) * 0.2 * s, w.z + Math.cos(a) * 0.2 * s, a + Math.PI / 2, s);
  }

  /** A rabbit's or a hare's pose in its place. */
  function put(
    art: WildArt,
    p: RabbitPose,
    x: number,
    z: number,
    heading: number,
    s: number,
    coatHex = 0xffffff,
  ): boolean {
    if (!ctx) return false;
    const y = groundY(ctx.mirror, x, z);
    place(x, y, z, heading, 0, s);
    poseRabbit(art, p, base, coatHex, frame);
    blobs?.push(x, y, z, art.shadow * s, art.shadow * s * 1.6, heading);
    return true;
  }

  /** The badger goes to and fro along its edge of the wood at a trundle, and every few steps there is something to dig for. */
  function drawBadger(w: Wild, art: WildArt): boolean {
    if (!ctx) return false;
    const legs = art.legs!;
    const [dx, dz] = [w.cx - w.x, w.cz - w.z];
    const len = Math.hypot(dx, dz) || 1;
    const pace = 0.2;
    // Legs of the way of a second or six, a rummage between.
    const legLen = 1.1 + rnd(w.seed, 0, 81) * 0.5;
    const dig = 4.5;
    const each = legLen / pace + dig;
    const n = Math.max(1, Math.round(len / legLen));
    const tt = clock + rnd(w.seed, 1, 83) * each * n * 2;
    const i = Math.floor(tt / each);
    const t = tt - i * each;
    const back = Math.floor(i / n) % 2 === 1;
    const step = i % n;
    const going = t < legLen / pace;
    const share = (step + Math.min(1, (t * pace) / legLen)) / n;
    const u = back ? 1 - share : share;
    // The path bows a little, as a beaten one does.
    const bow = Math.sin(u * Math.PI * 2) * 0.28;
    const [nx, nz] = [-dz / len, dx / len];
    const x = w.x + dx * u + nx * bow;
    const z = w.z + dz * u + nz * bow;
    const slope = (Math.cos(u * Math.PI * 2) * 0.28 * Math.PI * 2) / len;
    let heading = Math.atan2(dx + nx * slope * len, dz + nz * slope * len) + (back ? Math.PI : 0);
    const s = w.scale * grown;
    const stride = groundStride(w, legs, BADGER_WALK, pace);
    const ph = (i * legLen + Math.min(legLen, t * pace)) / stride;
    quadGait(legs, BADGER_WALK, ph, stride / s, quad);
    // Its nose along the ground, from side to side of the way.
    badgerLook.neck = 0.42;
    badgerLook.poll = -0.12 + 0.05 * Math.sin(clock * 5.3);
    badgerLook.yaw = 0.2 * Math.sin(ph * Math.PI * 2 + 0.8) + 0.16 * Math.sin(clock * 0.9 + w.seed);
    if (!going) {
      const v = t - legLen / pace;
      const down = ease(Math.min(1, v * 2, (dig - v) * 2));
      // At it with both forepaws, one and then the other, and a look at what has come up.
      const work = Math.max(0, Math.sin(v * 1.7)) > 0.25 ? 1 : 0;
      quadRest(legs, 'stand', clock * 0.3, still);
      still.pitch = 0.1;
      still.rise -= 0.006;
      for (const f of [0, 1] as const) {
        const paw = Math.sin(clock * 13 + f * Math.PI);
        still.feet[f][1] += 0.014 * Math.max(0, paw) * work;
        still.feet[f][2] += (0.012 + 0.018 * Math.cos(clock * 13 + f * Math.PI)) * work;
      }
      quadSolve(legs, still);
      mixQuadPose(quad, still, down, quad);
      badgerLook.neck += (0.78 - 0.42 + 0.04 * Math.sin(clock * 13) * work) * down;
      badgerLook.poll += 0.18 * down;
      badgerLook.yaw += (Math.sin(clock * 2.3 + w.seed) * 0.35 - badgerLook.yaw) * down;
      heading += Math.sin(v * 1.3) * 0.25 * down;
    }
    const y = groundY(ctx.mirror, x, z);
    place(x, y, z, heading, 0, s);
    poseBadger(art, quad, base, badgerLook, frame);
    blobs?.push(x, y, z, art.shadow * s, art.shadow * s * 1.5, heading);
    return true;
  }

  /** When each hedgehog last heard feet. */
  const heard = new Map<number, number>();

  /** A hedgehog potters, nose down, at no great speed; anybody near, and it is a ball until it has thought about it. */
  function drawHedgehog(w: Wild, art: WildArt): boolean {
    if (!ctx) return false;
    const at = wander(w, clock * 0.8, 0.42, open, 0.6);
    const folk = ctx.mirror.folk;
    if (folk.length && folkNear(folk, at.x, at.z, HEDGEHOG_FEAR)) heard.set(w.seed, clock);
    const ball = clock - (heard.get(w.seed) ?? -99) < HEDGEHOG_WAIT;
    const s = w.scale * grown;
    const y = groundY(ctx.mirror, at.x, at.z);
    const going = at.moving ? ease(Math.min(1, at.u * 8, (1 - at.u) * 8)) : 0;
    place(at.x, y, at.z, at.heading, 0, s);
    poseHedgehog(art, ball, clock * 1.9, going, clock + (w.seed % 40), base, frame);
    blobs?.push(at.x, y, at.z, art.shadow * s * 1.1, art.shadow * s * 1.5, at.heading);
    return true;
  }

  /** A squirrel: down the trunk, out over the grass in bounds, up on its haunches with a nut, and home again. */
  function drawSquirrel(w: Wild, art: WildArt): boolean {
    if (!ctx) return false;
    const m = ctx.mirror;
    const tree = m.layers.tree;
    if (!tree) return false;
    const [tx, tz] = trunkAt(standing(tree, w.cx, w.cz), w.cx, w.cz);
    const cyc = 15 + rnd(w.seed, 0, 91) * 9;
    const tt = clock + rnd(w.seed, 1, 93) * cyc;
    const k = Math.floor(tt / cyc);
    const t = tt - k * cyc;
    // Where it takes its nut this time: a tile's middle, more or less.
    const nx = w.x + (rnd(w.seed, k, 95) - 0.5) * 0.7;
    const nz = w.z + (rnd(w.seed, k, 97) - 0.5) * 0.7;
    const away = Math.atan2(nx - tx, nz - tz);
    const d = Math.hypot(nx - tx, nz - tz);
    const foot = 0.13;
    const [climb, dash] = [1.5, (d - foot) / 0.95];
    const s = w.scale * grown;
    const high = 1.05;
    const sit = cyc - 2 * (climb + dash) - 3.5;
    // A bound is about its own length and a half.
    const bound = 0.24 * Math.pow(s, HOP_GROWS);
    let u = t;
    const trunk = (up: number, down: boolean): boolean => {
      // On the bark, head up or head down, belly to the wood.
      const x = tx + Math.sin(away) * (foot * 0.78);
      const z = tz + Math.cos(away) * (foot * 0.78);
      const y = groundY(m, x, z) + 0.05 + up * high;
      e.set(down ? Math.PI / 2 : -Math.PI / 2, down ? away : away + Math.PI, 0);
      q.setFromEuler(e);
      p.set(x, y, z);
      sc.set(s, s, s);
      base.compose(p, q, sc);
      poseSquirrelGoing(art, (up * high * 1.6) / bound, base, frame, 1);
      return true;
    };
    const ground = (x: number, z: number, heading: number, run: number): boolean => {
      const y = groundY(m, x, z);
      place(x, y, z, heading, 0, s);
      if (run >= 0) poseSquirrelGoing(art, run / bound, base, frame);
      else poseSquirrelSat(art, clock, w.seed % 40, base, frame);
      blobs?.push(x, y, z, art.shadow * s, art.shadow * s * (run >= 0 ? 2 : 1.2), heading);
      return true;
    };
    if (u < climb) return trunk(1 - u / climb, true);
    u -= climb;
    const along = (v: number): [number, number] => {
      const r = foot + (d - foot) * v;
      return [tx + Math.sin(away) * r, tz + Math.cos(away) * r];
    };
    if (u < dash) return ground(...along(u / dash), away, u * 0.95);
    u -= dash;
    if (u < sit) return ground(nx, nz, away + (rnd(w.seed, k, 99) - 0.5) * 2.2, -1);
    u -= sit;
    if (u < dash) return ground(...along(1 - u / dash), away + Math.PI, u * 0.95);
    u -= dash;
    if (u < climb) return trunk(u / climb, false);
    return false;
  }

  /** An otter: round its pool with only a head and a back to show for it, under, and up on its back with a fish. */
  function drawOtter(w: Wild, art: WildArt): boolean {
    if (!ctx) return false;
    const cyc = 24;
    const tt = clock + rnd(w.seed, 1, 101) * cyc;
    const k = Math.floor(tt / cyc);
    const t = tt - k * cyc;
    const way = rnd(w.seed, k, 103) < 0.5 ? 1 : -1;
    const from = rnd(w.seed, 0, 105) * Math.PI * 2;
    const ring = (a: number): [number, number] => [
      w.x + Math.cos(a) * w.cx * 0.7,
      w.z + Math.sin(a) * w.cz * 0.7,
    ];
    const swim = 11;
    const under = 2.2;
    const s = w.scale * grown;
    const bob = Math.sin(clock * 1.9 + w.seed) * 0.006;
    const y = WATER_Y;
    if (t < swim) {
      const a = from + way * t * 0.42;
      const [x, z] = ring(a);
      const [x2, z2] = ring(a + way * 0.05);
      // Down by the head at the end of it, the back and then the rudder following it over.
      const dive = Math.max(0, (t - swim + 0.9) / 0.9);
      place(
        x,
        y + bob + (0.02 * Math.sin(dive * Math.PI) - dive * dive * 0.2) * s,
        z,
        Math.atan2(x2 - x, z2 - z),
        0,
        s,
      );
      poseOtterSwim(art, clock, dive, base, frame);
      return true;
    }
    if (t < swim + under) return false;
    const u = t - swim - under;
    const [x, z] = ring(from + way * (swim + 3) * 0.42);
    const up = Math.min(1, u / 0.6, (cyc - t) / 0.5);
    place(x, y + bob - (1 - up) * 0.09, z, from + u * 0.12 * way, 0, s);
    poseOtterFloat(art, clock, base, frame);
    return true;
  }

  function drawFlock(w: Wild, art: WildArt): void {
    if (!ctx) return;
    const pl = poolFor(art.body);
    if (!pl) return;
    const t = clock * 0.6 + (w.seed % 1000);
    const cx = w.x + Math.sin(t * 0.11) * 3;
    const cz = w.z + Math.cos(t * 0.09) * 3;
    const cy = groundY(ctx.mirror, w.x, w.z) + 4.5 + Math.sin(t * 0.2) * 0.8;
    // The flock's shape stretches, flattens and folds; the whole turns slowly.
    const sx = 2.8 + Math.sin(t * 0.4) * 1.2;
    const sy = 0.7 + Math.sin(t * 0.31 + 1) * 0.4;
    const sz = 1.5 + Math.cos(t * 0.27) * 0.7;
    const yaw = t * 0.35;
    const tilt = Math.sin(t * 0.23) * 0.35;
    const cyw = Math.cos(yaw);
    const syw = Math.sin(yaw);
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const n = w.scale;
    for (let i = 0; i < n; i++) {
      // Each bird a seeded point in a soft ball, packed denser near the middle.
      const a = hash2(i, w.seed % 997, 61) * Math.PI * 2;
      const b = hash2(i, w.seed % 991, 63) * 2 - 1;
      const r = Math.sqrt(hash2(i, w.seed % 983, 65));
      const rb = Math.sqrt(1 - b * b) * r;
      let ox = Math.cos(a) * rb * sx;
      let oy = b * r * sy;
      const oz = Math.sin(a) * rb * sz;
      oy += Math.sin(ox * 0.9 + t * 1.4) * 0.5;
      ox += Math.sin(oz * 0.8 + t * 0.9) * 0.35;
      // Tilt about x, then turn about y.
      const y1 = oy * ct - oz * st;
      const z1 = oy * st + oz * ct;
      const x2 = ox * cyw + z1 * syw;
      const z2 = -ox * syw + z1 * cyw;
      const flap = 0.55 + 0.45 * Math.abs(Math.sin(clock * 14 + i * 1.7));
      e.set(0, yaw + Math.PI / 2, 0);
      q.setFromEuler(e);
      p.set(cx + x2, cy + y1, cz + z2);
      sc.set(flap, 1, 1);
      pl.push(m.compose(p, q, sc), coat.setRGB(1, 1, 1));
    }
    wildlifeShown.starling += n;
  }

  return {
    id: 'wildlife',
    motion: 'moving',
    setNear(distance) {
      figureNear = distance;
      ctx?.invalidate();
    },
    init(c) {
      ctx = c;
      blobs = blobChannel(c, 'wildlife');
      dirty = true;
      offSpots = registerSoundSpots('wildlife', (q) =>
        wildSoundSpots(sounding, wetDamp(c.mirror.weather.value?.today), q),
      );
    },
    update(change) {
      if (
        change.full ||
        change.buildings ||
        ['tree', 'road', 'water', 'fieldOwner'].some((l) => change.rects.has(l as never))
      )
        dirty = true;
    },
    frame(dt) {
      return draw(dt);
    },
    coming() {
      const env = ctx?.env;
      if (!env || figureNear <= 0) return [];
      const kinds = new Set(wilds.map((w) => w.kind));
      kinds.delete('starling');
      return [...kinds].map((k) => {
        const making = wildMaking(k, 'near', deerCoat(season, env.shown.day));
        return {
          making,
          ready: () => {
            for (const g of new Set(Object.values(making.get().parts))) if (g) poolFor(g);
          },
        };
      });
    },
    dispose() {
      offSpots?.();
      offSpots = null;
      for (const pl of pools.values()) pl.dispose();
      pools.clear();
    },
  };
}
