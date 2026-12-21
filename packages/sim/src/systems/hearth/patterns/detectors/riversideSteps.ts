// Riverside Steps: a path or lane that reaches the river's edge (a road tile beside river water),
// with stairs on it within `stairReach` (5) steps of that edge along the path, and a seat and a
// lantern within `seatReach` (2) tiles of where it meets the water. Stairs come with a path that
// climbs a level (Flags.stairs), so a flat bank wants the ground raised first. Each stretch of
// road along the water is one meeting; anchored on its smallest tile.
import { MAP_SIZE } from '../../../../constants';
import type { EntityId, WorldState } from '../../../../contracts';
import { Flags, Water } from '../../../../map/layers';
import { components, type Detector, param, roadTiles, type SiteCandidate } from '../shared';
import { isLight, isSeat, piecesNear } from './town';

const S = MAP_SIZE;
const N = S * S;

/** One place a path meets the river, as the page measures it. */
export interface RiverMeeting {
  /** The road tiles beside the water, ascending. */
  edge: number[];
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

/** Every stretch of path or lane meeting the river, whatever it lacks. */
export function riverMeetings(state: WorldState, stairReach: number, seatReach: number): RiverMeeting[] {
  const edges: number[] = [];
  for (const t of roadTiles(state)) if (besideRiver(state, t)) edges.push(t);
  const out: RiverMeeting[] = [];
  for (const edge of components(edges)) {
    out.push({
      edge,
      stairs: stairsNear(state, edge, stairReach),
      seats: piecesNear(state, edge, seatReach, (d) => isSeat(d.def)).map((d) => d.id),
      lights: piecesNear(state, edge, seatReach, (d) => isLight(d.def)).map((d) => d.id),
    });
  }
  return out;
}

export const riversideSteps: Detector = (state, def) => {
  const out: SiteCandidate[] = [];
  for (const m of riverMeetings(state, param(def, 'stairReach', 5), param(def, 'seatReach', 2))) {
    if (m.stairs < 0 || m.seats.length === 0 || m.lights.length === 0) continue;
    out.push({ anchor: m.edge[0]!, members: [...m.seats, ...m.lights], tiles: [...m.edge, m.stairs] });
  }
  return out;
};
