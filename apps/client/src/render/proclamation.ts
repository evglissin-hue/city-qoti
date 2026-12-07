// P7B: the proclamation (docs/build/cycle-p7b-big-moments.md). When a Charter is claimed the village
// turns out: folk walk to the town hall and stand before its door while a crier reads the County's
// paper on the step, and bunting goes up along the streets that meet the hall. Planned from the
// `rank-up` Chronicle entry (its tick and id), the Mirror's tiles and seeded hashes, so both seats
// plan the same crowd; nothing here writes sim state. The pose provider (priority 5: under the
// festival, over the moments and the doings) stages the folk; `layers/proclamation.ts` draws the
// bunting. Where a resident walks from is local (their door, or where they stood when the gathering
// first saw them), so the walk itself may differ a little between seats; who stands where does not.
import { MOTION } from '@qoti/art';
import { content } from '@qoti/content';
import {
  AgentAnim,
  entranceTiles,
  footprintSize,
  MAP_SIZE,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type BuildingView,
  type Rot4,
} from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { hash2 } from './coords';
import { lineClear } from './festivalGround';
import { dayOf, findPath, isBaby, tickAt, walkable, type MomentReads, type Spot } from './moments';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';

const TAU = Math.PI * 2;
/** The agents layer's stride (tiles a walk cycle). */
const STRIDE = 0.36;

/** How long the village is out, there and back. */
export const GATHER_TICKS = 2.5 * TICKS_PER_HOUR;
/** The gathering never runs past the evening round's close. */
export const GATHER_UNTIL_HOUR = 21;
/** A claim in the night is read out at this hour the next morning. */
export const READ_HOUR = 8;
/** Folk walk a little brisker than a wedding guest (tiles a tick), and faster from far off. */
export const HURRY = 0.07;
/** Everyone is in within this many ticks of setting off (16 s at 1x): the far ones hurry. */
export const ARRIVE_TICKS = 160;
/** Homes this far from the hall (tiles, straight) send someone, the nearer more likely. */
export const REACH = 24;
/** The most folk in the crowd, the crier included. */
export const MAX_FOLK = 28;
/** Ticks over which the folk set off, one after another. */
const STAGGER = 60;
/** The bunting: road tiles from the hall each way, and the most spans. */
export const BUNTING_DEPTH = 16;
export const MAX_SPANS = 28;

/** A folk's part in the crowd. */
export interface Folk {
  id: number;
  /** Where they stand, facing the crier. */
  spot: Spot;
  /** Ticks after the start before they set off. */
  delay: number;
  /** Their home's door front (tile middle), where they come out when indoors. */
  door: [number, number] | null;
}

export interface ProclamationPlan {
  key: string;
  /** The Chronicle entry's id and tick (the claim). */
  entry: number;
  claim: number;
  /** The gathering's first and last tick. */
  from: number;
  to: number;
  /** The bunting is up from the claim until this tick (the end of the next day). */
  buntingTo: number;
  /** The hall's door (the middle of its front) and the way out. */
  door: { x: number; z: number; dx: number; dz: number };
  /** The crier on the step with the paper, and where. */
  crier: number | null;
  crierSpot: Spot;
  folk: Folk[];
  /** The bunting: one span a pair of posts, in world tiles. */
  spans: [[number, number], [number, number]][];
}

// --- Debug ---------------------------------------------------------------------------------------

let forced: number | null = null;

/**
 * Debug and shots: a claim at `tick` in this client's view, gathering at once whatever the hour
 * (null stops it). The sim never hears.
 */
export function forceProclamation(tick: number | null): void {
  forced = tick;
  cache.key = STALE;
}

// --- Time ----------------------------------------------------------------------------------------

const hourOf = (tick: number): number =>
  ((((tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) + TICKS_PER_DAY) % TICKS_PER_DAY) / TICKS_PER_HOUR;

/**
 * When the village gathers for a claim at `claim`: at once, for two hours and never past 21:00; a
 * claim between 21:00 and 06:00 is read out at 08:00 the next morning. `bunting` is the end of the
 * next day.
 */
export function gatherWindow(claim: number): { from: number; to: number; bunting: number } {
  const day = dayOf(claim);
  const h = hourOf(claim);
  let from = claim;
  if (h >= GATHER_UNTIL_HOUR) from = tickAt(day + 1, READ_HOUR);
  else if (h < 6) from = tickAt(day, READ_HOUR);
  const to = Math.min(from + GATHER_TICKS, tickAt(dayOf(from), GATHER_UNTIL_HOUR));
  return { from, to, bunting: tickAt(day + 2, 0) };
}

// --- The hall ------------------------------------------------------------------------------------

interface Door {
  x: number;
  z: number;
  dx: number;
  dz: number;
  fx: number;
  fz: number;
}

function doorOf(b: BuildingView, middle: boolean): Door | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const { entrance, front } = entranceTiles(def, b.x, b.z, b.rot as Rot4);
  const d: Door = {
    x: entrance[0] + 0.5,
    z: entrance[1] + 0.5,
    dx: front[0] - entrance[0],
    dz: front[1] - entrance[1],
    fx: front[0],
    fz: front[1],
  };
  if (middle) {
    // The hall's door is drawn in the middle of its front, not on the entrance tile's middle.
    const [w, dd] = footprintSize(def, b.rot as Rot4);
    if (d.dz !== 0) d.x = b.x + w / 2;
    else d.z = b.z + dd / 2;
  }
  return d;
}

/** The village's town hall: the built one with the lowest id. */
export function townHall(m: MomentReads): BuildingView | null {
  let best: BuildingView | null = null;
  for (const b of m.buildings.values())
    if (b.def === 'town-hall' && b.stage === 'built' && (!best || b.id < best.id)) best = b;
  return best;
}

// --- The crowd -----------------------------------------------------------------------------------

/**
 * Spots in rows of an arc before the crier, nearest first, each facing them: on walkable ground,
 * clear of the step itself. At most `n`.
 */
export function crowdSpots(m: MomentReads, c: Spot, dx: number, dz: number, n: number): Spot[] {
  const out: Spot[] = [];
  const px = dz;
  const pz = -dx;
  for (let row = 0; row < 12 && out.length < n; row++) {
    const r = 1.1 + row * 0.4;
    // Up to about 85 degrees each side (along the hall's front), a spot every 0.4 tiles of arc,
    // staggered row by row.
    const half = 1.48;
    const step = 0.4 / r;
    const k = Math.floor(half / step);
    const shift = row % 2 === 0 ? 0 : 0.5;
    const angles: number[] = [];
    for (let i = -k; i <= k; i++) angles.push((i + shift) * step);
    angles.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
    for (const a of angles) {
      if (out.length >= n) break;
      const ox = dx * Math.cos(a) + px * Math.sin(a);
      const oz = dz * Math.cos(a) + pz * Math.sin(a);
      const x = c.x + ox * r;
      const z = c.z + oz * r;
      // On open ground in sight of the crier (never behind a house across the way).
      if (!walkable(m, x, z) || !lineClear(m, c.x, c.z, x, z)) continue;
      out.push({ x, z, heading: Math.atan2(c.x - x, c.z - z) });
    }
  }
  return out;
}

// --- The bunting ---------------------------------------------------------------------------------

/**
 * The bunting's spans along the roads that meet the hall: a breadth-first walk of the road tiles
 * from the one before its door (or the nearest within three tiles), up to `BUNTING_DEPTH` steps each
 * way, strung across the street every two tiles in a zigzag. At most `MAX_SPANS`, nearest first.
 */
export function buntingSpans(m: MomentReads, door: Door): [[number, number], [number, number]][] {
  const S = MAP_SIZE;
  const isRoad = (x: number, z: number): boolean =>
    x >= 0 && z >= 0 && x < S && z < S && m.road(x, z) > 0 && m.occupant(x, z) === 0 && m.water(x, z) === 0;
  let start: number | null = null;
  for (let r = 0; r <= 3 && start === null; r++)
    for (let oz = -r; oz <= r && start === null; oz++)
      for (let ox = -r; ox <= r && start === null; ox++) {
        if (Math.max(Math.abs(ox), Math.abs(oz)) !== r) continue;
        if (isRoad(door.fx + ox, door.fz + oz)) start = (door.fz + oz) * S + door.fx + ox;
      }
  if (start === null) return [];
  const depth = new Map<number, number>([[start, 0]]);
  const parent = new Map<number, number>();
  const order: number[] = [start];
  for (let i = 0; i < order.length; i++) {
    const t = order[i]!;
    const d = depth.get(t)!;
    if (d >= BUNTING_DEPTH) continue;
    const x = t % S;
    const z = (t - x) / S;
    for (const [nx, nz] of [
      [x + 1, z],
      [x - 1, z],
      [x, z + 1],
      [x, z - 1],
    ] as const) {
      const n = nz * S + nx;
      if (depth.has(n) || !isRoad(nx, nz)) continue;
      depth.set(n, d + 1);
      parent.set(n, t);
      order.push(n);
    }
  }
  const spans: [[number, number], [number, number]][] = [];
  const mid = (t: number): [number, number] => [(t % S) + 0.5, Math.floor(t / S) + 0.5];
  for (const t of order) {
    if (spans.length >= MAX_SPANS) break;
    const d = depth.get(t)!;
    if (d < 2 || d % 2 !== 0) continue;
    const a = parent.get(parent.get(t)!)!;
    const [ax, az] = mid(a);
    const [bx, bz] = mid(t);
    const len = Math.hypot(bx - ax, bz - az) || 1;
    // Across the way: one post on each side of the street, the side alternating every span.
    const px = -(bz - az) / len;
    const pz = (bx - ax) / len;
    const side = (d / 2) % 2 === 0 ? 0.44 : -0.44;
    spans.push([
      [ax - px * side, az - pz * side],
      [bx + px * side, bz + pz * side],
    ]);
  }
  return spans;
}

// --- The plan ------------------------------------------------------------------------------------

/** A cache key no claim ever has, so the next call plans afresh. */
const STALE = '\u0000';
const cache: { key: string; plan: ProclamationPlan | null } = { key: STALE, plan: null };

/** The claim on show at `tick` (the latest `rank-up` whose bunting is still up), or null. */
function claimAt(m: MomentReads, tick: number): { id: number; tick: number } | null {
  if (forced !== null && tick >= forced && tick < gatherWindow(forced).bunting)
    return { id: -1, tick: forced };
  const list = m.chronicle.value;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i]!;
    if (e.kind !== 'rank-up') continue;
    if (tick >= e.tick && tick < gatherWindow(e.tick).bunting) return { id: e.id, tick: e.tick };
    // Entries come in tick order: an older rank-up has come down too.
    if (e.tick <= tick) return null;
  }
  return null;
}

/** The Mirror's change counters, when the reads have them (a plan is made again when they move). */
interface Revisions {
  revision?: { value: number };
  hamletRevision?: { value: number };
}

/**
 * The proclamation on at `tick` (the gathering, or only the bunting), planned from the Mirror and
 * cached by what it depends on, so a frame's call is cheap.
 */
export function proclamationAt(m: MomentReads, tick: number): ProclamationPlan | null {
  const r = m as MomentReads & Revisions;
  const revision = (r.revision?.value ?? 0) * 100003 + (r.hamletRevision?.value ?? 0);
  const e = claimAt(m, tick);
  const key = e ? `${e.id}@${e.tick}|${revision}` : '';
  if (key === cache.key) return cache.plan;
  cache.key = key;
  cache.plan = e ? planFor(m, e) : null;
  return cache.plan;
}

/** The plan for one claim (pure: the same reads give the same plan on both seats). */
export function planFor(m: MomentReads, e: { id: number; tick: number }): ProclamationPlan | null {
  const hall = townHall(m);
  const door = hall ? doorOf(hall, true) : null;
  if (!hall || !door) return null;
  const w =
    e.id === -1
      ? { from: e.tick, to: e.tick + GATHER_TICKS, bunting: gatherWindow(e.tick).bunting }
      : gatherWindow(e.tick);
  const today = dayOf(w.from);
  const salt = e.id & 0xffff;
  // Who comes: not the babies, from homes within reach of the hall, picked by a hash of the claim.
  const near: { id: number; stage: string; k: number; home: BuildingView }[] = [];
  for (const r of m.residents.values()) {
    if (isBaby(r, today) || !r.homeId) continue;
    const home = m.buildings.get(r.homeId);
    if (!home || home.stage !== 'built') continue;
    if (Math.hypot(home.x - hall.x, home.z - hall.z) > REACH) continue;
    const d = Math.hypot(home.x - hall.x, home.z - hall.z) / REACH;
    near.push({ id: r.id, stage: r.stage, k: d * 0.6 + hash2(r.id, salt, 17) * 0.4, home });
  }
  near.sort((a, b) => a.k - b.k || a.id - b.id);
  const chosen = near.slice(0, MAX_FOLK);
  // The crier: an elder if any came, else the first grown-up, else nobody.
  const elder = chosen.findIndex((c) => c.stage === 'elder');
  const ci = elder >= 0 ? elder : chosen.findIndex((c) => c.stage === 'adult');
  const crier = ci >= 0 ? chosen[ci]!.id : null;
  const step: Spot = {
    x: door.x + door.dx * 0.55,
    z: door.z + door.dz * 0.55,
    heading: Math.atan2(door.dx, door.dz),
  };
  const crierSpot: Spot = walkable(m, step.x, step.z)
    ? step
    : { x: door.fx + 0.5, z: door.fz + 0.5, heading: step.heading };
  const rest = chosen.filter((c) => c.id !== crier);
  const spots = crowdSpots(m, crierSpot, door.dx, door.dz, rest.length);
  const folk: Folk[] = [];
  const doorFront = (b: BuildingView): [number, number] | null => {
    const d = doorOf(b, false);
    return d && walkable(m, d.fx + 0.5, d.fz + 0.5) ? [d.fx + 0.5, d.fz + 0.5] : null;
  };
  if (crier !== null) {
    const c = chosen[ci]!;
    folk.push({ id: crier, spot: crierSpot, delay: 0, door: doorFront(c.home) });
  }
  rest.forEach((c, i) => {
    const spot = spots[i];
    if (!spot) return;
    folk.push({
      id: c.id,
      spot,
      delay: Math.floor(hash2(c.id, salt, 29) * STAGGER),
      door: doorFront(c.home),
    });
  });
  return {
    key: `proclamation:${e.id}@${e.tick}`,
    entry: e.id,
    claim: e.tick,
    from: w.from,
    to: w.to,
    buntingTo: w.bunting,
    door: { x: door.x, z: door.z, dx: door.dx, dz: door.dz },
    crier,
    crierSpot,
    folk,
    spans: buntingSpans(m, door),
  };
}

/** Where to look at the gathering from: the crowd's middle and the way the crier faces. */
export function gatheringSpot(p: ProclamationPlan): [number, number, number] {
  return [p.crierSpot.x + p.door.dx * 1.6, p.crierSpot.z + p.door.dz * 1.6, p.crierSpot.heading];
}

// --- The walk ------------------------------------------------------------------------------------

/** A folk's way to the hall: where it starts, when, and its length so far at each point. */
interface Route {
  path: [number, number][];
  cum: number[];
  t0: number;
  /** Tiles a tick, there and back. */
  speed: number;
  /** They came out of their door (an extra figure), so they go back in at the end. */
  indoors: boolean;
}

function route(m: MomentReads, from: [number, number], to: Spot, t0: number, indoors: boolean): Route {
  const raw = findPath(
    m,
    [Math.floor(from[0]), Math.floor(from[1])],
    [Math.floor(to.x), Math.floor(to.z)],
    3000,
  );
  const path: [number, number][] = raw && raw.length > 1 ? raw.slice(1, -1) : [];
  path.unshift(from);
  path.push([to.x, to.z]);
  const cum = [0];
  for (let i = 1; i < path.length; i++)
    cum.push(cum[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]));
  const len = cum[cum.length - 1]!;
  return { path, cum, t0, indoors, speed: Math.max(HURRY, len / ARRIVE_TICKS) };
}

function along(r: Route, d: number): Spot {
  const n = r.path.length;
  const total = r.cum[n - 1]!;
  const dd = Math.max(0, Math.min(total, d));
  let i = 0;
  while (i < n - 2 && r.cum[i + 1]! < dd) i++;
  const a = r.path[i]!;
  const b = r.path[i + 1] ?? a;
  const seg = r.cum[i + 1]! - r.cum[i]! || 1;
  const t = (dd - r.cum[i]!) / seg;
  return {
    x: a[0] + (b[0] - a[0]) * t,
    z: a[1] + (b[1] - a[1]) * t,
    heading: Math.atan2(b[0] - a[0], b[1] - a[1]),
  };
}

/**
 * A folk's pose at tick `t` along their route: walking there, standing in the crowd (the crier
 * reading, the rest clapping with a hop now and then), and at the end walking back. Null before they
 * set off from their door and once they are back in.
 */
export function folkPose(
  p: ProclamationPlan,
  f: Folk,
  r: Route,
  t: number,
  now: number,
  child: boolean,
): StagedPose | null {
  if (t < p.from || t >= p.to) return null;
  const len = r.cum[r.cum.length - 1]!;
  const walkTicks = len / r.speed;
  // Going home: everyone sets off back so as to be home by the end, the latest last.
  const leave = p.to - walkTicks - (STAGGER - f.delay);
  if (t >= leave) {
    const d = len - (t - leave) * r.speed;
    if (d <= 0) return r.indoors ? null : stand(along(r, 0), now, f.id);
    const s = along(r, d);
    return walk(s.x, s.z, s.heading + Math.PI, d);
  }
  const d = (t - r.t0) * r.speed;
  if (d < 0) return r.indoors ? null : stand(along(r, 0), now, f.id);
  if (d < len) {
    const s = along(r, d);
    return walk(s.x, s.z, s.heading, d);
  }
  if (f.id === p.crier) {
    // Reading the paper, then looking up to say the last of it.
    const reading = (t - p.from) % 240 < 170;
    return {
      x: f.spot.x,
      z: f.spot.z,
      heading: f.spot.heading,
      motion: reading ? MOTION.hold : MOTION.talk,
      phase: (now * 3) % TAU,
      ...(reading ? { prop: 'paper' as const } : {}),
    };
  }
  // Now and then a cheer (a hop, or a wave), more often for the children and in the first half hour.
  const cycle = child ? 5 : 9;
  const k = Math.floor((now + hash2(f.id, 3, 7) * cycle) / cycle);
  const early = t - p.from < TICKS_PER_HOUR / 2;
  const cheer = hash2(f.id, k, 11) < (child ? 0.7 : early ? 0.45 : 0.2);
  const u = (now + hash2(f.id, 3, 7) * cycle) % cycle;
  if (cheer && u < 1.2) {
    if (child || hash2(f.id, k, 13) < 0.5)
      return {
        x: f.spot.x,
        z: f.spot.z,
        heading: f.spot.heading,
        motion: MOTION.clap,
        phase: (now * 6) % TAU,
        lift: 0.07 * Math.abs(Math.sin((u / 1.2) * Math.PI * 2)),
      };
    return { x: f.spot.x, z: f.spot.z, heading: f.spot.heading, motion: MOTION.wave, phase: (now * 4) % TAU };
  }
  return {
    x: f.spot.x,
    z: f.spot.z,
    heading: f.spot.heading,
    motion: MOTION.clap,
    phase: (now * 4.5 + f.id) % TAU,
  };
}

function walk(x: number, z: number, heading: number, d: number): StagedPose {
  return { x, z, heading, motion: AgentAnim.walk, phase: ((d / STRIDE) * TAU) % TAU };
}

function stand(s: Spot, now: number, id: number): StagedPose {
  return { x: s.x, z: s.z, heading: s.heading, motion: AgentAnim.idle, phase: (now + id) % TAU };
}

// --- The provider --------------------------------------------------------------------------------

let plan: ProclamationPlan | null = null;
let folkById = new Map<number, Folk>();
let routes = new Map<number, Route>();
let tickF = 0;
let lastTick = -1;
let lastAt = 0;

/** Routes made in one frame at most (a path search each), so a big crowd spreads its cost. */
const ROUTES_A_FRAME = 6;
let routesLeft = 0;

function smoothTick(m: Mirror, now: number): number {
  const tick = m.tick.value;
  if (tick !== lastTick) {
    lastTick = tick;
    lastAt = now;
  }
  const speed = m.clock.value.speed;
  return tick + Math.min(Math.max(0, now - lastAt) * 10 * speed, 1.5 * speed);
}

function routeOf(m: MomentReads, f: Folk, x: number, z: number, outdoors: boolean): Route | null {
  const have = routes.get(f.id);
  if (have) return have;
  if (routesLeft <= 0 || !plan) return null;
  routesLeft--;
  // Indoors: out of their own door, in their turn. Outdoors: from where they are now.
  const r =
    !outdoors && f.door
      ? route(m, f.door, f.spot, plan.from + f.delay, true)
      : route(m, [x, z], f.spot, Math.max(plan.from + f.delay, tickF), false);
  routes.set(f.id, r);
  return r;
}

export const proclamationPoses: PoseProvider = {
  id: 'proclamation',
  priority: 5,
  frame(f: PoseFrame): boolean {
    const m = f.mirror;
    tickF = smoothTick(m, f.now);
    const next = proclamationAt(m as unknown as MomentReads, m.tick.value);
    if (next !== plan) {
      // Planned again (the village changed): a folk keeps their walk while their place is the same.
      const kept = new Map<number, Route>();
      for (const x of next?.folk ?? []) {
        const was = folkById.get(x.id);
        const r = routes.get(x.id);
        if (r && was && next?.key === plan?.key && was.spot.x === x.spot.x && was.spot.z === x.spot.z)
          kept.set(x.id, r);
      }
      plan = next;
      folkById = new Map((plan?.folk ?? []).map((x) => [x.id, x]));
      routes = kept;
    }
    routesLeft = ROUTES_A_FRAME;
    return !!plan && plan.folk.length > 0 && tickF >= plan.from && tickF < plan.to;
  },
  pose(id: number, x: number, z: number, f: PoseFrame): StagedPose | null {
    const folk = folkById.get(id);
    if (!plan || !folk) return null;
    const r = routeOf(f.mirror as unknown as MomentReads, folk, x, z, f.outdoors.has(id));
    if (!r) return null;
    return folkPose(plan, folk, r, tickF, f.now, f.mirror.residents.get(id)?.stage === 'child');
  },
  extras(f: PoseFrame, out: ExtraFigure[]): void {
    if (!plan) return;
    const m = f.mirror;
    for (const folk of plan.folk) {
      if (!folk.door || f.outdoors.has(folk.id) || !m.residents.has(folk.id)) continue;
      const r = routeOf(m as unknown as MomentReads, folk, 0, 0, false);
      if (!r) continue;
      const p = folkPose(plan, folk, r, tickF, f.now, m.residents.get(folk.id)?.stage === 'child');
      if (p) out.push({ id: folk.id, x: p.x, z: p.z, heading: p.heading });
    }
  },
};

/** Tests: forget the cached plan and routes. */
export function resetProclamation(): void {
  cache.key = STALE;
  cache.plan = null;
  plan = null;
  folkById = new Map();
  routes = new Map();
  forced = null;
}
