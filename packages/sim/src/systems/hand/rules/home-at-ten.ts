// Home at Ten: evenings run an hour later, and three places are full on one of them.
import { content } from '@qoti/content';
import { crowdOf, openPlaces } from '../measure';
import { bestEvening, bestFull, fullPlaces } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;

export const homeAtTen: CardRule = {
  ask(state, def) {
    const folk = crowdOf(state, def.n.percent!, def.n.least!, def.n.most!);
    const has = bestFull(state, openPlaces(state), folk);
    if (has < 1) return null;
    return { target: Math.max(def.n.places!, has + def.n.more!), data: [folk] };
  },
  count: (state, u) => bestEvening(state, u, () => fullPlaces(state, openPlaces(state), u.data[FOLK]!)),
  words: (_state, u) => [
    ['folk', String(u.data[FOLK])],
    ['step', String(content.places.nextStopRadius)],
  ],
};
