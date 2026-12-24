// The Honest Pound: everybody pays by the weight of their own purse, and as many households as may be have
// something put by on the last evening.
import { PENNIES_PER_COIN, TICKS_PER_DAY } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { addMoodModifier } from '../../residents/api';
import type { CardRule } from './rule';

/** The hour the well-off have been to the counter and have something to say. */
const GRUMBLES = 7;

function putBy(state: WorldState, coins: number): number {
  let n = 0;
  for (const h of state.households) if (h.savings >= coins * PENNIES_PER_COIN) n++;
  return n;
}

export const honestPound: CardRule = {
  ask(state, def) {
    const all = state.households.length;
    const has = putBy(state, def.n.coins!);
    const target = Math.round((all * def.n.percent!) / 100);
    // Rich already, or so poor that no season would do it.
    if (has * 100 >= all * (def.n.percent! - 6) || has * 100 < all * def.n.floor!) return null;
    return { target, data: [] };
  },
  hour(state, _ctx, _u, def, hour) {
    if (hour !== GRUMBLES) return;
    for (const h of state.households) {
      if (h.savings < def.n.heavy!) continue;
      for (const id of h.members)
        addMoodModifier(state, id, { kind: 'honest-pound', value: def.n.cross!, ticks: TICKS_PER_DAY });
    }
  },
  count: (state, _u, def) => putBy(state, def.n.coins!),
  words: (_state, _u, def) => [['coins', String(def.n.coins)]],
};
