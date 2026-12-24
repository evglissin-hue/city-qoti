// The Goose Is Mayor: every morning it sits down somewhere of its own choosing, and holds an audience
// there that evening if enough folk come, there or to the seats round it.
import type { WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { dayIndex } from '../../economy/time';
import { crowdOf, crowdRound, modestPlaces, placeName, placeOf, withSeats } from '../measure';
import { countEvening, drawAt } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;
const HELD = 1;
/** The hour it gets up and goes and sits somewhere else. */
const MOVES = 6;

/** Where it sits down on a morning: nowhere half so many go by themselves, and not where it was. */
function sits(state: WorldState, homes: number, folk: number, not?: string): string | undefined {
  const list = modestPlaces(state, homes, folk / 2, not ? [not] : []);
  return list[roll(state, 'goose', list.length, dayIndex(state.tick))]?.id;
}

export const goose: CardRule = {
  ask(state, def) {
    const folk = crowdOf(state, def.n.percent!, def.n.least!, def.n.most!);
    if (modestPlaces(state, def.n.homes!, folk / 2).length < 4) return null;
    const place = sits(state, def.n.homes!, folk);
    return place ? { target: def.n.audiences!, data: [folk, -1], place } : null;
  },
  hour(state, _ctx, u, def, hour) {
    if (hour === MOVES || !placeOf(state, u.place)) {
      const next = sits(state, def.n.homes!, u.data[FOLK]!, u.place);
      if (next) u.place = next;
    }
    countEvening(state, u, HELD, crowdRound(state, placeOf(state, u.place)) >= u.data[FOLK]!);
  },
  bends(state, u, def) {
    const place = placeOf(state, u.place);
    return place ? drawAt(withSeats(state, place), def.n.draw!) : [];
  },
  words: (state, u) => [
    ['folk', String(u.data[FOLK])],
    ['place', placeName(state, u.place)],
  ],
};
