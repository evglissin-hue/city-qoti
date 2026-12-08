// P5G: moments you can see (docs/build/cycle-p5g-moments.md). Things the sim already tracks, staged
// on the map at the right game hour: a wedding walk to the hall, bunting on a house with a new baby,
// a harvest supper on long tables, the first snow morning with the children out. Pure reads of the
// shared Mirror (the chronicle's ticks, ids, tiles, the clock) through seeded hashes, so both seats
// plan the same moment; nothing here writes sim state. The pose provider (`momentPoses.ts`) stages
// the residents and the moments layer (`layers/moments.ts`) draws the props, both from these plans.
import { content } from '@qoti/content';
import {
  entranceTiles,
  footprintSize,
  MAP_SIZE,
  START_HOUR,
  TILE_FP,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type BuildingView,
  type ResidentView,
  type Rot4,
} from '@qoti/sim';
import { hash2 } from './coords';
import { openTile, type GroundReads } from './festivalGround';
import type { SoundSpot as SoundSpotOut } from './soundSpots';

/** The Mirror's reads the moments plan from (a structural slice, so tests can fake it). */
export interface MomentReads extends GroundReads {
  height(x: number, z: number): number;
  readonly buildings: ReadonlyMap<number, BuildingView>;
  readonly residents: ReadonlyMap<number, ResidentView>;
  readonly chronicle: {
    readonly value: readonly { id: number; tick: number; kind: string; refs: number[] }[];
  };
  readonly weather: { readonly value: { today: string } | null };
  readonly patterns: ReadonlyMap<string, { sites: { x: number; z: number; tiles: number[] }[] }>;
  readonly layers: { readonly fieldOwner?: ArrayLike<number>; readonly tree?: ArrayLike<number> };
  /** Decor near a point (fixed point, `TILE_FP` a tile), when the reads have it. */
  decorNear?(fx: number, fz: number, radius: number): readonly unknown[];
}

export type MomentKind = 'wedding' | 'baby' | 'supper' | 'snow';

/** A point on the ground, in world tiles, with a facing (the agents layer's heading). */
export interface Spot {
  x: number;
  z: number;
  heading: number;
}

/** The wedding walk: the couple from their door to the hall's and back, friends behind. */
export interface WeddingPlan {
  kind: 'wedding';
  key: string;
  /** The walk's first and last tick; the hall's arch and petals stay until `dressedTo`. */
  from: number;
  to: number;
  dressedTo: number;
  couple: [number, number];
  guests: number[];
  /** The way there, tile middles in world tiles (home's door front first), and its length so far at each. */
  path: [number, number][];
  cum: number[];
  /** Ticks spent outbound (the way back takes as long) and at the hall's door. */
  outTicks: number;
  pauseTicks: number;
  /** The hall's door: where it faces from (the entrance tile's middle) and the wall line. */
  door: { x: number; z: number; dx: number; dz: number };
  /** Where each stands at the hall's door: the couple under the arch (0, 1), the friends in an arc behind. */
  gather: Spot[];
}

/** A new baby: bunting along the front of the house, a cradle by the door, a neighbor or two calling. */
export interface BabyPlan {
  kind: 'baby';
  key: string;
  from: number;
  to: number;
  home: number;
  /** Where the bunting runs: along one side, across the front and down the other (world tiles). */
  run: [number, number][];
  door: { x: number; z: number; dx: number; dz: number };
  /** On an open tile by the door, or null when there is none. */
  cradle: Spot | null;
  pram: boolean;
  /** Who calls and when: [resident, first tick, last tick, where they stand]. */
  calls: { id: number; from: number; to: number; at: Spot }[];
  /** Whether the cradle is out at `tick` (fine weather, by day). */
  cradleFrom: number;
  cradleTo: number;
}

/** The harvest supper: long tables on open ground by the farms, the farmers and their families seated. */
export interface SupperPlan {
  kind: 'supper';
  key: string;
  /** Tables up from `from` to `to`; folk seated from `seatFrom` to `seatTo`. */
  from: number;
  to: number;
  seatFrom: number;
  seatTo: number;
  /** Each table's middle and length (along x), world tiles. */
  tables: { x: number; z: number; len: number }[];
  seats: (Spot & { id: number })[];
}

/** The first snow morning: snowmen by homes with children, the children out round them. */
export interface SnowPlan {
  kind: 'snow';
  key: string;
  /** The children are out from `from` to `to`; the snowmen stand from `from` to `standTo`. */
  from: number;
  to: number;
  standTo: number;
  snowmen: { x: number; z: number; seed: number; face: number }[];
  /** A child's ring round a snowman: its middle, radius, start angle, and how they play. */
  kids: { id: number; x: number; z: number; r: number; a: number; play: 'chase' | 'throw' }[];
  /** Grown-ups watching from the door. */
  watchers: (Spot & { id: number })[];
}

export type MomentPlan = WeddingPlan | BabyPlan | SupperPlan | SnowPlan;

// --- Clock -------------------------------------------------------------------------------------

const OFFSET = START_HOUR * TICKS_PER_HOUR;
/** Absolute day (day 0 is spring day 1 of year 1; days change at midnight). */
export const dayOf = (tick: number): number => Math.floor((tick + OFFSET) / TICKS_PER_DAY);
/** The tick at an hour of an absolute day (hours past midnight, fractions allowed). */
export const tickAt = (day: number, hour: number): number =>
  day * TICKS_PER_DAY - OFFSET + Math.round(hour * TICKS_PER_HOUR);
/** 0 spring to 3 winter, and the day of the season (1 to 6). */
export const seasonOf = (day: number): number => Math.floor(day / DAYS) % 4;
export const daySeason = (day: number): number => (day % DAYS) + 1;
const DAYS = 6;

/** A wedding walk's pace (tiles a tick: 0.45 tiles a second at 1x, slower than a walk), its pause at the hall's door. */
export const WALK_PER_TICK = 0.045;
export const PAUSE_TICKS = Math.round(0.6 * TICKS_PER_HOUR);
/** Longest walk staged (tiles one way): a hall farther off is too far for a stroll. */
const MAX_WALK = 70;
/** Days a new baby's bunting stays up. */
export const BUNTING_DAYS = 3;
/** The agents layer's babies (ridden on a shoulder, never staged). */
export const BABY_DAYS = 24;
/** The harvest supper's day (autumn, the eve of the Harvest Supper fair) and hours. */
export const SUPPER_DAY = 5;
/** The first snow morning: winter's second day (snow settles through the first, `seasons.ts`). */
export const SNOW_DAY = 2;

// --- Debug -------------------------------------------------------------------------------------

/** Debug and e2e: a moment started now in this client (`__qoti.moment`), or null. */
let forced: { kind: MomentKind; tick: number } | null = null;

/** Starts a moment now in this client's view (debug and e2e; the sim never hears of it). */
export function forceMoment(kind: MomentKind | null, tick: number): void {
  forced = kind ? { kind, tick } : null;
  cache.key = '';
}

export function forcedMoment(): MomentKind | null {
  return forced?.kind ?? null;
}

// --- Ground ------------------------------------------------------------------------------------

/** Whether a resident may stand on the tile under (x, z): a road (bridges too) or open ground. */
export function walkable(m: GroundReads, x: number, z: number): boolean {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) return false;
  if (m.occupant(tx, tz) !== 0) return false;
  return m.road(tx, tz) > 0 || m.water(tx, tz) === 0;
}

/** Whether a prop may stand on the tile: open, off the roads and fields, clear of trees and decor. */
export function propTile(m: MomentReads, x: number, z: number): boolean {
  if (!openTile(m, x, z, false)) return false;
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  const i = tz * MAP_SIZE + tx;
  if ((m.layers.fieldOwner?.[i] ?? 0) !== 0 || (m.layers.tree?.[i] ?? 0) !== 0) return false;
  return !m.decorNear || m.decorNear((tx + 0.5) * TILE_FP, (tz + 0.5) * TILE_FP, 0.75 * TILE_FP).length === 0;
}

interface Door {
  /** The entrance tile's middle and the way out (unit, along x or z). */
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** The tile in front. */
  fx: number;
  fz: number;
}

function doorOf(b: BuildingView): Door | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const { entrance, front } = entranceTiles(def, b.x, b.z, b.rot as Rot4);
  return {
    x: entrance[0] + 0.5,
    z: entrance[1] + 0.5,
    dx: front[0] - entrance[0],
    dz: front[1] - entrance[1],
    fx: front[0],
    fz: front[1],
  };
}

/**
 * Open tiles near a door for a prop (a cradle, a snowman): along the front beside the door's front
 * tile, then beside the house in the door's row, nearest first (ties by a hash of the house).
 */
export function doorstepTiles(m: MomentReads, b: BuildingView, d: Door, salt: number): [number, number][] {
  const px = Math.abs(d.dz);
  const pz = Math.abs(d.dx);
  const ex = d.x - 0.5;
  const ez = d.z - 0.5;
  // Which side comes first on a tie: a hash of the house, so the two sides share the dressing.
  const first = hash2(b.id, salt, 13) < 0.5 ? 1 : -1;
  const out: { t: [number, number]; k: number }[] = [];
  for (let k = 1; k <= 3; k++)
    for (const sgn of [1, -1]) {
      const tie = sgn === first ? 0 : 0.1;
      out.push({ t: [d.fx + px * k * sgn, d.fz + pz * k * sgn], k: k + tie });
      out.push({ t: [ex + px * k * sgn, ez + pz * k * sgn], k: k + 0.5 + tie });
    }
  return out
    .filter((o) => propTile(m, o.t[0] + 0.5, o.t[1] + 0.5))
    .sort((a, c) => a.k - c.k)
    .map((o) => o.t);
}

/**
 * The way from one tile to another over roads and open ground (never a building or open water, no
 * step of two levels), roads preferred; tile middles in world tiles, ends included, or null.
 */
export function findPath(
  m: MomentReads,
  from: [number, number],
  to: [number, number],
  limit = 4000,
): [number, number][] | null {
  const S = MAP_SIZE;
  const start = from[1] * S + from[0];
  const goal = to[1] * S + to[0];
  const pass = (x: number, z: number): boolean => walkable(m, x + 0.5, z + 0.5);
  if (!pass(from[0], from[1]) || !pass(to[0], to[1])) return null;
  // A bucket queue on small integer costs: a road step costs 2, open ground 3.
  const cost = new Map<number, number>([[start, 0]]);
  const prev = new Map<number, number>();
  const buckets: number[][] = [[start]];
  let seen = 0;
  for (let c = 0; c < buckets.length; c++) {
    const b = buckets[c];
    if (!b) continue;
    for (let i = 0; i < b.length; i++) {
      const t = b[i]!;
      if (cost.get(t) !== c) continue;
      if (t === goal) {
        const out: [number, number][] = [];
        for (let k: number | undefined = t; k !== undefined; k = prev.get(k))
          out.push([(k % S) + 0.5, Math.floor(k / S) + 0.5]);
        return out.reverse();
      }
      if (++seen > limit) return null;
      const x = t % S;
      const z = (t - x) / S;
      const h = m.height(x, z);
      for (let k = 0; k < 4; k++) {
        const nx = k === 0 ? x + 1 : k === 1 ? x - 1 : x;
        const nz = k === 2 ? z + 1 : k === 3 ? z - 1 : z;
        if (nx < 0 || nz < 0 || nx >= S || nz >= S || !pass(nx, nz)) continue;
        const dh = m.height(nx, nz) - h;
        if (dh >= 2 || dh <= -2) continue;
        const n = nz * S + nx;
        const nc = c + (m.road(nx, nz) > 0 ? 2 : 3);
        const old = cost.get(n);
        if (old !== undefined && old <= nc) continue;
        cost.set(n, nc);
        prev.set(n, t);
        (buckets[nc] ??= []).push(n);
      }
    }
  }
  return null;
}

/** Drops the middle points of straight runs. */
function simplify(path: [number, number][]): [number, number][] {
  if (path.length < 3) return path;
  const out: [number, number][] = [path[0]!];
  for (let i = 1; i < path.length - 1; i++) {
    const a = out[out.length - 1]!;
    const b = path[i]!;
    const c = path[i + 1]!;
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push(b);
  }
  out.push(path[path.length - 1]!);
  return out;
}

/** The point at distance `d` along a path with cumulative lengths `cum`, and the way it heads. */
export function along(path: readonly [number, number][], cum: readonly number[], d: number): Spot {
  const n = path.length;
  if (n === 1) return { x: path[0]![0], z: path[0]![1], heading: 0 };
  const total = cum[n - 1]!;
  const dd = Math.max(0, Math.min(total, d));
  let i = 0;
  while (i < n - 2 && cum[i + 1]! < dd) i++;
  const a = path[i]!;
  const b = path[i + 1]!;
  const seg = cum[i + 1]! - cum[i]! || 1;
  const t = (dd - cum[i]!) / seg;
  return {
    x: a[0] + (b[0] - a[0]) * t,
    z: a[1] + (b[1] - a[1]) * t,
    heading: Math.atan2(b[0] - a[0], b[1] - a[1]),
  };
}

// --- Who ---------------------------------------------------------------------------------------

/** A baby the agents layer carries (never staged, never an extra). */
export function isBaby(r: ResidentView, today: number): boolean {
  return r.stage === 'child' && r.bornDay !== undefined && today - r.bornDay < BABY_DAYS;
}

/** Residents sorted by id (Map order follows arrival, which both seats share, but ids are plainer). */
function byId(m: MomentReads): ResidentView[] {
  return [...m.residents.values()].sort((a, b) => a.id - b.id);
}

function homeOf(m: MomentReads, r: ResidentView | undefined): BuildingView | null {
  const b = r && r.homeId ? m.buildings.get(r.homeId) : undefined;
  return b && b.stage === 'built' ? b : null;
}

// --- Plans -------------------------------------------------------------------------------------

function weddingPlan(
  m: MomentReads,
  e: { id: number; tick: number; refs: number[] },
  key: string,
): WeddingPlan | null {
  const a = m.residents.get(e.refs[0] ?? 0);
  const b = m.residents.get(e.refs[1] ?? 0);
  if (!a || !b) return null;
  const home = homeOf(m, a) ?? homeOf(m, b);
  if (!home) return null;
  // The town hall, or the green's middle when there is none.
  let hall: Door | null = null;
  for (const bv of [...m.buildings.values()].sort((p, q) => p.id - q.id)) {
    if (bv.def === 'town-hall' && bv.stage === 'built') {
      hall = doorOf(bv);
      // The hall's door is drawn in the middle of its front, not on the entrance tile's middle.
      const def = content.buildingById.get(bv.def);
      if (hall && def) {
        const [w, d] = footprintSize(def, bv.rot as Rot4);
        if (hall.dz !== 0) hall.x = bv.x + w / 2;
        else hall.z = bv.z + d / 2;
      }
      break;
    }
  }
  if (!hall) {
    const site = m.patterns.get('village-green')?.sites[0];
    if (site) hall = { x: site.x + 0.5, z: site.z + 0.5, dx: 0, dz: 1, fx: site.x, fz: site.z + 1 };
  }
  const start = doorOf(home);
  if (!hall || !start) return null;
  const raw = findPath(m, [start.fx, start.fz], [hall.fx, hall.fz]);
  if (!raw || raw.length < 2) return null;
  const path = simplify(raw);
  const cum = [0];
  for (let i = 1; i < path.length; i++)
    cum.push(cum[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]));
  const len = cum[cum.length - 1]!;
  if (len > MAX_WALK) return null;
  const outTicks = Math.max(1, Math.ceil(len / WALK_PER_TICK));
  // Friends behind: the families first (not the babies), then the nearest neighbors, up to four.
  const today = dayOf(e.tick);
  const couple = new Set([a.id, b.id]);
  const all = byId(m).filter((r) => !couple.has(r.id) && !isBaby(r, today) && r.stage !== 'child');
  const fam = all.filter((r) => r.householdId === a.householdId || r.householdId === b.householdId);
  const near = all
    .filter((r) => !fam.includes(r))
    .map((r) => {
      const h = homeOf(m, r);
      return { r, d: h ? Math.hypot(h.x - home.x, h.z - home.z) + hash2(r.id, e.id, 3) : Infinity };
    })
    .filter((o) => o.d < 24)
    .sort((p, q) => p.d - q.d || p.r.id - q.r.id)
    .map((o) => o.r);
  const guests = [...fam, ...near].slice(0, 4).map((r) => r.id);
  // At the hall's door: the couple just under the arch (it stands 0.62 out from the door's
  // middle, `layers/moments.ts`), facing in; the friends in a little arc behind, facing them.
  const cx = hall.x + hall.dx * 0.95;
  const cz = hall.z + hall.dz * 0.95;
  const px = hall.dz;
  const pz = hall.dx;
  const gather: Spot[] = [0, 1].map((i) => {
    const sx = i === 0 ? 1 : -1;
    return { x: cx + px * 0.11 * sx, z: cz + pz * 0.11 * sx, heading: Math.atan2(-hall!.dx, -hall!.dz) };
  });
  const n = Math.max(1, guests.length);
  guests.forEach((_, i) => {
    const ang = (i - (n - 1) / 2) * 0.55;
    const ox = hall!.dx * Math.cos(ang) + px * Math.sin(ang);
    const oz = hall!.dz * Math.cos(ang) + pz * Math.sin(ang);
    let x = cx + ox * 0.75;
    let z = cz + oz * 0.75;
    if (!walkable(m, x, z)) {
      const s = along(path, cum, len - 0.7 - 0.35 * i);
      x = s.x;
      z = s.z;
    }
    gather.push({ x, z, heading: Math.atan2(cx - x, cz - z) });
  });
  for (let i = 0; i < 2; i++)
    if (!walkable(m, gather[i]!.x, gather[i]!.z)) {
      const s = along(path, cum, len - 0.15 * i);
      gather[i] = { x: s.x, z: s.z, heading: gather[i]!.heading };
    }
  return {
    kind: 'wedding',
    key,
    from: e.tick,
    to: e.tick + outTicks * 2 + PAUSE_TICKS,
    dressedTo: e.tick + TICKS_PER_DAY,
    couple: [a.id, b.id],
    guests,
    path,
    cum,
    outTicks,
    pauseTicks: PAUSE_TICKS,
    door: { x: hall.x, z: hall.z, dx: hall.dx, dz: hall.dz },
    gather,
  };
}

/**
 * The way a string of bunting goes round a house: from the back of one side along it, across the
 * front and back down the other side, a hair outside the walls (world tiles).
 */
function buntingRun(b: BuildingView, d: Door): [number, number][] {
  const def = content.buildingById.get(b.def)!;
  const [w, dd] = footprintSize(def, b.rot as Rot4);
  const out = 0.05;
  const cx = b.x + w / 2;
  const cz = b.z + dd / 2;
  const hf = (d.dz !== 0 ? dd : w) / 2 + out;
  const hp = (d.dz !== 0 ? w : dd) / 2 + out;
  const px = Math.abs(d.dz);
  const pz = Math.abs(d.dx);
  const at = (f: number, s: number): [number, number] => [cx + d.dx * f + px * s, cz + d.dz * f + pz * s];
  return [at(-hf + 0.2, hp), at(hf, hp), at(hf, -hp), at(-hf + 0.2, -hp)];
}

function babyPlan(
  m: MomentReads,
  home: BuildingView,
  bornDay: number,
  fine: boolean,
  key: string,
): BabyPlan | null {
  const d = doorOf(home);
  if (!d) return null;
  // The cradle: on an open tile by the door (never the road), near the wall; else none.
  let cradle: Spot | null = null;
  const tile = doorstepTiles(m, home, d, bornDay)[0];
  if (tile) {
    const inRow = (tile[0] + 0.5 - d.x) * d.dx + (tile[1] + 0.5 - d.z) * d.dz < 0.5;
    const back = inRow ? -0.25 : 0.28;
    cradle = {
      x: tile[0] + 0.5 - d.dx * back,
      z: tile[1] + 0.5 - d.dz * back,
      heading: Math.atan2(d.dx, d.dz),
    };
  }
  const from = tickAt(bornDay, 6);
  const parentsHome = home.id;
  const today = bornDay;
  // Callers: the two nearest grown-ups from other homes, one in the morning, one in the afternoon,
  // each day the bunting is up; a parent comes to the door to talk.
  const others = byId(m)
    .filter((r) => r.stage !== 'child' && r.homeId !== parentsHome && homeOf(m, r))
    .map((r) => {
      const h = homeOf(m, r)!;
      return { r, d: Math.hypot(h.x - home.x, h.z - home.z) + hash2(r.id, home.id, 5) * 2 };
    })
    .sort((p, q) => p.d - q.d || p.r.id - q.r.id)
    .slice(0, 4)
    .map((o) => o.r.id);
  const parents = byId(m)
    .filter((r) => r.homeId === parentsHome && r.stage !== 'child' && !isBaby(r, today))
    .map((r) => r.id);
  const calls: BabyPlan['calls'] = [];
  const door: Spot = { x: d.fx + 0.5 - d.dx * 0.3, z: d.fz + 0.5 - d.dz * 0.3, heading: 0 };
  const facing = (s: Spot, tx: number, tz: number): Spot => ({
    ...s,
    heading: Math.atan2(tx - s.x, tz - s.z),
  });
  for (let day = 0; day < BUNTING_DAYS; day++) {
    for (let slot = 0; slot < 2; slot++) {
      const who = others[(day * 2 + slot) % Math.max(1, others.length)];
      if (who === undefined) continue;
      const hour = slot === 0 ? 10 + hash2(home.id, day, 21) : 15 + hash2(home.id, day, 22);
      const t0 = tickAt(bornDay + day, hour);
      const t1 = t0 + TICKS_PER_HOUR;
      // The caller a step out from the door, half turned; a parent on the step facing them.
      const px = door.x + d.dx * 0.55 + d.dz * 0.18;
      const pz = door.z + d.dz * 0.55 + d.dx * 0.18;
      calls.push({ id: who, from: t0, to: t1, at: facing({ x: px, z: pz, heading: 0 }, door.x, door.z) });
      const parent = parents[(day + slot) % Math.max(1, parents.length)];
      if (parent !== undefined) calls.push({ id: parent, from: t0, to: t1, at: facing(door, px, pz) });
    }
  }
  return {
    kind: 'baby',
    key,
    from,
    to: tickAt(bornDay + BUNTING_DAYS, 0),
    home: home.id,
    run: buntingRun(home, d),
    door: { x: d.x, z: d.z, dx: d.dx, dz: d.dz },
    cradle: fine ? cradle : null,
    pram: hash2(home.id, bornDay, 12) < 0.4,
    calls,
    cradleFrom: tickAt(bornDay, 9),
    cradleTo: tickAt(bornDay + BUNTING_DAYS - 1, 17),
  };
}

/** A w x d block of prop tiles inside a rect, the one nearest `prefer`; its middle, or null. */
function blockNear(
  m: MomentReads,
  rect: [number, number, number, number],
  w: number,
  d: number,
  prefer: { x: number; z: number },
): { x: number; z: number } | null {
  const [x0, z0, x1, z1] = rect;
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  for (let z = Math.max(0, z0); z + d - 1 <= Math.min(MAP_SIZE - 1, z1); z++)
    for (let x = Math.max(0, x0); x + w - 1 <= Math.min(MAP_SIZE - 1, x1); x++) {
      const cx = x + w / 2;
      const cz = z + d / 2;
      const dist = Math.hypot(cx - prefer.x, cz - prefer.z);
      if (dist >= bestD) continue;
      let ok = true;
      const h = m.height(x, z);
      for (let dz = 0; dz < d && ok; dz++)
        for (let dx = 0; dx < w && ok; dx++)
          ok = propTile(m, x + dx + 0.5, z + dz + 0.5) && m.height(x + dx, z + dz) === h;
      if (!ok) continue;
      bestD = dist;
      best = { x: cx, z: cz };
    }
  return best;
}

/** Seats along a table's two benches (table along x), spaced `SEAT_STEP`. */
export const SEAT_STEP = 0.32;
/** The bench's offset from the table's middle (`SUPPER_TABLE.bench` in the kit). */
export const BENCH_OFF = 0.25;
export const TABLE_LEN = 2.6;
export const SHORT_TABLE = 1.8;

function supperPlan(m: MomentReads, day: number, key: string): SupperPlan | null {
  const owner = m.layers.fieldOwner;
  if (!owner) return null;
  // The farms: every building that tends a field, by its tile count.
  const count = new Map<number, number>();
  for (let i = 0; i < owner.length; i++) {
    const o = owner[i] ?? 0;
    if (o) count.set(o, (count.get(o) ?? 0) + 1);
  }
  const farms = [...count.keys()]
    .map((id) => m.buildings.get(id))
    .filter((b): b is BuildingView => !!b && b.stage === 'built')
    .sort((a, b) => a.id - b.id);
  if (!farms.length) return null;
  const doors = farms.map(doorOf).filter((d): d is Door => d !== null);
  if (!doors.length) return null;
  const mx = doors.reduce((s, d) => s + d.fx, 0) / doors.length + 0.5;
  const mz = doors.reduce((s, d) => s + d.fz, 0) / doors.length + 0.5;
  // The folk: farm hands and their households (no babies), at most two tables' worth.
  const farmIds = new Set(farms.map((b) => b.id));
  const hands = byId(m).filter((r) => farmIds.has(r.jobId));
  const families = new Set(hands.map((r) => r.householdId));
  const folk = byId(m).filter((r) => families.has(r.householdId) && !isBaby(r, day));
  const perTable = 2 * Math.floor(TABLE_LEN / SEAT_STEP);
  // The biggest spread that fits: two long tables, one, or one short one; by the farms, else the green.
  const shapes = [
    ...(folk.length > perTable ? [{ n: 2, len: TABLE_LEN }] : []),
    { n: 1, len: TABLE_LEN },
    { n: 1, len: SHORT_TABLE },
  ];
  const site = m.patterns.get('village-green')?.sites[0];
  const near: { rect: [number, number, number, number]; at: { x: number; z: number } }[] = [
    {
      rect: [Math.floor(mx) - 12, Math.floor(mz) - 12, Math.floor(mx) + 12, Math.floor(mz) + 12],
      at: { x: mx, z: mz },
    },
    ...(site
      ? [
          {
            rect: [site.x - 6, site.z - 6, site.x + 6, site.z + 6] as [number, number, number, number],
            at: site,
          },
        ]
      : []),
  ];
  let spot: { x: number; z: number } | null = null;
  let shape = shapes[0]!;
  for (const where of near) {
    for (const sh of shapes) {
      spot = blockNear(m, where.rect, Math.ceil(sh.len) + 1, sh.n === 2 ? 3 : 2, where.at);
      if (spot) {
        shape = sh;
        break;
      }
    }
    if (spot) break;
  }
  if (!spot) return null;
  const len = shape.len;
  const tables =
    shape.n === 2
      ? [
          { x: spot.x, z: spot.z - 0.62, len },
          { x: spot.x, z: spot.z + 0.62, len },
        ]
      : [{ x: spot.x, z: spot.z, len }];
  const places: Spot[] = [];
  const per = Math.floor(len / SEAT_STEP);
  for (const t of tables)
    for (let i = 0; i < per; i++) {
      const x = t.x - ((per - 1) * SEAT_STEP) / 2 + i * SEAT_STEP;
      places.push({ x, z: t.z - BENCH_OFF, heading: 0 });
      places.push({ x, z: t.z + BENCH_OFF, heading: Math.PI });
    }
  // Families sit together: in order of household, then id; the places fill table by table.
  const order = [...folk].sort((a, b) => a.householdId - b.householdId || a.id - b.id);
  const seats = order.slice(0, places.length).map((p, i) => ({ id: p.id, ...places[i]! }));
  return {
    kind: 'supper',
    key,
    from: tickAt(day, 16.5),
    to: tickAt(day, 24),
    seatFrom: tickAt(day, 18),
    seatTo: tickAt(day, 23),
    tables,
    seats,
  };
}

function snowPlan(m: MomentReads, day: number, key: string): SnowPlan {
  const kids = byId(m).filter((r) => r.stage === 'child' && !isBaby(r, day));
  const homes = new Map<number, BuildingView>();
  for (const k of kids) {
    const h = homeOf(m, k);
    if (h) homes.set(h.id, h);
  }
  // A snowman by up to three of the homes with children, picked by a hash of the home and the year.
  const ranked = [...homes.values()].sort(
    (a, b) => hash2(a.id, day, 31) - hash2(b.id, day, 31) || a.id - b.id,
  );
  const snowmen: SnowPlan['snowmen'] = [];
  const at = new Map<number, { x: number; z: number }>();
  const watchers: SnowPlan['watchers'] = [];
  for (const h of ranked) {
    if (snowmen.length >= 3) break;
    const d = doorOf(h);
    if (!d) continue;
    const c = doorstepTiles(m, h, d, day)[0];
    if (!c) continue;
    const s = { x: c[0] + 0.5, z: c[1] + 0.5, seed: h.id, face: Math.atan2(d.dx, d.dz) };
    snowmen.push(s);
    at.set(h.id, s);
    // A grown-up at the door watching.
    const adult = byId(m).find((r) => r.homeId === h.id && (r.stage === 'adult' || r.stage === 'elder'));
    if (adult) {
      const wx = d.fx + 0.5 - d.dx * 0.3;
      const wz = d.fz + 0.5 - d.dz * 0.3;
      watchers.push({ id: adult.id, x: wx, z: wz, heading: Math.atan2(s.x - wx, s.z - wz) });
    }
  }
  const out: SnowPlan['kids'] = [];
  if (snowmen.length) {
    for (const k of kids) {
      if (out.length >= 12) break;
      const h = homeOf(m, k);
      // Their own snowman, else the nearest.
      let s = h ? at.get(h.id) : undefined;
      if (!s) {
        if (!h) continue;
        let best = Infinity;
        for (const sm of snowmen) {
          const dist = Math.hypot(sm.x - h.x, sm.z - h.z);
          if (dist < best && dist < 20) [best, s] = [dist, sm];
        }
      }
      if (!s) continue;
      out.push({
        id: k.id,
        x: s.x,
        z: s.z,
        r: 0.3 + hash2(k.id, day, 41) * 0.12,
        a: hash2(k.id, day, 42) * Math.PI * 2,
        play: hash2(k.id, day, 43) < 0.6 ? 'chase' : 'throw',
      });
    }
  }
  return {
    kind: 'snow',
    key,
    from: tickAt(day, 7.5),
    to: tickAt(day, 11.5),
    standTo: tickAt(day - daySeason(day) + DAYS, 0),
    snowmen,
    kids: out,
    watchers,
  };
}

// --- The schedule ------------------------------------------------------------------------------

const cache: { key: string; plans: MomentPlan[] } = { key: '', plans: [] };

const FINE = new Set(['clear', 'cloudy', 'heat']);

/**
 * Every moment on at `tick` (props included: an arch the day after its wedding, a snowman all
 * winter), planned from the Mirror. Cached by what it depends on, so a frame's call is cheap.
 */
export function momentsAt(m: MomentReads, tick: number, revision = 0): MomentPlan[] {
  const day = dayOf(tick);
  const season = seasonOf(day);
  const ds = daySeason(day);
  const f = forced;
  // What the plans depend on: today, the weddings and births in reach, the snow window, the supper.
  const weddings = m.chronicle.value.filter(
    (e) => e.kind === 'wedding' && tick >= e.tick && tick < e.tick + TICKS_PER_DAY,
  );
  const babies: { home: number; bornDay: number }[] = [];
  for (const r of m.residents.values())
    if (
      r.stage === 'child' &&
      r.bornDay !== undefined &&
      day - r.bornDay >= 0 &&
      day - r.bornDay < BUNTING_DAYS
    )
      babies.push({ home: r.homeId, bornDay: r.bornDay });
  babies.sort((a, b) => a.home - b.home || a.bornDay - b.bornDay);
  const fine = FINE.has(m.weather.value?.today ?? 'clear');
  const supper = (season === 2 && ds === SUPPER_DAY) || f?.kind === 'supper';
  const snow = (season === 3 && ds >= SNOW_DAY) || f?.kind === 'snow';
  const key = [
    day,
    revision,
    weddings.map((e) => e.id).join(','),
    babies.map((b) => `${b.home}:${b.bornDay}`).join(','),
    fine,
    supper,
    snow,
    f ? `${f.kind}@${f.tick}` : '',
  ].join('|');
  if (key === cache.key) return cache.plans;
  const plans: MomentPlan[] = [];
  for (const e of weddings) {
    const p = weddingPlan(m, e, `wedding:${e.id}`);
    if (p) plans.push(p);
  }
  const seenHomes = new Set<number>();
  for (const b of babies) {
    if (seenHomes.has(b.home)) continue;
    const home = m.buildings.get(b.home);
    if (!home || home.stage !== 'built') continue;
    seenHomes.add(b.home);
    const p = babyPlan(m, home, b.bornDay, fine, `baby:${b.home}:${b.bornDay}`);
    if (p) plans.push(p);
  }
  if (supper) {
    const p = supperPlan(m, day, `supper:${day}`);
    if (p) plans.push(p);
  }
  if (snow) {
    // The snowmen stand from the first snow morning; the children are out on that morning only.
    const first = f?.kind === 'snow' ? day : day - ds + SNOW_DAY;
    plans.push(snowPlan(m, first, `snow:${first}`));
  }
  if (f) applyForced(m, f, plans);
  cache.key = key;
  cache.plans = plans;
  return plans;
}

/** Trees within four tiles in front of a door and two either side (for picking a shot). */
function treesInFront(m: MomentReads, d: { x: number; z: number; dx: number; dz: number }): number {
  const tree = m.layers.tree;
  if (!tree) return 0;
  let n = 0;
  for (let f = 1; f <= 4; f++)
    for (let k = -2; k <= 2; k++) {
      const x = Math.floor(d.x + d.dx * f + Math.abs(d.dz) * k);
      const z = Math.floor(d.z + d.dz * f + Math.abs(d.dx) * k);
      if (x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE && (tree[z * MAP_SIZE + x] ?? 0) !== 0) n++;
    }
  return n;
}

/** Debug: the forced moment starts at its tick, whatever the clock and the calendar say. */
function applyForced(m: MomentReads, f: { kind: MomentKind; tick: number }, plans: MomentPlan[]): void {
  const day = dayOf(f.tick);
  if (f.kind === 'wedding') {
    // A couple with a home about a stroll from the hall (fourteen tiles), married this minute.
    const hall = [...m.buildings.values()].find((b) => b.def === 'town-hall');
    const couples = byId(m)
      .filter((p) => p.partner && p.partner > p.id && homeOf(m, p) && m.residents.has(p.partner))
      .map((p) => {
        const h = homeOf(m, p)!;
        return { p, d: hall ? Math.abs(Math.hypot(h.x - hall.x, h.z - hall.z) - 14) : 0 };
      })
      .sort((a, b) => a.d - b.d || a.p.id - b.p.id);
    for (const { p: r } of couples.slice(0, 12)) {
      const p = weddingPlan(m, { id: -1, tick: f.tick, refs: [r.id, r.partner!] }, 'wedding:forced');
      if (p) return void plans.push(p);
    }
  } else if (f.kind === 'baby') {
    // A home with a child in it, room for a cradle by the door and the fewest trees in front of it
    // (so the shot sees the bunting), ties by id; else any of them.
    const homes = [
      ...new Set(
        byId(m)
          .filter((p) => p.stage === 'child')
          .map((p) => homeOf(m, p)),
      ),
    ]
      .filter((h): h is BuildingView => !!h && !plans.some((q) => q.kind === 'baby' && q.home === h.id))
      .sort((a, b) => a.id - b.id);
    let p: BabyPlan | null = null;
    let best = Infinity;
    for (const h of homes) {
      const q = babyPlan(m, h, day, true, 'baby:forced');
      if (!q) continue;
      const score = (q.cradle ? 0 : 100) + treesInFront(m, q.door);
      if (score < best) [best, p] = [score, q];
    }
    if (!p) return;
    p.from = f.tick;
    p.cradleFrom = f.tick;
    for (const c of p.calls) {
      const len = c.to - c.from;
      if (c.from >= tickAt(day + 1, 0)) continue;
      c.from = f.tick;
      c.to = f.tick + len;
    }
    plans.push(p);
  } else if (f.kind === 'supper') {
    const p = plans.find((q): q is SupperPlan => q.kind === 'supper');
    if (p) {
      p.from = p.seatFrom = f.tick;
      p.seatTo = f.tick + 5 * TICKS_PER_HOUR;
      p.to = p.seatTo + TICKS_PER_HOUR;
    }
  } else if (f.kind === 'snow') {
    const p = plans.find((q): q is SnowPlan => q.kind === 'snow');
    if (p) {
      p.from = f.tick;
      p.to = f.tick + 4 * TICKS_PER_HOUR;
      p.standTo = Math.max(p.standTo, p.to);
    }
  }
}

/** Where a moment is, for the camera: the hall's door, the house, the tables, the first snowman. */
export function momentSpot(p: MomentPlan): [number, number, number] | null {
  // The third number is the way the moment faces (a camera there sees its front).
  if (p.kind === 'wedding' || p.kind === 'baby')
    return [p.door.x + p.door.dx * 0.8, p.door.z + p.door.dz * 0.8, Math.atan2(p.door.dx, p.door.dz)];
  if (p.kind === 'supper') return p.tables[0] ? [p.tables[0].x, p.tables[0].z, 0.5] : null;
  return p.snowmen[0] ? [p.snowmen[0].x, p.snowmen[0].z, p.snowmen[0].face] : null;
}

/** Everyone with a part in a moment. */
export function momentPeople(p: MomentPlan): number[] {
  if (p.kind === 'wedding') return [...p.couple, ...p.guests];
  if (p.kind === 'baby') return p.calls.map((c) => c.id);
  if (p.kind === 'supper') return p.seats.map((s) => s.id);
  return [...p.kids.map((k) => k.id), ...p.watchers.map((w) => w.id)];
}

/** Forgets the cached plans (tests). */
export function resetMoments(): void {
  cache.key = '';
  cache.plans = [];
  forced = null;
}

// --- Sound (P7D) -------------------------------------------------------------------------------

/** The moments' recorded pieces (tracks.ts `moment` kind) and their sounds (`spot` kind). */
export const MOMENT_MUSIC = {
  wedding: 'moment-wedding',
  supper: 'moment-supper',
  baby: 'moment-lullaby',
} as const;
/** A moment's piece carries this far (tiles); the lullaby, indoors, less. */
export const MOMENT_MUSIC_RANGE = 22;
export const LULLABY_RANGE = 12;
/** The lullaby's evening: the baby's first day, 19:00 to 21:00. */
export const LULLABY_FROM = 19;
export const LULLABY_TO = 21;
/** How long the cheer and the knock may still start after their moment (hours). */
const CHEER_HOURS = 0.2;
const KNOCK_HOURS = 0.15;

/**
 * What the moments sound like at `tick` (render/soundSpots.ts): each moment's piece as live music from
 * where it happens (the wedding air at the hall's arch while the couple walk, the supper's table song
 * while folk are seated, a lullaby muffled indoors on a new baby's first evening), and the sounds of
 * the doings (a cheer and a hand bell as the couple walk out, the supper's cutlery, laughter and a
 * toast, a knock and a murmur as neighbors call, snowballs and laughter on the first snow morning).
 * The first snow's piece is the soundtrack's (the director's dated piece), so it has no spot here.
 */
export function momentSpots(plans: readonly MomentPlan[], tick: number): SoundSpotOut[] {
  const out: SoundSpotOut[] = [];
  for (const p of plans) {
    if (p.kind === 'wedding') {
      if (tick < p.from || tick >= p.to) continue;
      const arch = { x: p.door.x + p.door.dx * 0.8, z: p.door.z + p.door.dz * 0.8 };
      out.push({
        key: `moments:${p.key}:air`,
        sound: MOMENT_MUSIC.wedding,
        ...arch,
        play: 'once',
        every: [60, 60],
        range: MOMENT_MUSIC_RANGE,
        music: true,
        priority: 4,
      });
      const back = p.from + p.outTicks + p.pauseTicks;
      if (tick < back) continue;
      const total = p.cum[p.cum.length - 1] ?? 0;
      const gone = p.outTicks > 0 ? ((tick - back) / p.outTicks) * total : total;
      const at = along(p.path, p.cum, total - gone);
      if (tick < back + CHEER_HOURS * TICKS_PER_HOUR)
        out.push({
          key: `moments:${p.key}:cheer`,
          sound: 'wedding-cheer',
          ...arch,
          play: 'once',
          every: [600, 600],
          priority: 2,
        });
      out.push({
        key: `moments:${p.key}:handbell`,
        sound: 'wedding-handbell',
        x: at.x,
        z: at.z,
        play: 'every',
        every: [6, 12],
        gain: 0.7,
        priority: 1,
      });
    } else if (p.kind === 'supper') {
      if (tick < p.seatFrom || tick >= p.seatTo || !p.tables.length) continue;
      const mid = p.tables[Math.floor(p.tables.length / 2)]!;
      out.push({
        key: `moments:${p.key}:song`,
        sound: MOMENT_MUSIC.supper,
        x: mid.x,
        z: mid.z,
        play: 'once',
        every: [60, 60],
        range: MOMENT_MUSIC_RANGE,
        music: true,
        priority: 4,
      });
      out.push({
        key: `moments:${p.key}:table`,
        sound: 'supper-table',
        x: mid.x,
        z: mid.z,
        play: 'loop',
        gain: 0.8,
        priority: 1,
      });
      const t0 = p.tables[0]!;
      const t1 = p.tables[p.tables.length - 1]!;
      out.push({
        key: `moments:${p.key}:laugh`,
        sound: 'supper-laugh',
        x: t0.x,
        z: t0.z,
        play: 'every',
        every: [15, 40],
      });
      out.push({
        key: `moments:${p.key}:toast`,
        sound: 'supper-toast',
        x: t1.x,
        z: t1.z,
        play: 'every',
        every: [60, 120],
        gain: 0.8,
      });
    } else if (p.kind === 'baby') {
      if (tick < p.from || tick >= p.to) continue;
      const day = dayOf(p.from);
      if (tick >= tickAt(day, LULLABY_FROM) && tick < tickAt(day, LULLABY_TO))
        out.push({
          key: `moments:${p.key}:lullaby`,
          sound: MOMENT_MUSIC.baby,
          // Inside, a step behind the door.
          x: p.door.x - p.door.dx * 0.6,
          z: p.door.z - p.door.dz * 0.6,
          play: 'once',
          every: [60, 60],
          range: LULLABY_RANGE,
          music: true,
          indoor: true,
          priority: 4,
        });
      for (const c of p.calls) {
        if (tick < c.from || tick >= c.from + KNOCK_HOURS * TICKS_PER_HOUR) continue;
        out.push({
          key: `moments:${p.key}:knock:${c.id}`,
          sound: 'baby-knock',
          x: p.door.x,
          z: p.door.z,
          play: 'once',
          every: [600, 600],
          priority: 2,
        });
        out.push({
          key: `moments:${p.key}:murmur:${c.id}`,
          sound: 'baby-murmur',
          x: c.at.x,
          z: c.at.z,
          play: 'once',
          every: [600, 600],
          gain: 0.7,
        });
      }
    } else {
      if (tick < p.from || tick >= p.to) continue;
      // At most three snowmen with children round them make the noise; the rest are quiet.
      let n = 0;
      for (const sm of p.snowmen) {
        if (n >= 3) break;
        const kids = p.kids.filter((k) => Math.abs(k.x - sm.x) < 3 && Math.abs(k.z - sm.z) < 3);
        if (!kids.length) continue;
        n++;
        if (kids.some((k) => k.play === 'throw'))
          out.push({
            key: `moments:${p.key}:thud:${sm.seed}`,
            sound: 'snow-thud',
            x: sm.x,
            z: sm.z,
            play: 'every',
            every: [3, 8],
            gain: 0.8,
          });
        out.push({
          key: `moments:${p.key}:laugh:${sm.seed}`,
          sound: 'snow-laugh',
          x: sm.x,
          z: sm.z,
          play: 'every',
          every: [8, 20],
          gain: 0.8,
        });
      }
    }
  }
  return out;
}
