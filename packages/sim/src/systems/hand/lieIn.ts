// The other end of a late night: in a season when nobody is home before ten (the 'late-nights' term),
// nobody is at work before nine (systems/residents/overrides.ts). Whoever is out for the household's
// breakfast finishes the errand.
import type { Activity, Resident, WorldState } from '../../contracts';
import { seasonTerm } from './api';

export const LIE_IN_PRIORITY = 10;
/** From before anybody would set off for work until they are up. */
const HOURS = [7, 9] as const;

export function lieIn(state: WorldState, r: Resident, hour: number): Activity | null {
  if (hour < HOURS[0] || hour >= HOURS[1] || r.jobId === 0 || !seasonTerm(state, 'late-nights')) return null;
  return r.activity.kind === 'shop' ? null : { kind: 'home' };
}
