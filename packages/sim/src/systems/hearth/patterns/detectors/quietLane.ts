// Quiet Lane: a lane or path run `length` (8) or more steps long end to end (its longest walk), every one with noise of
// `maxNoise` (1) or less (no workshop, busy street or cart within earshot), with `doors` (4) or more
// home doors facing it and `seats` (2) or more seat pieces along it. The run is the quiet part of the
// lane: a noisy tile ends it. Anchored on its smallest tile.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../../../constants';
import type { Building, EntityId, WorldState } from '../../../../contracts';
import { isHomeDef } from '../../../../conditions/geo';
import { doorTile } from '../../../movement/api';
import {
  components,
  type Detector,
  param,
  roadTiles,
  type SiteCandidate,
  spanLength,
  taggedAlong,
} from '../shared';

const S = MAP_SIZE;

/** One quiet stretch of lane or path, as the page measures it. */
export interface QuietRun {
  /** Its tiles, ascending. */
  tiles: number[];
  /** Steps end to end along it (its longest walk, as Hedgerow Lane measures). */
  span: number;
  /** Homes whose doors open onto it, by id. */
  homes: EntityId[];
  /** Seat pieces along it (on a tile of it or beside one), by id. */
  seats: EntityId[];
  /** Path or lane tiles touching it that are too noisy to be part of it. */
  noisyEnds: number;
}

/** Built homes by the tile in front of their door. */
function homesByDoor(state: WorldState): Map<number, Building[]> {
  const out = new Map<number, Building[]>();
  for (const b of state.buildings) {
    if (b.stage !== 'built') continue;
    const def = content.buildingById.get(b.def);
    if (!isHomeDef(def)) continue;
    const door = doorTile(b, def);
    let list = out.get(door);
    if (!list) out.set(door, (list = []));
    list.push(b);
  }
  return out;
}

/**
 * Every quiet stretch of lane or path that has a home door or a seat on it (a bare stretch is no
 * attempt at the page). `minTiles` skips those shorter end to end before their seats are counted.
 */
export function quietRuns(state: WorldState, maxNoise: number, minTiles = 1): QuietRun[] {
  const noise = state.map.charmNoise;
  const quiet: number[] = [];
  const loud = new Set<number>();
  for (const t of roadTiles(state)) {
    if (noise[t]! <= maxNoise) quiet.push(t);
    else loud.add(t);
  }
  if (quiet.length < minTiles) return [];
  const doors = homesByDoor(state);
  const out: QuietRun[] = [];
  for (const comp of components(quiet)) {
    if (comp.length < minTiles) continue;
    const homes: EntityId[] = [];
    let noisyEnds = 0;
    for (const t of comp) {
      for (const b of doors.get(t) ?? []) homes.push(b.id);
      if (loud.size === 0) continue;
      const x = t % S;
      if ((x < S - 1 && loud.has(t + 1)) || (x > 0 && loud.has(t - 1)) || loud.has(t + S) || loud.has(t - S))
        noisyEnds++;
    }
    const span = spanLength(comp);
    if (span < minTiles) continue;
    const seats = taggedAlong(state, comp, 'seat');
    if (homes.length === 0 && seats.length === 0) continue;
    homes.sort((a, b) => a - b);
    out.push({ tiles: comp, span, homes, seats, noisyEnds });
  }
  return out;
}

export const quietLane: Detector = (state, def) => {
  const length = param(def, 'length', 8);
  const needDoors = param(def, 'doors', 4);
  const needSeats = param(def, 'seats', 2);
  const out: SiteCandidate[] = [];
  for (const run of quietRuns(state, param(def, 'maxNoise', 1), length)) {
    if (run.homes.length < needDoors || run.seats.length < needSeats) continue;
    out.push({ anchor: run.tiles[0]!, members: [...run.homes, ...run.seats], tiles: run.tiles });
  }
  return out;
};
