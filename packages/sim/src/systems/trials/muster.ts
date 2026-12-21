// The County muster (docs/build/i4-wave-notes.md, Ruling 11). On the Peaceful dial the Town's
// trial is no raid: at dusk on day 5 the Watch turns out in a row outside the Town Hall before the
// County's inspector, and it always holds. This is the Watch's schedule override for that evening
// (registered in systems/residents/overrides.ts): it returns at once for anyone who is not in the
// Watch and on any day that is not a muster's, since every override costs every resident a call.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Activity, Building, Resident, WorldState } from '../../contracts';
import { Water } from '../../map/layers';
import { entranceTiles } from '../../rules/footprint';
import { DUSK_HOUR } from '../threats/api';
import { musterDay } from './raid';

const S = MAP_SIZE;

/** Above Watch duty (40) and a project's work day, below the festival (50), a storm and the bell. */
export const MUSTER_PRIORITY = 45;
/** The muster's hours: the Watch gathers an hour before dusk and stands down two hours after it. */
export const MUSTER_HOURS = [DUSK_HOUR - 1, DUSK_HOUR + 2] as const;

/** The Town Hall the muster is taken at, or undefined before one is built. */
export function musterHall(state: WorldState): Building | undefined {
  return state.buildings.find((b) => b.def === 'town-hall' && b.stage === 'built');
}

/**
 * Where the k-th member stands: a row along the hall's front, the first in front of the door and
 * the rest to either side by turns, keeping to open ground (a tile that is built on or under water
 * sends that member back to the door's front).
 */
export function musterTile(state: WorldState, hall: Building, k: number): number {
  const def = content.buildingById.get(hall.def);
  if (!def) return hall.z * S + hall.x;
  const { entrance, front } = entranceTiles(def, hall.x, hall.z, hall.rot);
  // The row runs across the way the door faces.
  const ax = front[1] - entrance[1];
  const az = front[0] - entrance[0];
  const step = (k + 1) >> 1;
  const off = k % 2 === 1 ? step : -step;
  const x = front[0] + ax * off;
  const z = front[1] + az * off;
  const home = front[1] * S + front[0];
  if (x < 0 || z < 0 || x >= S || z >= S) return home;
  const tile = z * S + x;
  if (state.map.occupant[tile]! > 0 || state.map.water[tile] !== Water.none) return home;
  return tile;
}

/** The Watch at the Town Hall on the muster's evening. */
export function watchMuster(state: WorldState, r: Resident, hour: number): Activity | null {
  if (!r.watch || !state.trial || state.trial.kind !== 'raid') return null;
  if (hour < MUSTER_HOURS[0] || hour >= MUSTER_HOURS[1] || !musterDay(state)) return null;
  // A member shaken by an earlier night is let off, as on a raid day.
  if (r.watch.shakenUntil > state.tick) return null;
  const k = state.watch.members.indexOf(r.id);
  const hall = k < 0 ? undefined : musterHall(state);
  return hall ? { kind: 'leisure', tile: musterTile(state, hall, k) } : null;
}
