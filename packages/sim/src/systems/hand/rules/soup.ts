// A Season of Soup: one mouth in four is fed out of the pot (systems/residents/needs.ts), and what that
// saves goes down the river to Saltmarsh, ten at a time, from the card.
import { foodInStore, foodToSpare, takeFood } from '../larder';
import { shareOf } from '../measure';
import type { CardRule } from './rule';

export const soup: CardRule = {
  ask(state, def) {
    const target = shareOf(state.residents.length, def.n.percent!, def.n.least!, def.n.most!);
    const tens = Math.round(target / def.n.step!) * def.n.step!;
    // A larder under a day has nothing to send anybody.
    return foodInStore(state) < state.residents.length ? null : { target: tens, data: [] };
  },
  give: {
    what: 'food',
    most(state, u, def) {
      const step = def.n.step!;
      return Math.max(
        0,
        Math.floor(Math.min(foodToSpare(state, def.n.keep!), u.target - u.value) / step) * step,
      );
    },
    take(state, _ctx, u, _def, n) {
      u.value += takeFood(state, n);
    },
  },
};
