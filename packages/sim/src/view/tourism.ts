// Guests at the inn as the client sees them (docs/build/i4-wave-notes.md, Rulings 38 and 39): the
// tourism view, the edition's line about them, and the guests walking, drawn as walkers (view only,
// never saved). Every row here is worked out from the guests' saved rows and the clock, so a seat that
// joins mid-evening draws what its partner draws. View code: floats are fine, nothing feeds back.
import { content } from '@qoti/content';
import { AGENT_STRIDE, AgentAnim, AgentFlags, MAP_SIZE, TICKS_PER_HOUR } from '../constants';
import type { EditionLine, Guest, Place, TourismView, WorldState } from '../contracts';
import { findById } from '../state/entities';
import { shownName } from '../state/evenings';
import { walkGrid } from '../systems/movement/grid';
import { doorTile } from '../systems/movement/api';
import { pathBetween } from '../systems/movement/paths';
import { placeById } from '../systems/places/api';
import { signsOut } from '../systems/residents/evening';
import { gateTile } from '../systems/residents/lifecycle';
import { approachTile } from '../systems/residents/round';
import { dayIndex, tickOfDay } from '../systems/residents/time';
import { leavesOn } from '../systems/tourism/arrivals';
import { roomsStanding } from '../systems/tourism/inns';
import { along, centerOf, DAY_VISITOR_ID_BASE, heading8, type Route } from './season/visitors';

const T = content.tourism;
const HOUR = TICKS_PER_HOUR;

/** `tourism.updated` and the snapshot's tourism. */
export function tourismView(state: WorldState): TourismView {
  const t = state.tourism;
  const byInn = new Map<number, number>();
  for (const g of t.guests) byInn.set(g.inn, (byInn.get(g.inn) ?? 0) + 1);
  const rows = [...byInn].sort((a, b) => a[0] - b[0]);
  return {
    guests: t.guests.length,
    rooms: roomsStanding(state),
    byInn: rows,
    season: { guests: t.season.guests, pennies: t.season.pennies },
  };
}

// --- The edition's line ----------------------------------------------------------------------------

/**
 * The evening edition's line about the inn's guests: how many stops they made on the round tonight
 * and where most of them went, read from the places' rows (so it says the same until the next
 * evening starts). Null on an evening no guest went out.
 */
export function guestsEditionLine(state: WorldState): EditionLine | null {
  let stops = 0;
  let top: { id: string; name: string; n: number } | null = null;
  // The rows are in id order, so of equals the lower id leads.
  for (const row of state.places) {
    const g = row.guests;
    if (!g || g.length === 0) continue;
    const n = g[g.length - 1]!;
    if (n <= 0) continue;
    stops += n;
    if (!top || n > top.n) top = { id: row.id, name: shownName(row), n };
  }
  if (!top) return null;
  const text =
    stops === 1
      ? `One of the inn's guests took the evening air and stopped at ${top.name}.`
      : `The inn's guests took the evening air: ${stops} stops on the round, and ${top.name} saw the most of them.`;
  return { text, seats: [], refs: [top.id] };
}

// --- Guests walking --------------------------------------------------------------------------------

/** Guest row ids, clear of the day visitors' below (at most a few from their base) and the scout's above. */
export const GUEST_ID_BASE = DAY_VISITOR_ID_BASE + 1024;
/** Guest ids wrap within this many rows (guests staying at once are far fewer, and their ids are neighbors). */
export const GUEST_ID_SPAN = 1 << 16;

/** Guests set off a few ticks apart, so a party walks as a string and not as one figure. */
const WALK_GAP = 7;
/** The least a guest stays at a stop before the next, when the walk there ran long. */
const MIN_STAY = 12;
/** No guest sets off for the gate before this hour, however far it is. */
const EARLIEST_LEAVE = 6 * HOUR;

interface RouteMemo {
  epoch: number;
  routes: Map<number, Route | null>;
}

const routeMemos = new WeakMap<WorldState, RouteMemo>();

/** The walk between two tiles with the ticks to reach each tile on it, cached while the walk grid stands. */
function routeBetween(state: WorldState, from: number, to: number): Route | null {
  const grid = walkGrid(state);
  let m = routeMemos.get(state);
  if (!m || m.epoch !== grid.epoch) {
    m = { epoch: grid.epoch, routes: new Map() };
    routeMemos.set(state, m);
  }
  const key = from * MAP_SIZE * MAP_SIZE + to;
  const hit = m.routes.get(key);
  if (hit !== undefined) return hit;
  let route: Route | null = null;
  if (from === to) route = { tiles: [from, to], cum: [0, 1] };
  else {
    const path = pathBetween(state, from, to);
    if (path && path.length > 0) {
      const tiles = [from, ...path];
      const cum = [0];
      for (let i = 1; i < tiles.length; i++) cum.push(cum[i - 1]! + Math.max(1, grid.ticks[tiles[i]!] || 10));
      route = { tiles, cum };
    }
  }
  m.routes.set(key, route);
  return route;
}

function walkOf(route: Route): number {
  return route.cum[route.cum.length - 1]!;
}

/** Where they stand at a place: a step off its tile, each guest a different way, facing in. */
const STAND: readonly [number, number][] = [
  [0.3, 0.2],
  [-0.3, 0.25],
  [0.25, -0.3],
  [-0.2, -0.3],
  [0.35, -0.05],
  [-0.35, 0.05],
  [0.05, 0.35],
  [-0.05, -0.35],
];

/** A walker's place in the frame: [x, z, heading, anim], or null while indoors or away. */
type Spot = [x: number, z: number, heading: number, anim: number];

function reversed(route: Route, t: number): Spot {
  const [x, z, heading] = along(route, walkOf(route) - t);
  return [x, z, heading > 0 ? heading - Math.PI : heading + Math.PI, AgentAnim.walk];
}

/**
 * How far along a walk they are `t` ticks after setting off, in the walk's own ticks: at their own
 * pace when the walk fits in `room` ticks, stepping out when it is longer, so a long valley road
 * still has them at the inn by the planning hour and through the gate by the leaving hour.
 */
function paced(walk: number, t: number, room: number): number {
  return walk <= room ? t : (t * walk) / Math.max(1, room);
}

/** The afternoon they arrive: from the gate to the inn's door, then indoors. */
function arriving(state: WorldState, door: number, tod: number, k: number): Spot | null {
  const route = routeBetween(state, gateTile(state), door);
  if (!route) return null;
  const setOff = T.arriveHour * HOUR + k * WALK_GAP;
  const walk = walkOf(route);
  const at = paced(walk, tod - setOff, T.planHour * HOUR - setOff - WALK_GAP);
  if (at < 0 || at >= walk) return null;
  const [x, z, heading] = along(route, at);
  return [x, z, heading, AgentAnim.walk];
}

/** The morning they leave: from the inn's door, in time to be through the gate at the leaving hour. */
function leaving(state: WorldState, door: number, tod: number, k: number): Spot | null {
  const route = routeBetween(state, gateTile(state), door);
  if (!route) return null;
  const walk = walkOf(route);
  const by = T.leaveHour * HOUR - k * WALK_GAP;
  const setOff = Math.max(EARLIEST_LEAVE, by - walk);
  const at = paced(walk, tod - setOff, by - setOff);
  if (at < 0 || at >= walk) return null;
  return reversed(route, at);
}

/** Whether a stop at this place is spent indoors (a sheltered host), where nobody is drawn. */
function indoors(place: Place): boolean {
  return place.source === 'host' && place.sheltered;
}

/**
 * The evening: from the inn to each stop at its hour, a while at each, and back to the inn after the
 * last. A stop whose place is gone, or that no path reaches, is passed over.
 */
function onTheRound(state: WorldState, g: Guest, door: number, tod: number, k: number): Spot | null {
  const cost = walkGrid(state).cost;
  let from = door;
  // The tick of day they are free to set off again, and where they stand until then.
  let free = 0;
  let at: { tile: number; place: Place } | null = null;
  let lastHour = -1;
  for (const [id, hour] of g.stops) {
    const place = placeById(state, id);
    if (!place) continue;
    const tile = approachTile(state, place, cost);
    if (tile < 0) continue;
    const route = routeBetween(state, from, tile);
    if (!route) continue;
    const setOff = Math.max(hour * HOUR + k * WALK_GAP, free);
    if (tod < setOff) return standing(at, k);
    const arrive = setOff + walkOf(route);
    if (tod < arrive) {
      const [x, z, heading] = along(route, tod - setOff);
      return [x, z, heading, AgentAnim.walk];
    }
    from = tile;
    free = arrive + MIN_STAY;
    at = { tile, place };
    lastHour = hour;
  }
  if (!at) return null;
  // An hour at the last stop, then home to the inn.
  const done = Math.max((lastHour + 1) * HOUR + k * WALK_GAP, free);
  if (tod < done) return standing(at, k);
  const back = routeBetween(state, door, at.tile);
  if (!back) return null;
  const t = tod - done;
  return t >= walkOf(back) ? null : reversed(back, t);
}

/** Standing at a stop (nobody is drawn inside a sheltered host, or at the inn before the first stop). */
function standing(at: { tile: number; place: Place } | null, k: number): Spot | null {
  if (!at || indoors(at.place)) return null;
  const [ux, uz] = STAND[k % STAND.length]!;
  const [cx, cz] = centerOf(at.tile);
  return [cx + ux, cz + uz, heading8(-ux, -uz), AgentAnim.idle];
}

/**
 * Guests on their way, as agent rows after the residents' (AgentFlags.guest, and `visitor` as every
 * walker from outside carries), like the day visitors (view/season/visitors.ts): in from the gate in
 * the afternoon they arrive, along their stops in the evening, and out by the gate the morning they
 * leave. Nobody is drawn indoors, and nobody walks the evening while a raid's signs are out, so the
 * stranger on the raid's eve walks alone. `grow` makes room for `rows` rows in all.
 */
export function writeGuestRows(
  state: WorldState,
  out: Float32Array<ArrayBuffer>,
  n: number,
  grow: (rows: number) => Float32Array<ArrayBuffer>,
): { out: Float32Array<ArrayBuffer>; n: number } {
  const guests = state.tourism.guests;
  if (guests.length === 0) return { out, n };
  const tod = tickOfDay(state.tick);
  // By day everyone staying is indoors or about their own business: only the walks are drawn.
  if (tod >= T.leaveHour * HOUR && tod < T.arriveHour * HOUR) return { out, n };
  const day = dayIndex(state.tick);
  const evening = tod >= T.planHour * HOUR;
  if (evening && (signsOut(state) || state.raid !== null)) return { out, n };
  const h = state.map.height;
  // Each guest's place in their inn's party, for the gap between walkers.
  const party = new Map<number, number>();
  for (const g of guests) {
    const k = party.get(g.inn) ?? 0;
    party.set(g.inn, k + 1);
    const inn = findById(state.buildings, g.inn);
    if (!inn) continue;
    const door = doorTile(inn);
    let spot: Spot | null = null;
    if (tod < T.leaveHour * HOUR) {
      if (leavesOn(g) === day) spot = leaving(state, door, tod, k);
    } else if (evening && g.stops.length > 0) spot = onTheRound(state, g, door, tod, k);
    if (!spot && tod >= T.arriveHour * HOUR && g.arrived === day) spot = arriving(state, door, tod, k);
    if (!spot) continue;
    const [x, z, heading, anim] = spot;
    const tile = Math.floor(z) * MAP_SIZE + Math.floor(x);
    if ((n + 1) * AGENT_STRIDE > out.length) out = grow(n + 1);
    const o = n * AGENT_STRIDE;
    out[o] = GUEST_ID_BASE + (g.id % GUEST_ID_SPAN);
    out[o + 1] = x;
    out[o + 2] = z;
    out[o + 3] = h[tile] ?? 0;
    out[o + 4] = heading;
    out[o + 5] = anim;
    out[o + 6] = 0;
    out[o + 7] = AgentFlags.guest | AgentFlags.visitor | AgentFlags.happy;
    n++;
  }
  return { out, n };
}
