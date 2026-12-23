// The way of an evening walk (docs/spec/23-two-at-the-table.md, 3): points put down by either of you, and
// the path between them along roads and paths, over open ground only where there is no other. It ends on a
// seat when there is one by its last point. Everything here reads the state and changes nothing.
import { content, WALK, type DecorDef } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Decor, EntityId, Place, WorldState } from '../../contracts';
import { decorTileX, decorTileZ } from '../../conditions/geo';
import { findById } from '../../state/entities';
import { findPath } from '../movement/astar';
import { ROAD_COST, walkGrid } from '../movement/grid';
import { placeDraw, placesNear } from '../places/api';
import { placeIndex } from '../places';

const S = MAP_SIZE;

export interface Way {
  /** The points as tiles one can stand on. */
  points: number[];
  way: number[];
  /** The place at the end with a seat for two, and the piece. */
  end?: string;
  seat?: EntityId;
}

// --- The ground a walk goes over ------------------------------------------------------------------

const layers = new WeakMap<WorldState, { epoch: number; layer: Uint8Array }>();

/** The walk grid as somebody out for the evening weighs it: a road as it is, the grass dear. */
function strollLayer(state: WorldState): Uint8Array {
  const grid = walkGrid(state);
  const known = layers.get(state);
  if (known && known.epoch === grid.epoch) return known.layer;
  const road = state.map.road;
  const layer = new Uint8Array(grid.cost.length);
  for (let i = 0; i < layer.length; i++) {
    if (grid.cost[i] === 0) continue;
    layer[i] = road[i] ? ROAD_COST : WALK.overGround;
  }
  layers.set(state, { epoch: grid.epoch, layer });
  return layer;
}

/** What a step on a tile already walked costs, times over: a walk goes round rather than back, where it can. */
const AGAIN = 3;

/**
 * The tiles from one to another as a walk would go, without the first; null when nobody could. `walked` are
 * the tiles it has been over already.
 */
export function strollPath(
  state: WorldState,
  from: number,
  to: number,
  walked: readonly number[] = [],
): number[] | null {
  let layer = strollLayer(state);
  if (walked.length > 1) {
    layer = layer.slice();
    const seen = new Set(walked);
    for (const t of seen) layer[t] = Math.min(255, layer[t]! * AGAIN);
  }
  return findPath(walkGrid(state), state.map.height, from, to, undefined, layer, ROAD_COST);
}

/** The nearest tile to (x, z) one can stand on, a road's before any other; -1 when there is none by. */
export function standBy(state: WorldState, x: number, z: number): number {
  const cost = walkGrid(state).cost;
  const road = state.map.road;
  for (const onRoad of [true, false]) {
    for (let r = 0; r <= WALK.snap; r++) {
      let best = -1;
      let far = Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx += Math.abs(dz) === r || r === 0 ? 1 : 2 * r) {
          const tx = x + dx;
          const tz = z + dz;
          if (tx < 0 || tz < 0 || tx >= S || tz >= S) continue;
          const i = tz * S + tx;
          if (cost[i] === 0 || (onRoad && !road[i])) continue;
          const d = dx * dx + dz * dz;
          if (d < far) {
            far = d;
            best = i;
          }
        }
      }
      if (best >= 0) return best;
    }
  }
  return -1;
}

// --- The seat at the end of it --------------------------------------------------------------------

/** Two can sit on it side by side, and it is nobody's in particular. */
export function seatsTwo(def: DecorDef | undefined): boolean {
  return !!def && (def.seats ?? 0) >= 2 && !def.childSeats && !def.festival && def.tags.includes('seat');
}

export interface EndSeat {
  place: Place;
  piece: Decor;
  /** Where one stands to sit down on it. */
  tile: number;
}

function tileOf(d: Decor): number {
  return decorTileZ(d) * S + decorTileX(d);
}

/** Where one stands before a piece: its own tile, or the nearest beside it that can be walked. */
function besides(state: WorldState, d: Decor, from: number): number {
  const cost = walkGrid(state).cost;
  const at = tileOf(d);
  if (cost[at]! > 0) return at;
  const x = at % S;
  const z = (at - x) / S;
  const fx = from % S;
  const fz = (from - fx) / S;
  let best = -1;
  let far = Infinity;
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const tx = x + dx;
      const tz = z + dz;
      if (tx < 0 || tz < 0 || tx >= S || tz >= S || cost[tz * S + tx] === 0) continue;
      const d2 = (tx - fx) * (tx - fx) + (tz - fz) * (tz - fz) + (dx !== 0 && dz !== 0 ? 0.5 : 0);
      if (d2 < far) {
        far = d2;
        best = tz * S + tx;
      }
    }
  return best;
}

/** The nearest seat for two to a tile, out of doors and not on somebody's porch, or null. */
export function seatBy(state: WorldState, tile: number, reach: number = WALK.seatReach): EndSeat | null {
  const x = tile % S;
  const z = (tile - x) / S;
  let best: EndSeat | null = null;
  let far = Infinity;
  for (const place of placesNear(state, tile, reach + 6)) {
    if (place.source !== 'site' && place.source !== 'seats') continue;
    for (const id of place.members) {
      const piece = findById(state.decor, id);
      if (!piece || !seatsTwo(content.decorById.get(piece.def))) continue;
      const d = Math.max(Math.abs(decorTileX(piece) - x), Math.abs(decorTileZ(piece) - z));
      if (d > reach || d >= far) continue;
      const at = besides(state, piece, tile);
      if (at < 0) continue;
      far = d;
      best = { place, piece, tile: at };
    }
  }
  return best;
}

// --- Laying it --------------------------------------------------------------------------------------

/** The way through some points, or null when two of them cannot be walked between. */
export function layWay(state: WorldState, points: readonly number[]): Way | null {
  if (points.length === 0) return { points: [], way: [] };
  const end = points.length > 1 ? seatBy(state, points[points.length - 1]!) : null;
  const stops = end && end.tile !== points[points.length - 1] ? [...points, end.tile] : points;
  const way = [stops[0]!];
  for (let i = 1; i < stops.length; i++) {
    const leg = strollPath(state, stops[i - 1]!, stops[i]!, way);
    if (!leg) {
      // The seat may stand where nobody can get to it: the way then ends at its last point.
      if (i === points.length) return { points: [...points], way };
      return null;
    }
    for (const t of leg) way.push(t);
  }
  return { points: [...points], way, ...(end && { end: end.place.id, seat: end.piece.id }) };
}

/** Steps in a way, first tile to last. */
export function wayLength(way: Pick<Way, 'way'>): number {
  return Math.max(0, way.way.length - 1);
}

/** True when somebody could still walk every step of it from `from` on. */
export function canWalk(state: WorldState, way: readonly number[], from = 0): boolean {
  const cost = walkGrid(state).cost;
  for (let i = Math.max(1, from); i < way.length; i++) if (cost[way[i]!] === 0) return false;
  return true;
}

// --- The usual way -------------------------------------------------------------------------------------

/** How long a way the town proposes, in tiles, and how far from its end it may begin. */
const PROPOSE = { most: 84, from: [38, 60] } as const;

/** Steps to every road tile from one of them along the roads, up to `most`; -1 where none. */
function roadSteps(state: WorldState, from: number, most: number): Int16Array {
  const road = state.map.road;
  const out = new Int16Array(S * S).fill(-1);
  if (!road[from]) return out;
  const cost = walkGrid(state).cost;
  const queue = [from];
  out[from] = 0;
  for (let q = 0; q < queue.length; q++) {
    const t = queue[q]!;
    const d = out[t]!;
    if (d >= most) continue;
    const x = t % S;
    const next = [x > 0 ? t - 1 : -1, x < S - 1 ? t + 1 : -1, t - S, t + S];
    for (const n of next) {
      if (n < 0 || n >= out.length || out[n] !== -1 || !road[n] || cost[n] === 0) continue;
      out[n] = d + 1;
      queue.push(n);
    }
  }
  return out;
}

/** What makes a tile worth walking by: the people on it of an evening and of a day, and what is kind there. */
function interest(state: WorldState, tile: number): number {
  const m = state.map;
  return Math.min(40, m.footfallEve[tile]! * 2) + Math.min(20, m.footfallDay[tile]!) + (m.charm[tile]! >> 1);
}

/** The road tile that says most among those `fits` allows, by interest and then by tile. */
function mostWorth(state: WorldState, steps: Int16Array, fits: (tile: number, d: number) => boolean): number {
  let best = -1;
  let most = -1;
  for (let t = 0; t < steps.length; t++) {
    const d = steps[t]!;
    if (d < 0 || !fits(t, d)) continue;
    const v = interest(state, t);
    if (v > most) {
      most = v;
      best = t;
    }
  }
  return best;
}

/** The seat the town would end an evening on: what draws, what has a view, and a road to it. */
function bestSeat(state: WorldState): EndSeat | null {
  let best: EndSeat | null = null;
  let most = -Infinity;
  for (const place of placeIndex(state).places) {
    if (place.source !== 'site' && place.source !== 'seats') continue;
    const worth = placeDraw(state, place) + (place.kinds.includes('view') ? 14 : 0) + place.parts.lit;
    if (worth <= most) continue;
    const seat = seatBy(state, place.tile, WALK.seatReach + 2);
    if (!seat || seat.place.id !== place.id) continue;
    const s = seat.tile;
    if (standOnRoad(state, s) < 0) continue;
    most = worth;
    best = seat;
  }
  return best;
}

/** The nearest road tile to a tile, or -1 with none by. */
function standOnRoad(state: WorldState, tile: number): number {
  const x = tile % S;
  const t = standBy(state, x, (tile - x) / S);
  return t >= 0 && state.map.road[t] ? t : -1;
}

/**
 * The way the town would propose to somebody who has never taken one: from a busy street, by the busiest
 * and the kindest that lies on the way round, to the seat it is proudest of. Its points, or none in a town
 * with no street to stand in.
 */
export function proposedWay(state: WorldState): number[] {
  const seat = bestSeat(state);
  const goal = seat ? standOnRoad(state, seat.tile) : busiest(state);
  if (goal < 0) return [];
  const back = roadSteps(state, goal, PROPOSE.most);
  let from = mostWorth(state, back, (_t, d) => d >= PROPOSE.from[0] && d <= PROPOSE.from[1]);
  // A small place: from the far end of what there is.
  if (from < 0) {
    let far = 0;
    for (let t = 0; t < back.length; t++) {
      if (back[t]! <= far) continue;
      far = back[t]!;
      from = t;
    }
  }
  if (from < 0) return [];
  const out = roadSteps(state, from, PROPOSE.most);
  const straight = back[from]!;
  const last = seat ? seat.tile : goal;
  // The way round by whatever is most worth passing, as long as it is a way round: some steps off the
  // straight way, within the length, and not down a dead end and back.
  const tried = new Set<number>();
  for (let i = 0; i < TRIES; i++) {
    const by = mostWorth(state, back, (t, d) => {
      const o = out[t]!;
      if (o < 8 || d < 8 || o + d > PROPOSE.most || o + d < straight + 4) return false;
      for (const x of tried) if (stepsApart(x, t) < 5) return false;
      return true;
    });
    if (by < 0) break;
    const way = layWay(state, [from, by, last]);
    if (way && twice(way.way) <= 2) return [from, by, last];
    tried.add(by);
  }
  return [from, last];
}

/** How many waypoints are looked at before the straight way is taken. */
const TRIES = 6;

function stepsApart(a: number, b: number): number {
  const ax = a % S;
  const bx = b % S;
  return Math.abs(ax - bx) + Math.abs((a - ax) / S - (b - bx) / S);
}

/** Tiles of a way that are walked more than once. */
function twice(way: readonly number[]): number {
  return way.length - new Set(way).size;
}

function busiest(state: WorldState): number {
  let best = -1;
  let most = -1;
  const road = state.map.road;
  const cost = walkGrid(state).cost;
  for (let t = 0; t < road.length; t++) {
    if (!road[t] || cost[t] === 0) continue;
    const v = interest(state, t);
    if (v > most) {
      most = v;
      best = t;
    }
  }
  return best;
}

/** The usual way: the last one, while it can still be walked, or the one the town proposes. */
export function usualWay(state: WorldState): Way | null {
  const last = state.walk.last;
  if (last && last.points.length > 1) {
    const cost = walkGrid(state).cost;
    if (last.points.every((t) => cost[t]! > 0)) {
      const way = layWay(state, last.points);
      if (way && way.way.length > 1 && wayLength(way) <= WALK.tiles) return way;
    }
  }
  const points = proposedWay(state);
  if (points.length < 2) return null;
  const way = layWay(state, points);
  if (way && wayLength(way) <= WALK.tiles) return way.way.length > 1 ? way : null;
  const plain = layWay(state, [points[0]!, points[points.length - 1]!]);
  return plain && plain.way.length > 1 && wayLength(plain) <= WALK.tiles ? plain : null;
}
