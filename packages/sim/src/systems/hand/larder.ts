// Food out of the stores for a card: what there is of it, and so much taken, the most plentiful first, so
// that whatever is left has some variety in it.
import type { WorldState } from '../../contracts';
import { FOOD_GOODS } from '../../state/zones';
import { availableInTown, takeFromTown } from '../festivals/api';

/** Food in the stores, in units. */
export function foodInStore(state: WorldState): number {
  let n = 0;
  for (const g of FOOD_GOODS) n += availableInTown(state, g);
  return n;
}

/** What could go and still leave the town so much a head, in hundredths of a day. */
export function foodToSpare(state: WorldState, keep: number): number {
  return Math.max(0, foodInStore(state) - Math.ceil((keep * state.residents.length) / 100));
}

/** Takes up to so many units, and returns how many went. Half of what there is most of, and then again. */
export function takeFood(state: WorldState, units: number): number {
  let left = units;
  while (left > 0) {
    let good = -1;
    let most = 0;
    for (const g of FOOD_GOODS) {
      const have = availableInTown(state, g);
      if (have > most) {
        most = have;
        good = g;
      }
    }
    if (good < 0) break;
    const got = takeFromTown(state, good, Math.min(left, Math.max(1, Math.ceil(most / 2))));
    if (got <= 0) break;
    state.economy.today.consumed[good]! += got;
    state.economy.season.consumed[good]! += got;
    left -= got;
  }
  return units - left;
}
