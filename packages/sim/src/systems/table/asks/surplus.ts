// More of something than the town will use, and a carrier who was never asked to sell it
// (docs/spec/23-two-at-the-table.md, 1; 13-ledger.md, The carrier and trade). The Ledger's.
import { content, TABLE } from '@qoti/content';
import { GOOD_FAMILIES } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { balanceStock, familyStock, familyUseHundredths, SHELF_GOODS } from '../../market/balances';
import { marksStand } from '../../carrier/api';
import { someoneBuys } from '../../carrier/sellers';
import { ask } from '../ask';
import { type AskSource, subjectOf } from '../source';

const MATERIALS = 2;

/** Units over twice what the family's rule holds back: what the carrier would sell if it were let. */
function over(state: WorldState, f: number, stock: readonly number[]): number {
  const terms = state.carrier.families[f]!;
  const keep =
    f === MATERIALS ? terms.reserve : Math.ceil((terms.reserve * familyUseHundredths(state, f)) / 100);
  return familyStock(stock, f) - 2 * keep;
}

export const surplusAsks: AskSource = {
  id: 'surplus',
  asks(state) {
    // From midsummer to the thaw what is over is what the winter is for.
    if (marksStand(state)) return [];
    const stock = balanceStock(state);
    for (let f = 0; f < GOOD_FAMILIES.length; f++) {
      if (state.carrier.families[f]!.sell) continue;
      const n = over(state, f, stock);
      if (n < TABLE.surplusUnits) continue;
      // The good there is most of speaks for the family, if anybody buys it.
      let good = -1;
      for (const g of SHELF_GOODS[f]!)
        if (someoneBuys(state, g) && (good < 0 || stock[g]! > stock[good]!)) good = g;
      if (good < 0) continue;
      return [
        ask(state, {
          source: 'surplus',
          subject: GOOD_FAMILIES[f]!,
          lane: 'ledger',
          weight: TABLE.weight.surplus,
          words: 'surplus',
          fills: [
            ['n', Math.min(n, stock[good]!)],
            ['good', content.goods[good]!.label],
            ['family', GOOD_FAMILIES[f]!],
          ],
          ref: { kind: 'panel', panel: 'balances', page: GOOD_FAMILIES[f]! },
          about: 'trade',
        }),
      ];
    }
    return [];
  },
  look(state, key) {
    const f = GOOD_FAMILIES.indexOf(subjectOf(key) as (typeof GOOD_FAMILIES)[number]);
    if (f < 0) return { standing: 'gone' };
    if (state.carrier.families[f]!.sell) return { standing: 'done' };
    return { standing: over(state, f, balanceStock(state)) >= TABLE.surplusUnits / 2 ? 'open' : 'gone' };
  },
};
