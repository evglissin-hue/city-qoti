// A Wager with Millhaven: the stake goes on the table the morning the card is laid, and their festival is
// as good as this town's last one was, give or take.
import { undertakingById } from '@qoti/content';
import { PENNIES_PER_COIN } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { pay } from '../../economy/money';
import { festivalStars, seasonNow } from '../measure';
import { starsText } from '../words';
import type { CardRule } from './rule';

/** What Millhaven's will be: this town's last, or a star more now and then. */
function theirs(state: WorldState, least: number, most: number): number {
  const last = state.festival.history[state.festival.history.length - 1]?.stars ?? 1;
  const up = roll(state, 'wager', 3, seasonNow(state).index) === 0 ? 1 : 0;
  return Math.max(least, Math.min(most, last + up));
}

export const wager: CardRule = {
  ask(state, def) {
    if (state.economy.treasury < def.n.floor! * PENNIES_PER_COIN) return null;
    return { target: theirs(state, def.n.least!, def.n.most!) + 1, data: [] };
  },
  begin(state, _ctx, _u, def) {
    pay(state, 'treasury', 'outside', def.n.stake! * PENNIES_PER_COIN, 'festival');
  },
  count: (state) => festivalStars(state) ?? 0,
  words: (state, u, def) => [
    ['stake', String(def.n.stake)],
    ['double', String(2 * def.n.stake!)],
    ['theirs', starsText(u.target - 1)],
    ['n', starsText(u.target)],
    ['value', festivalStars(state) === null ? 'still to come' : starsText(u.value ?? 0)],
    ['stars', starsText(u.value ?? 0)],
  ],
};

/** The stake doubled is what the card leaves (content holds the coins; a test holds the two together). */
export function stakeDoubled(): number {
  return 2 * undertakingById.get('wager')!.n.stake!;
}
