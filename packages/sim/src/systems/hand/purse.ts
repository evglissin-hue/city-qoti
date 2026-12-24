// The honest pound (systems/market/api.ts, `purchase`): everybody pays by the weight of their own purse,
// half with a light one and half again with a heavy one. What is not paid is not owed: the counter takes
// what it is given.
import { undertakingById } from '@qoti/content';
import type { Household, WorldState } from '../../contracts';
import { seasonTerm } from './api';

const N = undertakingById.get('honest-pound')!.n;

/** A price as this household pays it, pennies. */
export function byPurse(state: WorldState, h: Pick<Household, 'savings'>, pennies: number): number {
  if (!seasonTerm(state, 'pay-by-purse')) return pennies;
  if (h.savings < N.light!) return pennies > 0 ? Math.max(1, Math.floor(pennies / 2)) : pennies;
  return h.savings >= N.heavy! ? Math.ceil((pennies * 3) / 2) : pennies;
}
