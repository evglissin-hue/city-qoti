// Riverside Steps: a path or lane that reaches the river's edge (a road tile on land beside river
// water; a bridge's deck is over the water, not at its edge), with stairs on it within `stairReach`
// (5) steps of where it meets the water, and a seat and a lantern within `seatReach` (2) tiles of
// that spot. Stairs come with a path that climbs a level (Flags.stairs), so a flat bank wants the
// ground raised first. Each tile at the water is judged on its own, so a long path along the bank
// is not one meeting with its seat at one end and its stairs at the other; the tiles that make the
// page and touch make one site, anchored on its smallest tile.
import { MAP_SIZE } from '../../../../constants';
import type { EntityId, WorldState } from '../../../../contracts';
import { Flags, Water } from '../../../../map/layers';
import { components, type Detector, param, roadTiles, type SiteCandidate } from '../shared';
import { isLight, isSeat, piecesNear } from './town';

const S = MAP_SIZE;
const N = S * S;

/** One spot where a path meets the river, as the page measures it. */
export interface RiverMeeting {
  /** The road tile beside the water. */
  edge: number;
  /** The nearest stairs along the path within reach, or -1. */
  stairs: number;
  seats: EntityId[];
  lights: EntityId[];
}

function river(state: WorldState, i: number): boolean {
  const w = state.map.water[i]!;
  return w === Water.river || w === Water.riverDeep;
}

function besideRiver(state: WorldState, i: number): boolean {
  const x = i % S;
  if (state.map.water[i]) return false;
  return (
    (x > 0 && river(state, i - 1)) ||
    (x < S - 1 && river(state, i + 1)) ||
    (i >= S && river(state, i - S)) ||
    (i < N - S && river(state, i + S))
  );
}

function isRoad(state: WorldState, i: number): boolean {
  const r = state.map.road[i]!;
  return r > 0 && r <= 2;
}

/** The first stairs tile met walking out along the path from the edge, within `reach` steps. */
function stairsNear(state: WorldState, edge: readonly number[], reach: number): number {
  const flags = state.map.flags;
  let frontier = [...edge];
  const seen = new Set<number>(edge);
  for (let step = 0; step <= reach && frontier.length; step++) {
    let found = -1;
    for (const i of frontier) if (flags[i]! & Flags.stairs && (found < 0 || i < found)) found = i;
    if (found >= 0) return found;
    const next: number[] = [];
    for (const i of frontier) {
      const x = i % S;
      for (const j of [x < S - 1 ? i + 1 : -1, x > 0 ? i - 1 : -1, i + S, i - S]) {
        if (j < 0 || j >= N || seen.has(j) || !isRoad(state, j)) continue;
        seen.add(j);
        next.push(j);
      }
    }
    frontier = next;
  }
  return -1;
}

/** Every spot where a path or lane meets the river, whatever it lacks, in tile order. */
export function riverMeetings(state: WorldState, stairReach: number, seatReach: number): RiverMeeting[] {
  const out: RiverMeeting[] = [];
  for (const t of roadTiles(state)) {
    if (!besideRiver(state, t)) continue;
    const at = [t];
    out.push({
      edge: t,
      stairs: stairsNear(state, at, stairReach),
      seats: piecesNear(state, at, seatReach, (d) => isSeat(d.def)).map((d) => d.id),
      lights: piecesNear(state, at, seatReach, (d) => isLight(d.def)).map((d) => d.id),
    });
  }
  return out;
}

export const riversideSteps: Detector = (state, def) => {
  const good = new Map<number, RiverMeeting>();
  for (const m of riverMeetings(state, param(def, 'stairReach', 5), param(def, 'seatReach', 2)))
    if (m.stairs >= 0 && m.seats.length > 0 && m.lights.length > 0) good.set(m.edge, m);
  const out: SiteCandidate[] = [];
  for (const edge of components([...good.keys()])) {
    const members = new Set<number>();
    const tiles = new Set<number>(edge);
    for (const t of edge) {
      const m = good.get(t)!;
      for (const id of m.seats) members.add(id);
      for (const id of m.lights) members.add(id);
      tiles.add(m.stairs);
    }
    out.push({ anchor: edge[0]!, members: [...members], tiles: [...tiles] });
  }
  return out;
};
