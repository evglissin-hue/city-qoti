// The town's money when it wants a hand on a lever (docs/spec/23-two-at-the-table.md, 1). The Ledger's. In
// the red, where under the credit line nothing new may be built at all; and in the black, when there is a
// loan that could be paid down or wages still held where a leaner month left them. Pulling the lever is the
// deed, whatever the figure says that evening.
import { TABLE } from '@qoti/content';
import { PENNIES_PER_COIN } from '../../../constants';
import type { Ask, AskRef, WorldState } from '../../../contracts';
import { rankAtLeast } from '../../../state/village';
import { loansOwed } from '../../../view/village';
import { isLean, overdraftLimit } from '../../loans/credit';
import { ask } from '../ask';
import { lineOf } from '../lines';
import { type AskSource, subjectOf } from '../source';
import { coinsWord } from '../words';

const W = TABLE.weight;
/** The Purse book, on the page the lever is on. */
const purse = (page: 'loans' | 'taxes'): AskRef => ({ kind: 'panel', panel: 'purse', page });

/** The Ledger's levers as one number, so a line can tell that one was pulled since. */
function levers(state: WorldState): number {
  return state.levers.wageLevel * 1000 + state.levers.taxRate + state.loans.loans.length * 1000000;
}

function redAsk(state: WorldState): Ask | null {
  const short = -state.economy.treasury;
  if (short <= 0) return null;
  const lean = isLean(state);
  // A few coins over the edge is Tuesday; it is the drift of it that wants a hand on a lever.
  if (!lean && short < TABLE.redCoins * PENNIES_PER_COIN) return null;
  const share = Math.min(1, short / Math.max(1, overdraftLimit(state)));
  return ask(state, {
    source: 'purse',
    subject: 'red',
    lane: 'ledger',
    weight: lean ? W.purse : W.purseRed + Math.round(W.purseRedMost * share),
    words: lean ? 'purse' : 'purse-red',
    lever: rankAtLeast(state, 'village') ? 'purse' : 'purse-hamlet',
    fills: [['coins', coinsWord(Math.max(1, Math.ceil(short / PENNIES_PER_COIN)))]],
    ref: purse('taxes'),
    about: 'purse',
    base: levers(state),
  });
}

/** Money to spare: a loan first, since it costs more every season, then the wages. */
function spareAsk(state: WorldState): Ask | null {
  const have = state.economy.treasury;
  const spare = TABLE.spareCoins * PENNIES_PER_COIN;
  if (have < spare) return null;
  const owed = loansOwed(state);
  if (owed > 0) {
    return ask(state, {
      source: 'purse',
      subject: 'loan',
      lane: 'ledger',
      weight: W.purseLoan,
      words: 'purse-loan',
      fills: [
        ['coins', coinsWord(Math.floor(have / PENNIES_PER_COIN))],
        ['owed', coinsWord(Math.ceil(owed / PENNIES_PER_COIN))],
      ],
      ref: purse('loans'),
      about: 'purse',
      base: owed,
    });
  }
  const wage = state.levers.wageLevel;
  if (wage >= 100) return null;
  return ask(state, {
    source: 'purse',
    subject: 'wages',
    lane: 'ledger',
    weight: W.purseWages,
    words: 'purse-wages',
    fills: [['percent', String(wage)]],
    ref: purse('taxes'),
    about: 'purse',
    base: wage,
  });
}

export const purseAsks: AskSource = {
  id: 'purse',
  asks(state) {
    return [redAsk(state), spareAsk(state)].filter((a): a is Ask => a !== null);
  },
  look(state, key) {
    const base = lineOf(state, key)?.base;
    switch (subjectOf(key)) {
      case 'loan': {
        const owed = loansOwed(state);
        return { standing: owed === 0 || (base !== undefined && owed < base) ? 'done' : 'open' };
      }
      case 'wages':
        return {
          standing: state.levers.wageLevel > (base ?? 0) || state.levers.wageLevel >= 100 ? 'done' : 'open',
        };
      default:
        if (base !== undefined && base !== levers(state)) return { standing: 'done' };
        return state.economy.treasury >= 0 ? { standing: 'done', by: [] } : { standing: 'open' };
    }
  },
};
