// The Fair on the Hill Road: how many different things went up the road to it. The first time anything is
// sold there it fetches double (../road.ts), so `data` is the goods already had.
import { content } from '@qoti/content';
import { CARRIER_HOUR } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { madeGoods } from '../../../view/balances';
import { townStock } from '../../../view/hamlet';
import type { CardRule } from './rule';

/** Different goods sold out of the valley over the last few days. */
function soldLately(state: WorldState): number {
  let n = 0;
  for (let g = 0; g < content.goods.length; g++) if (state.carrier.sold.some((row) => (row[g] ?? 0) > 0)) n++;
  return n;
}

/** Goods somebody up the road buys that the town has in store or makes. */
function sellable(state: WorldState): number {
  const stock = townStock(state);
  const made = madeGoods(state);
  let n = 0;
  for (let g = 0; g < content.goods.length; g++) {
    const id = content.goods[g]!.id;
    if (!content.neighbors.some((x) => x.buys.some(([b]) => b === id))) continue;
    if ((stock[g] ?? 0) > 0 || made.includes(id)) n++;
  }
  return n;
}

export const hillFair: CardRule = {
  ask(state, def) {
    const target = Math.max(def.n.least!, Math.min(def.n.most!, soldLately(state) + def.n.more!));
    return sellable(state) > target ? { target, data: [] } : null;
  },
  hour(state, _ctx, u, _def, hour) {
    if (hour !== CARRIER_HOUR) return;
    const today = state.carrier.sold[state.carrier.sold.length - 1] ?? [];
    for (let g = 0; g < today.length; g++) if (today[g]! > 0 && !u.data.includes(g)) u.data.push(g);
    u.data.sort((a, b) => a - b);
    u.value = u.data.length;
  },
};
