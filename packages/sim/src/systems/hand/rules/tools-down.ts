// Tools Down at Four: how the season's books stand, everything the town took and everything it paid, loans
// and what is paid back on them aside. What is asked goes by how many there are to earn it, and by what
// the season before was worth.
import { LEDGER_CATEGORIES, PENNIES_PER_COIN } from '../../../constants';
import { shareOf } from '../measure';
import type { CardRule } from './rule';

const BEFORE = 0;
/** What does not count: money that was lent, or paid back. */
const NOT_EARNED = ['loans', 'repayments'];
/** A sum is asked for in tens. */
const TENS = 10;

/** Coins the town was up (or down) by a season's books: the one that is on, or the one before it. */
function netOf(money: readonly number[]): number {
  let pennies = 0;
  LEDGER_CATEGORIES.forEach((c, i) => {
    if (NOT_EARNED.includes(c.id)) return;
    pennies += c.kind === 'income' ? (money[i] ?? 0) : -(money[i] ?? 0);
  });
  return Math.trunc(pennies / PENNIES_PER_COIN);
}

export const toolsDown: CardRule = {
  ask(state, def) {
    const last = state.economy.lastSeason ? netOf(state.economy.lastSeason.money) : 0;
    const each = shareOf(state.residents.length, def.n.perHead!, def.n.least!);
    const more = Math.max(each, Math.round((last * def.n.more!) / 100));
    return { target: Math.round(more / TENS) * TENS, data: [0] };
  },
  begin(state, _ctx, u) {
    u.data[BEFORE] = netOf(state.economy.season.money);
  },
  count: (state, u) => netOf(state.economy.season.money) - u.data[BEFORE]!,
  words: (_state, u) => [['stands', upOrDown(u.value ?? 0)]],
};

/** "36 down", "40 up", "level". */
function upOrDown(coins: number): string {
  return coins === 0 ? 'level' : `${Math.abs(coins)} ${coins < 0 ? 'down' : 'up'}`;
}
