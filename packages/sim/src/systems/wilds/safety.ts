// Nobody is ever the worse for a move (docs/spec/23-two-at-the-table.md, 7). Before one is so much as
// foretold, and again on the night, the ground it wants is asked: is any of it the town's, does the map
// still hold together once it has gone, and can everybody still walk everywhere they could. What a move may
// never do is here, once, for all fifteen; `test/wilds/safety.ts` asks the same questions its own way.
import { content, WILDS } from '@qoti/content';
import { MAP_SIZE, MAX_HEIGHT } from '../../constants';
import type { WorldState } from '../../contracts';
import { Road, Terrain, Water } from '../../map/layers';
import { decorClosed, doorFront } from '../../rules/reach';
import type { TileEdit } from './change';
import { placeIndex } from '../places/index';
import { apart, beside, isRiver, tileAt } from './land';

const S = MAP_SIZE;

/** Rows of the river's bank may step this far from one to the next, and it is never narrower than this. */
export const RIVER_STEP = 2;
export const RIVER_LEAST = 3;
/** Tiles round a change within which every way through must still be a way through. */
const DETOUR = 14;

/** What walking and the river read of the map, with a change made to a copy of it. */
interface Ground {
  height: Uint8Array;
  water: Uint8Array;
  road: Uint8Array;
}
/** Steps by road a neighbor may be sent round by, at the most. */
const ROUND_BY_ROAD = 12;

function groundAfter(state: WorldState, edits: readonly TileEdit[]): Ground {
  const m = state.map;
  const height = m.height.slice();
  const water = m.water.slice();
  const road = m.road.slice();
  for (const e of edits) {
    if (e.height !== undefined) height[e.tile] = e.height;
    if (e.water !== undefined) water[e.tile] = e.water;
    if (e.road !== undefined) road[e.tile] = e.road;
  }
  return { height, water, road };
}

/** Whether any of it is somebody's: a building, a door, a bridge, a road that is more than a path, a field or a plot. */
export function isTaken(state: WorldState, e: TileEdit): boolean {
  const m = state.map;
  const i = e.tile;
  if (i < 0 || i >= S * S || m.occupant[i] || m.lot[i]) return true;
  if (m.terrain[i] === Terrain.mountain) return true;
  if (m.road[i]! >= Road.lane) return true;
  // A path may be taken, or left just as it is; a bridge is never touched.
  if (
    m.road[i] &&
    (m.water[i] || (e.road !== Road.none && (e.water || e.tree || e.piece || e.height !== undefined)))
  )
    return true;
  return !!m.fieldOwner[i] && !e.unsown && (e.terrain !== undefined || !!e.tree || !!e.water);
}

/**
 * Whether the map holds together afterward: water lies at its level with nothing on it, land beside it is
 * no cliff, no step of two levels where there was none, and the river is still one run of water from end
 * to end, never pinched and never jumping sideways.
 */
export function holdsTogether(state: WorldState, edits: readonly TileEdit[]): boolean {
  const m = state.map;
  const g = groundAfter(state, edits);
  let river = false;
  for (const e of edits) {
    const i = e.tile;
    if (isRiver(m.water[i]!) !== isRiver(g.water[i]!)) river = true;
    if (g.water[i]) {
      if (g.height[i] !== 0) return false;
      if ((e.tree ?? m.tree[i]) || (g.road[i] && !e.ford)) return false;
    }
    if (g.height[i]! > MAX_HEIGHT - 1) return false;
    for (const n of beside(i)) {
      const step = Math.abs(g.height[i]! - g.height[n]!);
      if (step < 2) continue;
      if (step > Math.abs(m.height[i]! - m.height[n]!)) return false;
    }
  }
  return !river || flows(state, g.water);
}

/** The river from end to end: one run a row (an island may part it), wide enough, and no sudden step aside. */
function flows(state: WorldState, water: Uint8Array): boolean {
  const rows = { ns: state.meta.flow === 'ns' };
  let lo0 = -1;
  let hi0 = -1;
  for (let a = 0; a < S; a++) {
    let lo = -1;
    let hi = -1;
    let n = 0;
    let runs = 0;
    for (let c = 0; c < S; c++) {
      if (!isRiver(water[tileAt(rows, a, c)]!)) continue;
      if (lo < 0) lo = c;
      if (hi !== c - 1) runs++;
      hi = c;
      n++;
    }
    if (n < RIVER_LEAST || runs > 2) return false;
    if (lo0 >= 0 && (Math.abs(lo - lo0) > RIVER_STEP || Math.abs(hi - hi0) > RIVER_STEP)) return false;
    lo0 = lo;
    hi0 = hi;
  }
  return true;
}

/** Whether a tile can be stood on in a reading of the ground, buildings and closed pieces aside. */
function open(
  state: WorldState,
  g: Pick<Ground, 'water' | 'road'>,
  closed: ReadonlySet<number>,
  i: number,
): boolean {
  return !state.map.occupant[i] && !closed.has(i) && (g.road[i]! > 0 || g.water[i] === Water.none);
}

/**
 * Whether anybody would be cut off, or sent the long way round: whether any two pieces of ground beside the
 * change that were joined within a few steps of it would not be, afterward. Whoever crossed what is gone
 * came onto it and left it by such ground, so while all of that still holds together near by, so does the
 * rest of the valley, and nobody's walk is longer by more than a few steps.
 */
export function cutsOff(state: WorldState, edits: readonly TileEdit[]): boolean {
  const g = groundAfter(state, edits);
  const gone = new Set<number>();
  const closed = decorClosed(state.decor);
  const shut = new Set(closed);
  for (const e of edits) {
    if (g.water[e.tile] && !g.road[e.tile]) gone.add(e.tile);
    if (e.piece && content.decorById.get(e.piece.def)?.blocksWalking) {
      gone.add(e.tile);
      shut.add(e.tile);
    }
  }
  return parts(state, edits, g, closed, shut, gone) || partsRoads(state, edits, g.road);
}

/**
 * Whether the town's roads would come apart: carts, porters and everything that reaches by road go by them,
 * so two ends that were joined by the road that goes must still be joined, and by no more than a few steps
 * the longer. The end of a walk that leads to nobody's door joins nothing, and is only a walk.
 */
function partsRoads(state: WorldState, edits: readonly TileEdit[], road: Uint8Array): boolean {
  const taken = new Set<number>();
  for (const e of edits) if (state.map.road[e.tile] && !road[e.tile]) taken.add(e.tile);
  if (taken.size === 0) return false;
  const ends: number[] = [];
  for (const t of taken)
    for (const n of beside(t))
      if (road[n] && !taken.has(n) && !ends.includes(n) && leadsToSomebody(state, road, n)) ends.push(n);
  for (let i = 1; i < ends.length; i++) {
    const before = byRoad(state.map.road, ends[i]!, ends[0]!, 400);
    if (before >= 0 && byRoad(road, ends[i]!, ends[0]!, before + ROUND_BY_ROAD) < 0) return true;
  }
  return false;
}

/** Road longer than this goes somewhere, whatever stands along it. */
const LONG_WAY = 80;

/** Whether a road, followed from here, comes to anything of anybody's: a wall, a field, a plot, a bridge, a street, a seat with a name. */
function leadsToSomebody(state: WorldState, road: Uint8Array, from: number): boolean {
  const m = state.map;
  const run = [from];
  const seen = new Set(run);
  for (let h = 0; h < run.length; h++) {
    const t = run[h]!;
    if (run.length > LONG_WAY || m.water[t] || road[t]! >= Road.lane) return true;
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        const j = t + dz * S + dx;
        if (m.occupant[j] || m.lot[j] || m.zone[j] || m.fieldOwner[j]) return true;
      }
    for (const n of beside(t)) {
      if (!road[n] || seen.has(n)) continue;
      seen.add(n);
      run.push(n);
    }
  }
  return placeIndex(state).places.some((p) => p.tiles.some((t) => run.some((r) => apart(r, t) <= 2)));
}

/** Steps along the roads from one tile to another, or -1 when it is more than `most` of them. */
function byRoad(road: Uint8Array, from: number, to: number, most: number): number {
  const steps = new Map<number, number>([[from, 0]]);
  const queue = [from];
  for (let h = 0; h < queue.length; h++) {
    const t = queue[h]!;
    if (t === to) return steps.get(t)!;
    const d = steps.get(t)! + 1;
    if (d > most) continue;
    for (const n of beside(t)) {
      if (!road[n] || steps.has(n)) continue;
      steps.set(n, d);
      queue.push(n);
    }
  }
  return -1;
}

/** Whether ground that was joined near the change is in pieces after it. */
function parts(
  state: WorldState,
  edits: readonly TileEdit[],
  g: Ground,
  closed: ReadonlySet<number>,
  shut: ReadonlySet<number>,
  gone: ReadonlySet<number>,
): boolean {
  let x0 = S;
  let z0 = S;
  let x1 = 0;
  let z1 = 0;
  for (const e of edits) {
    const x = e.tile % S;
    const z = (e.tile - x) / S;
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  x0 = Math.max(0, x0 - DETOUR);
  z0 = Math.max(0, z0 - DETOUR);
  x1 = Math.min(S - 1, x1 + DETOUR);
  z1 = Math.min(S - 1, z1 + DETOUR);
  const inside = (i: number): boolean => {
    const x = i % S;
    const z = (i - x) / S;
    return x >= x0 && x <= x1 && z >= z0 && z <= z1;
  };
  const m = state.map;
  // The ground round the change, which somebody might cross it to reach.
  const rim: number[] = [];
  const edge = (n: number): void => {
    if (!gone.has(n) && !rim.includes(n) && inside(n) && open(state, m, closed, n)) rim.push(n);
  };
  for (const e of edits) {
    edge(e.tile);
    for (const n of beside(e.tile)) edge(n);
  }
  if (rim.length < 2) return false;
  const before = pieces(state, m, m.height, closed, rim, inside);
  const after = pieces(state, g, g.height, shut, rim, inside);
  for (let i = 1; i < rim.length; i++)
    for (let j = 0; j < i; j++)
      if (before.get(rim[i]!) === before.get(rim[j]!) && after.get(rim[i]!) !== after.get(rim[j]!))
        return true;
  return false;
}

/** Which piece of the ground each of `from` is in, walking no farther than the window. */
function pieces(
  state: WorldState,
  g: Pick<Ground, 'water' | 'road'>,
  height: Uint8Array,
  closed: ReadonlySet<number>,
  from: readonly number[],
  inside: (i: number) => boolean,
): Map<number, number> {
  const of = new Map<number, number>();
  let piece = 0;
  for (const start of from) {
    if (of.has(start)) continue;
    piece++;
    const queue = [start];
    of.set(start, piece);
    for (let h = 0; h < queue.length; h++) {
      const i = queue[h]!;
      for (const n of beside(i)) {
        if (of.has(n) || !inside(n) || !open(state, g, closed, n)) continue;
        if (Math.abs(height[n]! - height[i]!) >= 2) continue;
        of.set(n, piece);
        queue.push(n);
      }
    }
  }
  return of;
}

/**
 * Whether anything has happened there: a seat with a memory, the mark of a trouble, a pattern of the Pattern
 * Book, this season's festival. None was there when the ground was chosen (./land.ts, `keep`); a year goes by
 * quickly, and some of it is spent on benches.
 */
function meansSomething(state: WorldState, tiles: readonly number[]): boolean {
  const on = new Set(tiles);
  const places = placeIndex(state);
  for (const p of state.places) {
    if ((p.memories?.length ?? 0) === 0) continue;
    const at = places.byId.get(p.id)?.tiles ?? [];
    // (A skaters' spot is a place at the edge of the ice, and lives by the water beside it as well.)
    const ice = p.id.startsWith('ice:');
    if (at.some((t) => on.has(t) || (ice && tiles.some((c) => apart(c, t) <= 1)))) return true;
  }
  if (state.marks.some((mark) => on.has(mark.tile))) return true;
  if (state.hearth.sites.some((site) => site.tiles.some((t) => on.has(t)))) return true;
  const site = state.festival.plan?.site;
  if (!site || !('rect' in site)) return false;
  const [x0, z0, x1, z1] = site.rect;
  return tiles.some((t) => t % S >= x0 && t % S <= x1 && t >= z0 * S && t < (z1 + 1) * S);
}

/**
 * Whether any of it is the step in front of somebody's door. None was when the ground was chosen (./land.ts,
 * `keep`), but there are eight days from the telling to midwinter, and people build in autumn: the step is no
 * part of the house, so nothing else here would say that it is taken.
 */
function onADoorstep(state: WorldState, edits: readonly TileEdit[]): boolean {
  const on = new Set(edits.map((e) => e.tile));
  return state.buildings.some((b) => on.has(doorFront(b)));
}

/** Whether a move may be made as it stands: small enough, nobody's ground, the map whole, everybody still home. */
export function isSafe(state: WorldState, tiles: readonly number[], edits: readonly TileEdit[]): boolean {
  if (tiles.length === 0 || tiles.length > WILDS.mostTiles) return false;
  for (const e of edits) if (isTaken(state, e)) return false;
  if (onADoorstep(state, edits)) return false;
  return !meansSomething(state, tiles) && holdsTogether(state, edits) && !cutsOff(state, edits);
}
