// A Dry Summer: no rain at all, and three wells with company on the same evening.
import type { Place, WorldState } from '../../../contracts';
import { keepDry } from '../../weather';
import { crowdAt, crowdOf, openPlaces } from '../measure';
import { bestEvening, bestFull, fullPlaces } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;

function wells(state: WorldState): Place[] {
  return openPlaces(state).filter((p) => p.hosts?.includes('well'));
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
    const full = wells(state).filter((p) => crowdAt(state, p.id) >= u.data[FOLK]!);
    if (full.length > u.value) u.places = full.map((p) => p.id);
  },
  count: (state, u) => bestEvening(state, u, () => fullPlaces(state, wells(state), u.data[FOLK]!)),
  words: (_state, u) => [['folk', String(u.data[FOLK])]],
  spots: (_state, u) => u.places ?? [],
};
