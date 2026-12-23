// Tools Down at Four: how the season's books stand, everything the town took and everything it paid, loans
// and what is paid back on them aside.
import { LEDGER_CATEGORIES, PENNIES_PER_COIN } from '../../../constants';
import type { WorldState } from '../../../contracts';
import type { CardRule } from './rule';

const BEFORE = 0;
/** What does not count: money that was lent, or paid back. */
const NOT_EARNED = ['loans', 'repayments'];

/** Coins the town is up (or down) since the season began. */
function seasonNet(state: WorldState): number {
  const money = state.economy.season.money;
  let pennies = 0;
  LEDGER_CATEGORIES.forEach((c, i) => {
    if (NOT_EARNED.includes(c.id)) return;
    pennies += c.kind === 'income' ? (money[i] ?? 0) : -(money[i] ?? 0);
  });
  return Math.trunc(pennies / PENNIES_PER_COIN);
}

export const toolsDown: CardRule = {
  ask: (_state, def) => ({ target: def.n.coins!, data: [0] }),
  begin(state, _ctx, u) {
    u.data[BEFORE] = seasonNet(state);
  },
  count: (state, u) => seasonNet(state) - u.data[BEFORE]!,
};
