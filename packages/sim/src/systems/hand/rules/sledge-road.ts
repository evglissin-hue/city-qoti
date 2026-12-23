// The Sledge Road: the pass stays open while somebody is using it, and somebody has to: days with a sale.
import { CARRIER_HOUR } from '../../../constants';
import type { CardRule } from './rule';

export const sledgeRoad: CardRule = {
  ask: (_state, def) => ({ target: def.n.days!, data: [] }),
  hour(state, _ctx, u, _def, hour) {
    if (hour !== CARRIER_HOUR) return;
    const today = state.carrier.sold[state.carrier.sold.length - 1] ?? [];
    if (today.some((n) => n > 0)) u.value += 1;
  },
};
