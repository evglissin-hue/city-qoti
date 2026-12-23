// A treasury in the red (docs/spec/23-two-at-the-table.md, 1). The Ledger's. Under the credit line nothing
// new may be built at all; above it the red only costs interest. What would do it is a lever, and pulling
// one is the deed, whatever the figure says that evening.
import { TABLE } from '@qoti/content';
import { PENNIES_PER_COIN } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { rankAtLeast } from '../../../state/village';
import { isLean, overdraftLimit } from '../../loans/credit';
import { ask } from '../ask';
import { lineOf } from '../lines';
import type { AskSource } from '../source';

/** The Ledger's levers as one number, so a line can tell that one was pulled since. */
function levers(state: WorldState): number {
  return state.levers.wageLevel * 1000 + state.levers.taxRate + state.loans.loans.length * 1000000;
}

export const purseAsks: AskSource = {
  id: 'purse',
  asks(state) {
    const short = -state.economy.treasury;
    if (short <= 0) return [];
    const lean = isLean(state);
    // A few coins over the edge is Tuesday; it is the drift of it that wants a hand on a lever.
    if (!lean && short < TABLE.redCoins * PENNIES_PER_COIN) return [];
    const W = TABLE.weight;
    const share = Math.min(1, short / Math.max(1, overdraftLimit(state)));
    return [
      ask(state, {
        source: 'purse',
        subject: 'red',
        lane: 'ledger',
        weight: lean ? W.purse : W.purseRed + Math.round(W.purseRedMost * share),
        words: lean ? 'purse' : 'purse-red',
        lever: rankAtLeast(state, 'village') ? 'purse' : 'purse-hamlet',
        fills: [['coins', Math.max(1, Math.ceil(short / PENNIES_PER_COIN))]],
        ref: { kind: 'panel', panel: 'purse' },
        about: 'purse',
        base: levers(state),
      }),
    ];
  },
  look(state, key) {
    const line = lineOf(state, key);
    if (line?.base !== undefined && line.base !== levers(state)) return { standing: 'done' };
    return state.economy.treasury >= 0 ? { standing: 'done', by: [] } : { standing: 'open' };
  },
};
