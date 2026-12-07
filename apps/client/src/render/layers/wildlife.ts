import { wildArt, type WildArt, type WildKind } from '@qoti/art';
import { AGENT_STRIDE, MAP_SIZE } from '@qoti/sim';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { spotRange, wetDamp } from '../../audio/street';
import { hash2 } from '../coords';
import { FramePool } from '../pool';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from '../soundSpots';
import { groundY, WATER_Y } from '../surface';
import { animalNear } from './animals';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

/**
 * P6E wildlife: the larger, rarer creatures beyond the village, for looks only. Deer graze at the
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
export interface WildReader {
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
  return {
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
}

const T_GRASS = 0;
const T_MEADOW = 1;
const T_FOREST = 2;
const T_FIELD = 7;
const RIVER = 1;

/** Most of each kind about the focus, per preset level. */
export const WILD_CAP: Record<'none' | 'some' | 'all', Record<WildKind, number>> = {
  none: { deer: 0, rabbit: 0, fox: 0, heron: 0, starling: 0 },
  some: { deer: 4, rabbit: 5, fox: 1, heron: 1, starling: 90 },
  all: { deer: 7, rabbit: 9, fox: 1, heron: 2, starling: 170 },
};

/** How far from the focus wildlife is placed (tiles). */
export const WILD_REACH = 22;
/** The plots wildlife is chanced in (tiles a side). */
const PLOT = 8;

/** Who is about by the hour and season. */
export function wildAbout(hour: number, season: number, day: number, frozen = false): Set<WildKind> {
  const on = new Set<WildKind>();
  if ((hour >= 4.5 && hour < 8.5) || (hour >= 17.5 && hour < 21)) on.add('deer');
  if (hour >= 5.5 && hour < 20.5) on.add('rabbit');
  if (hour >= 19.5 || hour < 5) on.add('fox');
  if (hour >= 7 && hour < 18.5 && !frozen) on.add('heron');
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
  const n: Record<WildKind, number> = { deer: 0, rabbit: 0, fox: 0, heron: 0, starling: 0 };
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
            scale: 1.25 + h(28, i) * 0.25,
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
        out.push({
          kind: 'heron',
          seed: Math.floor(h(33) * 1e6),
          x: x + 0.5 + bank[0] * 0.2,
          z: z + 0.5 + bank[1] * 0.2,
          cx: x + 0.5 - bank[0] * 12,
          cz: z + 0.5 - bank[1] * 12,
          scale: 1,
        });
        n.heron++;
        break;
      }
    }
  }
  const slot = Math.floor(inp.hour * 2);
  const g = (salt: number, i = 0) =>
    hash2(day * 13 + i, slot * 7 + Math.floor(inp.focusX / 24) * 5, salt + Math.floor(inp.focusZ / 24) * 11);
  // A fox crossing: a straight run over open ground past the focus, now and then.
  if (about.has('fox') && cap.fox > 0 && g(41) < 0.7) {
    for (let t = 0; t < 40; t++) {
      const sx = Math.floor(inp.focusX + (g(42, t) - 0.5) * WILD_REACH * 1.6);
      const sz = Math.floor(inp.focusZ + (g(43, t) - 0.5) * WILD_REACH * 1.6);
      const a = g(44, t) * Math.PI * 2;
      const len = 9 + Math.floor(g(46, t) * 6);
      const ex = sx + Math.sin(a) * len;
      const ez = sz + Math.cos(a) * len;
      let clear = true;
      for (let s = 0; s <= len && clear; s++) {
        const x = Math.floor(sx + 0.5 + Math.sin(a) * s);
        const z = Math.floor(sz + 0.5 + Math.cos(a) * s);
        const ok = inMap(x, z) && !m.water(x, z) && !m.occupant(x, z) && !m.road(x, z) && !m.tree(x, z);
        if (!ok) clear = false;
      }
      if (!clear) continue;
      out.push({
        kind: 'fox',
        seed: Math.floor(g(45, t) * 1e6),
        x: sx + 0.5,
        z: sz + 0.5,
        cx: ex + 0.5,
        cz: ez + 0.5,
        scale: 1,
      });
      break;
    }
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
}

/**
 * A grazer's wander, a pure function of its seed and the time: it rests a while at a seeded spot
 * near home, then walks (or hops) to the next, and so on. `ok` keeps the spots on open ground.
 */
export function wander(w: Wild, t: number, radius: number, ok: (x: number, z: number) => boolean): Pose {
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
  const restShare = 0.72;
  if (ph < restShare || (Math.abs(bx - ax) < 1e-3 && Math.abs(bz - az) < 1e-3)) {
    const settled =
      Math.abs(ax - px) < 1e-3 && Math.abs(az - pz) < 1e-3 ? rnd(w.seed, k, 13) * 6.283 : before;
    return { x: ax, z: az, heading: settled, moving: 0, u: 0, k, rest: Math.min(1, ph / restShare) };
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
  };
}

/** How close folk come before each kind takes flight (tiles). */
export const SHY: Partial<Record<WildKind, number>> = { deer: 3, rabbit: 2.5, heron: 3.5 };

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

/** P7A: one drawn wild animal as its sound hears it; `fled` is seconds since it took flight, or -1. */
export interface WildSound {
  kind: WildKind;
  seed: number;
  x: number;
  z: number;
  fled: number;
}

/** P7A: a flight's sound is due for this long after it starts (the heron's croak, the deer's snap). */
export const FLIGHT_WINDOW = 3;

/**
 * P7A: the wildlife's sound spots (docs/build/cycle-p7a-world-sounds.md), from what is drawn: the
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
}

/** Counts by kind of what the layer drew last (debug and tests). */
export const wildlifeShown: Record<WildKind, number> = { deer: 0, rabbit: 0, fox: 0, heron: 0, starling: 0 };
/** Debug shots: seconds to skip the wildlife's own clock ahead by, on the next frame. */
export const wildlifeSkip = { seconds: 0, hold: false, days: 0 };
/** Counts by kind of what the layer's plan holds now (some are between crossings or fled). */
export const wildlifePlanned: Record<WildKind, number> = {
  deer: 0,
  rabbit: 0,
  fox: 0,
  heron: 0,
  starling: 0,
};
/** Where each animal drawn last frame stood (debug shots): kind, x, z. */
export const wildlifeSpots: [WildKind, number, number][] = [];

interface Pools {
  art: WildArt;
  body: FramePool;
  head?: FramePool;
  leg?: FramePool;
  wing?: FramePool;
}

export function wildlifeLayer(): RenderLayer & { setNear(distance: number): void } {
  let ctx: LayerContext | null = null;
  let blobs: BlobChannel | null = null;
  let wilds: Wild[] = [];
  const pools = new Map<string, Pools>();
  /** P6G: animals within this many tiles are drawn in the near make (kits/wildlife.ts); 0 is off. */
  let figureNear = 0;
  const flights = new Map<number, Flight>();
  /** P7A: what was drawn last frame, for the sound. */
  const sounding: WildSound[] = [];
  let offSpots: (() => void) | null = null;
  let key = '';
  let dirty = true;
  let clock = 0;
  let nextLook = 0;
  let lastDrawn = false;
  const m = new Matrix4();
  const base = new Matrix4();
  const part = new Matrix4();
  const q = new Quaternion();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const sc = new Vector3(1, 1, 1);
  const one = new Vector3(1, 1, 1);
  const camPos = new Vector3();

  function poolsFor(kind: WildKind, close = false): Pools | null {
    if (!ctx) return null;
    const key = close && kind !== 'starling' ? `${kind}:near` : kind;
    let pl = pools.get(key);
    if (!pl) {
      const art = wildArt(kind, close ? 'near' : 'far');
      const make = (g: typeof art.body | undefined) =>
        g ? new FramePool(ctx!.scene, g, ctx!.material) : undefined;
      pl = { art, body: make(art.body)!, head: make(art.head), leg: make(art.leg), wing: make(art.wing) };
      pools.set(key, pl);
    }
    return pl;
  }

  let reader: WildReader | null = null;
  const open = (x: number, z: number) => !!reader && openTile(reader, x, z);

  /** The body's frame: position, heading, a pitch about a point and a scale. */
  function place(x: number, y: number, z: number, heading: number, pitch: number, s: number): Matrix4 {
    e.set(pitch, heading, 0);
    q.setFromEuler(e);
    p.set(x, y, z);
    sc.set(s, s, s);
    return base.compose(p, q, sc);
  }

  function pushPart(
    pool: FramePool | undefined,
    pivot: readonly number[],
    pitch: number,
    yaw = 0,
    roll = 0,
  ): void {
    if (!pool) return;
    const [nx, ny, nz] = pivot as [number, number, number];
    e.set(pitch, yaw, roll);
    q.setFromEuler(e);
    p.set(nx, ny, nz);
    part.compose(p, q, one);
    m.multiplyMatrices(base, part).multiply(part.makeTranslation(-nx, -ny, -nz));
    pool.push(m);
  }

  function legs(pl: Pools, gait: number, swing: number, near: boolean): void {
    if (!pl.leg || !near) return;
    pl.art.hips.forEach(([hx, hy, hz], i) => {
      const diag = i === 0 || i === 3 ? 0 : Math.PI;
      e.set(Math.sin(gait + diag) * swing, 0, 0);
      q.setFromEuler(e);
      p.set(hx, hy, hz);
      part.compose(p, q, one);
      pl.leg!.push(m.multiplyMatrices(base, part));
    });
  }

  /** Starts a flight for any shy animal folk have come near (checked a few times a second). */
  function lookForFolk(): void {
    if (!ctx) return;
    const frame = ctx.mirror.agents.latest;
    if (!frame.length) return;
    for (const w of wilds) {
      const r = SHY[w.kind];
      if (!r || flights.has(w.seed)) continue;
      const at = here(w);
      const f = folkNear(frame, at.x, at.z, r);
      if (!f) continue;
      // Deer and rabbits run for their cover; the heron flies off away from them.
      let dx = w.kind === 'heron' ? at.x - f[0] : w.cx - at.x;
      let dz = w.kind === 'heron' ? at.z - f[1] : w.cz - at.z;
      const l = Math.sqrt(dx * dx + dz * dz) || 1;
      dx /= l;
      dz /= l;
      flights.set(w.seed, {
        at: clock,
        x: at.x,
        z: at.z,
        dx,
        dz,
        dist: w.kind === 'heron' ? 14 : Math.max(2, l + 0.6),
      });
    }
  }

  function here(w: Wild): Pose {
    return wander(w, clock, w.kind === 'deer' ? 1.6 : w.kind === 'rabbit' ? 1.1 : 0.25, open);
  }

  function draw(dt: number): boolean {
    if (!ctx || !ctx.env) return false;
    const env = ctx.env;
    clock += (wildlifeSkip.hold ? 0 : dt) + wildlifeSkip.seconds;
    wildlifeSkip.seconds = 0;
    if (dirty || clock >= nextLook) {
      const { hour, season } = env.shown;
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
        });
        for (const k of Object.keys(wildlifePlanned) as WildKind[]) wildlifePlanned[k] = 0;
        for (const w of wilds) wildlifePlanned[w.kind]++;
        // Flights are forgotten after a minute: whoever fled may come back on the next look.
        for (const [s, fl] of flights) if (clock - fl.at > 60) flights.delete(s);
      }
      lookForFolk();
      nextLook = clock + 0.3;
    }
    for (const pl of pools.values()) {
      pl.body.begin();
      pl.head?.begin();
      pl.leg?.begin();
      pl.wing?.begin();
    }
    blobs?.begin();
    for (const k of Object.keys(wildlifeShown) as WildKind[]) wildlifeShown[k] = 0;
    wildlifeSpots.length = 0;
    sounding.length = 0;
    camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
    for (const w of wilds) {
      const pl = poolsFor(w.kind, animalNear(w.x - camPos.x, w.z - camPos.z, camPos.y, figureNear));
      if (!pl) continue;
      const near = (w.x - camPos.x) ** 2 + (w.z - camPos.z) ** 2 < 45 * 45;
      const fl = flights.get(w.seed);
      if (w.kind === 'deer' || w.kind === 'rabbit') {
        if (!drawGrazer(w, pl, fl, near)) continue;
      } else if (w.kind === 'heron') {
        if (!drawHeron(w, pl, fl)) continue;
      } else if (w.kind === 'fox') {
        if (!drawFox(w, pl, near)) continue;
      } else {
        drawFlock(w, pl);
        sounding.push({ kind: w.kind, seed: w.seed, x: w.x, z: w.z, fled: -1 });
        continue;
      }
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
    for (const pl of pools.values()) {
      pl.body.finish();
      pl.head?.finish();
      pl.leg?.finish();
      pl.wing?.finish();
    }
    blobs?.end();
    const drawn = Object.values(wildlifeShown).some((v) => v > 0);
    const changed = drawn || lastDrawn;
    lastDrawn = drawn;
    return changed;
  }

  function drawGrazer(w: Wild, pl: Pools, fl: Flight | undefined, near: boolean): boolean {
    if (!ctx) return false;
    const deer = w.kind === 'deer';
    let x: number;
    let z: number;
    let heading: number;
    let lift = 0;
    let pitch = 0;
    let headPitch = 0;
    let gait = 0;
    let swing = 0;
    if (fl) {
      // Bounding (deer) or darting (rabbits) for cover, then gone into it.
      const speed = deer ? 2.6 : 3.2;
      const s = (clock - fl.at) * speed;
      if (s >= fl.dist) return false;
      x = fl.x + fl.dx * s;
      z = fl.z + fl.dz * s;
      heading = Math.atan2(fl.dx, fl.dz);
      const hops = s / (deer ? 1.1 : 0.45);
      const arc = Math.abs(Math.sin(hops * Math.PI));
      lift = arc * (deer ? 0.16 : 0.06) * w.scale;
      pitch = Math.cos(hops * Math.PI) * (deer ? 0.25 : 0.35);
      headPitch = -0.2;
      gait = hops * Math.PI;
      swing = 0.9;
    } else {
      const pose = here(w);
      x = pose.x;
      z = pose.z;
      heading = pose.heading;
      if (pose.moving) {
        if (deer) {
          gait = pose.u * 6 * Math.PI;
          swing = 0.45;
          headPitch = 0.1;
        } else {
          // A few unhurried hops.
          const hops = pose.u * 4;
          lift = Math.abs(Math.sin(hops * Math.PI)) * 0.05 * w.scale;
          pitch = Math.cos(hops * Math.PI) * 0.3;
        }
      } else {
        // Resting: deer graze with a look up now and then; rabbits sit, sit up tall, wash.
        const look = rnd(w.seed, pose.k, 21) < 0.5 && pose.rest > 0.35 && pose.rest < 0.65;
        if (deer) {
          headPitch = look
            ? -0.15 + Math.sin(clock * 0.9 + w.seed) * 0.06
            : 0.85 + Math.sin(clock * 3 + w.seed) * 0.05;
        } else if (look) {
          pitch = -0.75;
          lift = 0.025 * w.scale;
        } else if (rnd(w.seed, pose.k, 23) < 0.4 && pose.rest > 0.1 && pose.rest < 0.3) {
          pitch = -0.3 + Math.sin(clock * 9) * 0.08;
        }
      }
    }
    const y = groundY(ctx.mirror, x, z);
    place(x, y + lift, z, heading, pitch, w.scale);
    pl.body.push(base);
    if (deer) {
      pushPart(pl.head, pl.art.neck, headPitch, fl ? 0 : Math.sin(clock * 0.5 + w.seed) * 0.15);
      legs(pl, gait, swing, near);
    }
    blobs?.push(x, y, z, pl.art.shadow * w.scale, pl.art.shadow * w.scale * 1.6, heading);
    return true;
  }

  function drawHeron(w: Wild, pl: Pools, fl: Flight | undefined): boolean {
    if (!ctx) return false;
    const stand = WATER_Y - 0.07;
    if (fl) {
      // Up and away on slow, deep wingbeats; gone once well off.
      const t = clock - fl.at;
      const s = t * 1.6;
      if (s >= fl.dist) return false;
      const x = fl.x + fl.dx * s;
      const z = fl.z + fl.dz * s;
      const y = stand + Math.min(3, t * 0.9) + Math.sin(t * 3) * 0.04;
      place(x, y, z, Math.atan2(fl.dx, fl.dz), 1.2, w.scale);
      pl.body.push(base);
      const beat = Math.sin(t * Math.PI * 2 * 0.9) * 0.7;
      const [sx, sy, sz] = pl.art.shoulder;
      // The wings hinge at the shoulders (in the body's frame, pitched forward for flight).
      pushPart(pl.wing, [sx, sy, sz], 0, 0, -beat);
      pushWingLeft(pl, [sx, sy, sz], beat);
      return true;
    }
    // Standing: still for long spells, a slow step now and then, and a strike.
    const cyc = 9 + rnd(w.seed, 0, 31) * 5;
    const tt = clock + rnd(w.seed, 1, 33) * cyc;
    const k = Math.floor(tt / cyc);
    const ph = tt / cyc - k;
    const heading = rnd(w.seed, k, 35) * 6.283;
    const strike = ph > 0.55 && ph < 0.66 ? Math.sin(((ph - 0.55) / 0.11) * Math.PI) * 0.9 : 0;
    const step = (rnd(w.seed, k, 37) - 0.5) * 0.3;
    const x = w.x + Math.sin(heading) * step * Math.min(1, ph * 3);
    const z = w.z + Math.cos(heading) * step * Math.min(1, ph * 3);
    place(x, stand, z, heading, strike, w.scale);
    pl.body.push(base);
    return true;
  }

  function pushWingLeft(pl: Pools, sh: readonly number[], beat: number): void {
    if (!pl.wing) return;
    // The left wing: the right one mirrored in x.
    e.set(0, 0, beat);
    q.setFromEuler(e);
    p.set(-sh[0]!, sh[1]!, sh[2]!);
    sc.set(-1, 1, 1);
    part.compose(p, q, sc);
    pl.wing.push(m.multiplyMatrices(base, part));
  }

  function drawFox(w: Wild, pl: Pools, near: boolean): boolean {
    if (!ctx) return false;
    // A crossing every minute and a half or so, there and back again.
    const dx = w.cx - w.x;
    const dz = w.cz - w.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    const pace = 0.9;
    const run = len / pace;
    const cyc = 80 + rnd(w.seed, 0, 41) * 30;
    const tt = clock + rnd(w.seed, 1, 43) * cyc;
    const k = Math.floor(tt / cyc);
    const s = (tt - k * cyc) / run;
    if (s >= 1) return false;
    const back = k % 2 === 1;
    const u = back ? 1 - s : s;
    const x = w.x + dx * u;
    const z = w.z + dz * u;
    const heading = Math.atan2(back ? -dx : dx, back ? -dz : dz);
    const gait = ((s * len) / pl.art.stride) * Math.PI * 2;
    const y = groundY(ctx.mirror, x, z);
    place(x, y + Math.abs(Math.sin(gait)) * 0.008, z, heading, 0, w.scale);
    pl.body.push(base);
    legs(pl, gait, 0.55, near);
    blobs?.push(x, y, z, pl.art.shadow, pl.art.shadow * 1.8, heading);
    return true;
  }

  function drawFlock(w: Wild, pl: Pools): void {
    if (!ctx) return;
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
      pl.body.push(m.compose(p, q, sc));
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
    dispose() {
      offSpots?.();
      offSpots = null;
      for (const pl of pools.values()) {
        pl.body.dispose();
        pl.head?.dispose();
        pl.leg?.dispose();
        pl.wing?.dispose();
      }
      pools.clear();
    },
  };
}
