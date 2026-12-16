// Circus visitors (C5A, docs/spec/14-challenge.md, Weather and events): on the circus evening folk
// from the next valleys walk in at the valley gate, stand round the Village Green for the show and
// walk home again. They are view only: rows in the agent frame worked out from the event and the
// clock along one cached path, so nothing is saved, nothing is hashed, and the sim never waits on
// them. The coins and the mood were booked when the circus started (systems/weather).
// View code: floats are fine, nothing feeds back.
// P12H: a Garden or Shrine valley's day visitors (writeDayVisitorRows) walk in the same way by day, to
// the lean's landmark and back; their coins are booked at 15:00 by the callings system.
import { AGENT_STRIDE, AgentAnim, AgentFlags, MAP_SIZE, TICKS_PER_HOUR, TILE_FP } from '../../constants';
import type { WorldState } from '../../contracts';
import { walkGrid } from '../../systems/movement/grid';
import { pathBetween } from '../../systems/movement/paths';
import { gateTile } from '../../systems/residents/lifecycle';
import { scoutHook } from '../../systems/threats/scoutHook';
import { dayIndex, tickOfDay } from '../../systems/residents/time';
import { visitorPennies, visitorShare } from '../../systems/callings';
import { landmarkPiece } from '../../state/lean';

/** Visitor ids sit far above any entity id (exact in a Float32 row up to 2^24). */
export const VISITOR_ID_BASE = 1 << 23;
/**
 * The show runs from 19:00: visitors set off from the gate in time to reach the green by then (not
 * before 14:00), a few minutes apart, and leave from 21:00, early enough to be through the gate by
 * a quarter to midnight. A green further than that walk allows draws no visitors.
 */
const SHOW = 19 * TICKS_PER_HOUR;
const EARLIEST = 14 * TICKS_PER_HOUR;
const LEAVE = 21 * TICKS_PER_HOUR;
const HOME_BY = 23.75 * TICKS_PER_HOUR;
const ARRIVE_GAP = 12;
const LEAVE_GAP = 8;
/** A visitor for every few residents, within these bounds. */
const MIN_VISITORS = 6;
const MAX_VISITORS = 16;
const PER_RESIDENTS = 5;

interface Route {
  /** Tile centers from the gate to the green. */
  tiles: number[];
  /** Ticks walked on reaching each tile (cum[0] = 0 at the gate). */
  cum: number[];
}

type RouteCache = WeakMap<WorldState, { key: string; route: Route | null }>;
const routes: RouteCache = new WeakMap();

function routeFor(state: WorldState, gate: number, green: number, cache: RouteCache = routes): Route | null {
  const grid = walkGrid(state);
  const key = `${gate}:${green}:${grid.epoch}`;
  const hit = cache.get(state);
  if (hit && hit.key === key) return hit.route;
  const path = pathBetween(state, gate, green);
  let route: Route | null = null;
  if (path && path.length > 0) {
    const tiles = [gate, ...path];
    const cum = [0];
    for (let i = 1; i < tiles.length; i++) cum.push(cum[i - 1]! + Math.max(1, grid.ticks[tiles[i]!] || 10));
    route = { tiles, cum };
  }
  cache.set(state, { key, route });
  return route;
}

/** Where a walker is after `t` ticks along the route: [x, z, heading]. */
function along(route: Route, t: number): [number, number, number] {
  const { tiles, cum } = route;
  const last = tiles.length - 1;
  if (t >= cum[last]!)
    return [...centerOf(tiles[last]!), headingTo(tiles[last - 1] ?? tiles[last]!, tiles[last]!)];
  let i = 1;
  while (i < last && cum[i]! <= t) i++;
  const a = tiles[i - 1]!;
  const b = tiles[i]!;
  const f = (t - cum[i - 1]!) / Math.max(1, cum[i]! - cum[i - 1]!);
  const [ax, az] = centerOf(a);
  const [bx, bz] = centerOf(b);
  return [ax + (bx - ax) * f, az + (bz - az) * f, headingTo(a, b)];
}

function centerOf(tile: number): [number, number] {
  return [(tile % MAP_SIZE) + 0.5, Math.floor(tile / MAP_SIZE) + 0.5];
}

/** 0 faces +z, increasing clockwise seen from above, to the nearest eighth (as agents.ts). */
function heading8(dx: number, dz: number): number {
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  if (az <= 0.414 * ax) return dx > 0 ? Math.PI / 2 : -Math.PI / 2;
  if (ax <= 0.414 * az) return dz > 0 ? 0 : Math.PI;
  if (dx > 0) return dz > 0 ? Math.PI / 4 : (3 * Math.PI) / 4;
  return dz > 0 ? -Math.PI / 4 : (-3 * Math.PI) / 4;
}

function headingTo(from: number, to: number): number {
  const [fx, fz] = centerOf(from);
  const [tx, tz] = centerOf(to);
  return heading8(tx - fx, tz - fz);
}

/** Spots round the green (unit directions, eight ways), a ring a little wider for each eight. */
const ROUND: readonly [number, number][] = [
  [0, 1],
  [0.71, -0.71],
  [-1, 0],
  [0.71, 0.71],
  [0, -1],
  [-0.71, 0.71],
  [1, 0],
  [-0.71, -0.71],
];

/** How many visitors the circus brings to a town of this size. */
export function visitorCount(residents: number): number {
  return Math.max(MIN_VISITORS, Math.min(MAX_VISITORS, Math.round(residents / PER_RESIDENTS)));
}

/**
 * Rows for the circus visitors out right now, appended to `out` from row `n`; returns the new row
 * count. `grow` makes room for one more row and returns the (possibly new) array.
 */
export function writeVisitorRows(
  state: WorldState,
  out: Float32Array<ArrayBuffer>,
  n: number,
  grow: (rows: number) => Float32Array<ArrayBuffer>,
): { out: Float32Array<ArrayBuffer>; n: number } {
  const today = dayIndex(state.tick);
  const v = state.weather.events.find((e) => e.event === 'circus' && dayIndex(e.start) === today);
  if (!v || state.tick < v.start) return { out, n };
  const site = state.hearth.sites.find((s) => s.pattern === 'village-green');
  if (!site) return { out, n };
  const tod = tickOfDay(state.tick);
  if (tod < EARLIEST) return { out, n };
  const route = routeFor(state, gateTile(state), site.anchor);
  if (!route) return { out, n };
  const walk = route.cum[route.cum.length - 1]!;
  const firstOff = Math.max(EARLIEST, SHOW - walk);
  const lastLeave = HOME_BY - walk;
  const h = state.map.height;
  const [gx, gz] = centerOf(site.anchor);
  const count = visitorCount(state.residents.length);
  for (let k = 0; k < count; k++) {
    const setOff = firstOff + k * ARRIVE_GAP;
    const leave = Math.min(LEAVE + k * LEAVE_GAP, lastLeave);
    if (leave <= setOff + walk) continue;
    if (tod < setOff || tod >= leave + walk) continue;
    let x: number;
    let z: number;
    let heading: number;
    let anim: number = AgentAnim.walk;
    if (tod < setOff + walk) {
      [x, z, heading] = along(route, tod - setOff);
    } else if (tod < leave) {
      // Round the green, facing the middle; the second eight stand a step further out.
      const [ux, uz] = ROUND[k % ROUND.length]!;
      const r = 1.3 + 0.9 * Math.floor(k / ROUND.length);
      x = gx + ux * r;
      z = gz + uz * r;
      heading = heading8(-ux, -uz);
      anim = AgentAnim.idle;
    } else {
      [x, z, heading] = along(route, walk - (tod - leave));
      heading = heading > 0 ? heading - Math.PI : heading + Math.PI;
    }
    const tile = Math.floor(z) * MAP_SIZE + Math.floor(x);
    if ((n + 1) * AGENT_STRIDE > out.length) out = grow(n + 1);
    const o = n * AGENT_STRIDE;
    out[o] = VISITOR_ID_BASE + k;
    out[o + 1] = x;
    out[o + 2] = z;
    out[o + 3] = h[tile] ?? 0;
    out[o + 4] = heading;
    out[o + 5] = anim;
    out[o + 6] = 0;
    out[o + 7] = AgentFlags.visitor | AgentFlags.happy;
    n++;
  }
  return { out, n };
}

/** P12C: the scout's row id (clear of the circus visitors below and the wolves at 1 << 23 + 1 << 20). */
export const SCOUT_ID_BASE = (1 << 23) + (1 << 19);

/**
 * P12C: the stranger walking the raid's way at dusk on its eve, a row appended to `out` from row `n`
 * while he is out (systems/threats/scout.ts works out where). He wears a visitor's look: folk from
 * elsewhere, passing through. View only.
 */
export function writeScoutRow(
  state: WorldState,
  out: Float32Array<ArrayBuffer>,
  n: number,
  grow: (rows: number) => Float32Array<ArrayBuffer>,
): { out: Float32Array<ArrayBuffer>; n: number } {
  const s = scoutHook.readers?.at(state) ?? null;
  if (!s) return { out, n };
  if ((n + 1) * AGENT_STRIDE > out.length) out = grow(n + 1);
  const o = n * AGENT_STRIDE;
  out[o] = SCOUT_ID_BASE;
  out[o + 1] = s.x;
  out[o + 2] = s.z;
  out[o + 3] = state.map.height[s.tile] ?? 0;
  out[o + 4] = heading8(s.heading[0], s.heading[1]);
  out[o + 5] = AgentAnim.walk;
  out[o + 6] = 0;
  out[o + 7] = AgentFlags.visitor;
  return { out, n: n + 1 };
}

// --- P12H: day visitors to a lean's landmark ----------------------------------------------------

/** Day visitor ids, clear of the circus's (at most MAX_VISITORS from VISITOR_ID_BASE). */
export const DAY_VISITOR_ID_BASE = VISITOR_ID_BASE + 1024;
/**
 * They set off from the gate from 09:00, a few minutes apart, stay at the landmark an hour at least
 * and leave it from 14:00, to be through the gate by 19:30. A landmark further than that allows draws
 * coins but no walkers.
 */
const DAY_OUT = 9 * TICKS_PER_HOUR;
const DAY_LEAVE = 14 * TICKS_PER_HOUR;
const DAY_STAY = TICKS_PER_HOUR;
const DAY_HOME_BY = 19.5 * TICKS_PER_HOUR;
const DAY_GAP = 20;
/** A walker for every this many pennies the day's visitors spend, within these bounds. */
const PENNIES_A_WALKER = 120;
const MIN_DAY_VISITORS = 2;
const MAX_DAY_VISITORS = 8;

const dayRoutes: RouteCache = new WeakMap();

/** How many day visitors walk in for the landmark: one for every few coins they will spend. */
export function dayVisitorCount(pennies: number): number {
  if (pennies <= 0) return 0;
  return Math.max(MIN_DAY_VISITORS, Math.min(MAX_DAY_VISITORS, Math.round(pennies / PENNIES_A_WALKER)));
}

/** The walk to the landmark: to its own tile, or else the nearest tile round it a path reaches. */
function landmarkRoute(state: WorldState, gate: number, mark: number): Route | null {
  const direct = routeFor(state, gate, mark, dayRoutes);
  if (direct) return direct;
  const x = mark % MAP_SIZE;
  const z = (mark - x) / MAP_SIZE;
  for (let r = 1; r <= 2; r++)
    for (const [ux, uz] of ROUND) {
      const tx = Math.round(x + ux * r);
      const tz = Math.round(z + uz * r);
      if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) continue;
      const route = routeFor(state, gate, tz * MAP_SIZE + tx, dayRoutes);
      if (route) return route;
    }
  return null;
}

/**
 * Rows for a Garden or Shrine valley's day visitors out right now (P12H), appended to `out` from row
 * `n`, as writeVisitorRows does: they walk from the gate to the landmark, stand round it a while and
 * walk back. Only while the landmark's visitors are the ones who come (before a calling).
 */
export function writeDayVisitorRows(
  state: WorldState,
  out: Float32Array<ArrayBuffer>,
  n: number,
  grow: (rows: number) => Float32Array<ArrayBuffer>,
): { out: Float32Array<ArrayBuffer>; n: number } {
  if (state.settings.mode !== 'standard') return { out, n };
  const share = visitorShare(state);
  if (!share?.landmark) return { out, n };
  const piece = landmarkPiece(state);
  if (!piece) return { out, n };
  const tod = tickOfDay(state.tick);
  if (tod < DAY_OUT || tod >= DAY_HOME_BY) return { out, n };
  const count = dayVisitorCount(Math.floor((visitorPennies(state) * share.permille) / 1000));
  if (count === 0) return { out, n };
  const mark = Math.floor(piece.fz / TILE_FP) * MAP_SIZE + Math.floor(piece.fx / TILE_FP);
  const route = landmarkRoute(state, gateTile(state), mark);
  if (!route) return { out, n };
  const walk = route.cum[route.cum.length - 1]!;
  const h = state.map.height;
  const [mx, mz] = centerOf(mark);
  for (let k = 0; k < count; k++) {
    const setOff = DAY_OUT + k * DAY_GAP;
    const leave = Math.min(Math.max(DAY_LEAVE + k * DAY_GAP, setOff + walk + DAY_STAY), DAY_HOME_BY - walk);
    if (leave < setOff + walk + DAY_STAY) continue;
    if (tod < setOff || tod >= leave + walk) continue;
    let x: number;
    let z: number;
    let heading: number;
    let anim: number = AgentAnim.walk;
    if (tod < setOff + walk) {
      [x, z, heading] = along(route, tod - setOff);
    } else if (tod < leave) {
      // Round the landmark, looking at it.
      const [ux, uz] = ROUND[k % ROUND.length]!;
      const r = 1.6 + 0.8 * Math.floor(k / ROUND.length);
      x = mx + ux * r;
      z = mz + uz * r;
      heading = heading8(-ux, -uz);
      anim = AgentAnim.idle;
    } else {
      [x, z, heading] = along(route, walk - (tod - leave));
      heading = heading > 0 ? heading - Math.PI : heading + Math.PI;
    }
    const tile = Math.floor(z) * MAP_SIZE + Math.floor(x);
    if ((n + 1) * AGENT_STRIDE > out.length) out = grow(n + 1);
    const o = n * AGENT_STRIDE;
    out[o] = DAY_VISITOR_ID_BASE + k;
    out[o + 1] = x;
    out[o + 2] = z;
    out[o + 3] = h[tile] ?? 0;
    out[o + 4] = heading;
    out[o + 5] = anim;
    out[o + 6] = 0;
    out[o + 7] = AgentFlags.visitor | AgentFlags.happy;
    n++;
  }
  return { out, n };
}
