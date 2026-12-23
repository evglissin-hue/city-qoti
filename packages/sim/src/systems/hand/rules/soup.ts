// A Season of Soup: one mouth in four is fed out of the pot (systems/residents/needs.ts), and what that
// saves goes down the river to Saltmarsh, ten at a time, from the card.
import type { WorldState } from '../../../contracts';
import { FOOD_GOODS } from '../../../state/zones';
import { availableInTown, takeFromTown } from '../../festivals/api';
import { shareOf } from '../measure';
import type { CardRule } from './rule';

function inStore(state: WorldState): number {
  let n = 0;
  for (const g of FOOD_GOODS) n += availableInTown(state, g);
  return n;
}

export const soup: CardRule = {
  ask(state, def) {
    const target = shareOf(state.residents.length, def.n.percent!, def.n.least!, def.n.most!);
    const tens = Math.round(target / def.n.step!) * def.n.step!;
    // A larder under a day has nothing to send anybody.
    return inStore(state) < state.residents.length ? null : { target: tens, data: [] };
  },
  give: {
    what: 'food',
    most(state, u, def) {
      const spare = inStore(state) - Math.ceil((def.n.keep! * state.residents.length) / 100);
      const step = def.n.step!;
      return Math.max(0, Math.floor(Math.min(spare, u.target - u.value) / step) * step);
    },
    take(state, _ctx, u, _def, n) {
      let left = n;
      // The most plentiful first, so the pot keeps its variety.
      while (left > 0) {
        let good = -1;
        let most = 0;
        for (const g of FOOD_GOODS) {
          const have = availableInTown(state, g);
          if (have > most) {
            most = have;
            good = g;
          }
        }
        if (good < 0) break;
        const got = takeFromTown(state, good, Math.min(left, Math.max(1, Math.ceil(most / 2))));
        if (got <= 0) break;
        state.economy.today.consumed[good]! += got;
        state.economy.season.consumed[good]! += got;
        left -= got;
      }
      u.value += n - left;
    },
  },
};
