// Home at Ten: evenings run an hour later, and three places are full on one of them.
import { content } from '@qoti/content';
import { companies, crowdOf } from '../measure';
import { bestEvening, bestFull, full } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;

export const homeAtTen: CardRule = {
  ask(state, def) {
    const folk = crowdOf(state, def.n.percent!, def.n.least!, def.n.most!);
    const has = bestFull(state, companies(state), folk);
    if (has < 1) return null;
    // An hour more fills half as many places again by itself, and in a small town a handful more than that:
    // what is asked is more than either.
    const target = Math.max(def.n.places!, Math.ceil((has * def.n.more!) / 100) + 1, has + def.n.over!);
    return { target, data: [folk] };
  },
  count: (state, u) => bestEvening(state, u, () => full(state, companies(state), u.data[FOLK]!)),
  words: (_state, u) => [
    ['folk', String(u.data[FOLK])],
    ['step', String(content.places.nextStopRadius)],
  ],
};
