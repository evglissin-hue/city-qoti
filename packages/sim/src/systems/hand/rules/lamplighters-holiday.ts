// The Lamplighter's Holiday: only the lamps by somebody's door are lit, and folk go where there is a
// light. Which lamps are whose is asked by the settling (systems/supplies/settle.ts) through `nobodysLamp`.
import type { Place, WorldState } from '../../../contracts';
import { crowdAt, crowdOf, openPlaces } from '../measure';
import { lampsAway } from '../lamps';
import { bestEvening, bestFull } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;

/** Places with a lamp lit at them now. */
function lit(state: WorldState): Place[] {
  return openPlaces(state).filter((p) => p.parts.lit > 0);
}

export const lamplightersHoliday: CardRule = {
  ask(state, def) {
    const folk = crowdOf(state, def.n.percent!, def.n.least!, def.n.most!);
    // Something for the town to lose: a card about the dark wants lamps that will go out.
    if (lampsAway(state, def.n.near!) < 3) return null;
    const has = bestFull(state, openPlaces(state), folk);
    return { target: Math.max(def.n.places!, has), data: [folk] };
  },
  count: (state, u) =>
    bestEvening(state, u, () => lit(state).filter((p) => crowdAt(state, p.id) >= u.data[FOLK]!).length),
  words: (state, u, def) => [
    ['folk', String(u.data[FOLK])],
    ['near', String(def.n.near)],
    ['dark', String(lampsAway(state, def.n.near!))],
  ],
};
