// The one pot of a season of soup (systems/residents/needs.ts, breakfast): one mouth in four is fed out of
// it, and it is not the same mouth every morning.
import { undertakingById } from '@qoti/content';
import type { Resident, WorldState } from '../../contracts';
import { dayIndex } from '../economy/time';
import { seasonTerm } from './api';

const ONE_IN = undertakingById.get('soup')!.n.oneIn!;

/** Whether this resident's breakfast comes out of the pot this morning. */
export function fromThePot(state: WorldState, r: Pick<Resident, 'id'>): boolean {
  return seasonTerm(state, 'one-pot') && (r.id + dayIndex(state.tick)) % ONE_IN === 0;
}
