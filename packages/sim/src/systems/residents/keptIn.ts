// P12B: the mark of a household kept in tonight while a raid's signs are out (evening.ts judges it).
// A leaf module, so the gaps' rules and the views can ask without pulling in the evening's planning.
import type { Household, Resident, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { dayIndex } from './time';

/** The place id of the one stop that marks a resident kept in tonight (turned away, never walked to). */
export const KEPT_IN = 'kept-in';

/** True when the resident's household was kept in on the evening of `day` (today by default). */
export function keptIn(state: WorldState, r: Resident, day = dayIndex(state.tick)): boolean {
  if (r.roundDay !== day || r.roundEvening === undefined || !r.round) return false;
  return r.round[r.roundEvening]?.place === KEPT_IN;
}

/** True when the household was kept in on the evening of `day` (one of its members carries the stop). */
export function householdKeptIn(state: WorldState, h: Household, day = dayIndex(state.tick)): boolean {
  for (const id of h.members) {
    const r = findById(state.residents, id);
    if (r && keptIn(state, r, day)) return true;
  }
  return false;
}
