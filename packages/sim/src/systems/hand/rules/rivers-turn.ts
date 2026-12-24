// The River's Turn: everybody is by the water, and on one evening more of them than ever.
import { crowdAt, goers, shareOf } from '../measure';
import { bestEvening, bestVisits, visitsTo, wetPlaces } from './crowd';
import type { CardRule } from './rule';

export const riversTurn: CardRule = {
  ask(state, def) {
    const wet = wetPlaces(state);
    if (wet.length === 0) return null;
    const has = bestVisits(state, wet);
    const want = shareOf(goers(state).length, def.n.percent!, def.n.least!, def.n.most!);
    return { target: Math.max(want, Math.round((has * (100 + def.n.gain!)) / 100)), data: [] };
  },
  hour(state, _ctx, u) {
    const wet = wetPlaces(state);
    if (visitsTo(state, wet) <= u.value) return;
    wet.sort((a, b) => crowdAt(state, b.id) - crowdAt(state, a.id) || (a.id < b.id ? -1 : 1));
    u.places = [wet[0]!.id];
  },
  count: (state, u) => bestEvening(state, u, () => visitsTo(state, wetPlaces(state))),
  spots: (_state, u) => u.places ?? [],
};
