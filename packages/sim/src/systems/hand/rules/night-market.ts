// The Night Market: one evening's takings across every counter.
import { PENNIES_PER_COIN } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { bestEvening } from './crowd';
import type { CardRule } from './rule';

/** The best evening's takings of the last few, coins. */
function bestTakings(state: WorldState): number {
  let best = state.evenings.tonight.takings;
  for (const t of state.evenings.history) if (t.takings > best) best = t.takings;
  return Math.floor(best / PENNIES_PER_COIN);
}

export const nightMarket: CardRule = {
  ask(state, def) {
    const has = bestTakings(state);
    if (has < 5) return null;
    return { target: Math.max(def.n.least!, Math.round((has * def.n.percent!) / 100)), data: [] };
  },
  count: (state, u) =>
    bestEvening(state, u, () => Math.floor(state.evenings.tonight.takings / PENNIES_PER_COIN)),
};
