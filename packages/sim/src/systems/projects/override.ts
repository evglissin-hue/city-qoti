// The work day's schedule override (P7I; the schedule hook, priority 35: under Watch duty, the
// festival and storms, so a telegraphed raid always takes its watchmen; over skating and the day table). The day's volunteers stand round the site
// from 09:00 to 16:00 instead of going to work or out; an errand under way is finished first. And the
// barn dance (priority 38): once a year on an autumn evening, a third of the town at the great barn.
import type { Activity, Resident, WorldState } from '../../contracts';
import { footprintSize } from '../../rules/footprint';
import { MAP_SIZE } from '../../constants';
import { dayIndex } from '../economy/time';
import { standTile } from '../festivals/site';
import { defOf } from '../logistics/stores';
import { activeSite, BARN_DANCE, barnDanceDay, barnDanceGuest, greatBarn, WORK_FROM, WORK_TO } from './api';
import { workSpots } from './turnout';
import type { Building } from '../../contracts';

export const PROJECT_PRIORITY = 35;
/**
 * P12D: a turn-out's hands, on the eve from 09:00 to 16:00 (or at the kept door from dusk). Over the
 * storm (they go out in it; that is rather the point) and the festival, under the Watch's turn-out
 * and the bell (P12A spares the door's folk from the bell).
 */
export const TURN_OUT_PRIORITY = 85;
/** The barn dance: under Watch duty and storms (a raid takes its watchmen), over the work day. */
export const BARN_DANCE_PRIORITY = 38;

/** On the barn dance's evening, a third of the town stands round the great barn. */
export function barnDance(state: WorldState, r: Resident, hour: number): Activity | null {
  if (hour < BARN_DANCE.from || hour >= BARN_DANCE.to || state.projects.done.length === 0) return null;
  const day = dayIndex(state.tick);
  if (!barnDanceDay(day) || !barnDanceGuest(r, day) || r.activity.kind === 'shop') return null;
  const barn = greatBarn(state);
  if (!barn) return null;
  const tile = ringTile(state, barn, 3, r.id);
  return tile < 0 ? null : { kind: 'leisure', tile };
}

/** A free tile within `pad` tiles of a building's footprint, picked by `seed`. */
function ringTile(state: WorldState, b: Building, pad: number, seed: number): number {
  const def = defOf(b);
  if (!def) return -1;
  const [w, d] = footprintSize(def, b.rot);
  return standTile(
    state,
    [
      Math.max(0, b.x - pad),
      Math.max(0, b.z - pad),
      Math.min(MAP_SIZE - 1, b.x + w + pad - 1),
      Math.min(MAP_SIZE - 1, b.z + d + pad - 1),
    ],
    seed,
  );
}

export function volunteerAtSite(state: WorldState, r: Resident, hour: number): Activity | null {
  const p = state.projects.active;
  if (!p || p.volunteers.length === 0 || hour < WORK_FROM || hour >= WORK_TO) return null;
  if (p.workDay !== dayIndex(state.tick) || !hasId(p.volunteers, r.id)) return null;
  if (r.activity.kind === 'shop') return null;
  const site = activeSite(state);
  if (!site) return null;
  const tile = ringTile(state, site, 2, r.id);
  return tile < 0 ? null : { kind: 'leisure', tile };
}

function hasId(list: readonly number[], id: number): boolean {
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = list[mid]!;
    if (v === id) return true;
    if (v < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

/** P12D: a turn-out's hand works at their spot (systems/projects/turnout.ts, `workSpots`). */
export function turnOutHand(state: WorldState, r: Resident, _hour: number): Activity | null {
  const t = state.projects.turnOut.active;
  if (!t || t.volunteers.length === 0 || !hasId(t.volunteers, r.id)) return null;
  const tile = workSpots(state).get(r.id);
  return tile === undefined ? null : { kind: 'leisure', tile };
}
