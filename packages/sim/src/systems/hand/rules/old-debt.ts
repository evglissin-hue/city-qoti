// An Old Debt: Thornbury's hands help while they wait, and are paid by the day; the strongbox is filled
// from the card.
import { PENNIES_PER_COIN } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { pay } from '../../economy/money';
import { shareOf } from '../measure';
import type { CardRule } from './rule';

/** The hour their hands are paid. */
const PAID = 6;

export const oldDebt: CardRule = {
  ask(state, def) {
    const target = shareOf(state.residents.length, def.n.perHead!, def.n.least!, def.n.most!);
    const tens = Math.round(target / def.n.step!) * def.n.step!;
    // A town in the red has debts enough.
    if (state.economy.treasury * 100 < tens * PENNIES_PER_COIN * def.n.hand!) return null;
    return { target: tens, data: [] };
  },
  hour(state, _ctx, _u, def, hour) {
    if (hour === PAID) pay(state, 'treasury', 'outside', def.n.daily! * PENNIES_PER_COIN, 'repayments');
  },
  words: (_state, _u, def) => [['daily', String(def.n.daily)]],
  give: {
    what: 'coins',
    most: (state, u, def) => {
      const purse = Math.floor(Math.max(0, state.economy.treasury) / PENNIES_PER_COIN);
      const step = def.n.step!;
      return Math.floor(Math.min(purse, u.target - u.value) / step) * step;
    },
    take(state: WorldState, _ctx, u, _def, n) {
      u.value += Math.floor(
        pay(state, 'treasury', 'outside', n * PENNIES_PER_COIN, 'repayments') / PENNIES_PER_COIN,
      );
    },
  },
};
