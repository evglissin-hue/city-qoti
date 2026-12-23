// A Dry Summer: no rain at all, and three wells with company on the same evening, at the well or on the
// seats round it.
import type { WorldState } from '../../../contracts';
import { keepDry } from '../../weather';
import { type Company, crowdOf, openPlaces, withSeats } from '../measure';
import { bestEvening, bestFull, full, visitsTo } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;

function wells(state: WorldState): Company[] {
  return openPlaces(state)
    .filter((p) => p.hosts?.includes('well'))
    .map((place) => ({ place, all: withSeats(state, place) }));
}

export const drySummer: CardRule = {
  ask(state, def) {
    const folk = crowdOf(state, def.n.percent!, def.n.least!, def.n.most!);
    const at = wells(state);
    // Three to keep company, and not three that already have it.
    if (at.length < def.n.wells! || bestFull(state, at, folk) >= def.n.wells!) return null;
    return { target: def.n.wells!, data: [folk] };
  },
  begin: (state, ctx) => keepDry(state, ctx),
  hour(state, _ctx, u) {
    const merry = wells(state).filter((c) => visitsTo(state, c.all) >= u.data[FOLK]!);
    if (merry.length > u.value) u.places = merry.map((c) => c.place.id);
  },
  count: (state, u) => bestEvening(state, u, () => full(state, wells(state), u.data[FOLK]!)),
  words: (_state, u) => [['folk', String(u.data[FOLK])]],
  spots: (_state, u) => u.places ?? [],
};
