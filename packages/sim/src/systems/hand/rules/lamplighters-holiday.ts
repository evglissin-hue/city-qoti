// The Lamplighter's Holiday: only the lamps by somebody's door are lit, and folk go where there is a
// light. Which lamps are whose is asked by the settling (systems/supplies/settle.ts) through `nobodysLamp`.
import type { WorldState } from '../../../contracts';
import { companies, type Company, crowdOf } from '../measure';
import { lampsOfTown } from '../lamps';
import { bestEvening, bestFull, full } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;

/** Everywhere with a lamp lit at it now. */
function lit(state: WorldState): Company[] {
  return companies(state).filter((c) => c.all.some((p) => p.parts.lit > 0));
}

export const lamplightersHoliday: CardRule = {
  ask(state, def) {
    const folk = crowdOf(state, def.n.percent!, def.n.least!, def.n.most!);
    // Something for the town to lose: a card about the dark wants lamps that will go out. And something to
    // keep: where there was not a candle for the lamps by the doors last night, there is none tonight.
    const lamps = lampsOfTown(state, def.n.near!);
    if (lamps.away < 3 || lamps.lit < def.n.places!) return null;
    const has = bestFull(state, companies(state), folk);
    // Every one of them has to have its lamp by a door now: some of what it had is as much as a town can keep lit.
    return { target: Math.max(def.n.places!, Math.ceil((has * def.n.keep!) / 100)), data: [folk] };
  },
  count: (state, u) => bestEvening(state, u, () => full(state, lit(state), u.data[FOLK]!)),
  words: (state, u, def) => [
    ['folk', String(u.data[FOLK])],
    ['near', String(def.n.near)],
    ['dark', String(lampsOfTown(state, def.n.near!).away)],
  ],
};
