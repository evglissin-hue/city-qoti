// The Long Story: told wherever most folk are in the warm on its first evening, a chapter an evening, to
// a full room; one thin house and it starts again. A storm keeps everybody in, the teller too, and
// nothing is lost by it.
import type { Place, WorldState } from '../../../contracts';
import { eveningWeather } from '../../residents/round';
import { crowdAt, placeName, placeOf } from '../measure';
import { bestVisits, drawAt, EVENING_OVER, warmPlaces } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;

/** The warm place with the most folk this evening, if it has enough. */
function fullest(state: WorldState, folk: number): Place | undefined {
  let best: Place | undefined;
  let most = folk - 1;
  for (const p of warmPlaces(state)) {
    const n = crowdAt(state, p.id);
    if (n > most) {
      most = n;
      best = p;
    }
  }
  return best;
}

export const longStory: CardRule = {
  ask(state, def) {
    let most = 0;
    for (const p of warmPlaces(state)) most = Math.max(most, bestVisits(state, [p]));
    // A room that has held as many of an evening, or the town has nowhere to be told anything.
    if (most < def.n.least!) return null;
    const folk = Math.max(def.n.least!, Math.min(def.n.most!, Math.round((most * def.n.percent!) / 100)));
    return { target: def.n.evenings!, data: [folk] };
  },
  hour(state, _ctx, u, _def, hour) {
    if (hour !== EVENING_OVER || u.value >= u.target || eveningWeather(state) === 'storm') return;
    const folk = u.data[FOLK]!;
    if (u.place && placeOf(state, u.place) && crowdAt(state, u.place) >= folk) {
      u.value += 1;
      return;
    }
    // A thin house, or the first evening of it: it begins wherever most of them are tonight.
    const room = fullest(state, folk);
    u.value = room ? 1 : 0;
    if (room) u.place = room.id;
    else delete u.place;
  },
  bends(state, u, def) {
    const room = placeOf(state, u.place);
    return room && u.value > 0 ? drawAt([room], def.n.draw! + def.n.more! * (u.value - 1)) : [];
  },
  words: (state, u) => [
    ['folk', String(u.data[FOLK])],
    ['place', u.place ? placeName(state, u.place) : 'wherever most folk are in the warm'],
  ],
  spots: (_state, u) => (u.place ? [u.place] : []),
};
