// One Pudding Between Us: it stands somewhere new every evening, and whoever stops there has a stir of it.
// How many different people have is the count.
import { RoundFlags } from '../../../constants';
import type { EntityId, Place, PlaceId, Undertaken, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { dayIndex } from '../../economy/time';
import { eveningIsOn, goers, modestPlaces, placeName, placeOf, shareOf, withSeats } from '../measure';
import { drawAt } from './crowd';
import type { CardRule } from './rule';

/** The hour it is carried on. */
const MOVES = 6;

/** Where it goes next: in the warm if there is anywhere it has not been. */
function next(state: WorldState, homes: number, few: number, been: readonly PlaceId[]): PlaceId | undefined {
  const all = modestPlaces(state, homes, few);
  const fresh = all.filter((p) => !been.includes(p.id));
  const list = fresh.length > 0 ? fresh : all;
  const warm = list.filter((p) => p.warm || p.sheltered);
  const from = warm.length > 0 ? warm : list;
  return from[roll(state, 'pudding', from.length, dayIndex(state.tick))]?.id;
}

function carry(state: WorldState, u: Undertaken, homes: number, few: number): void {
  const place = next(state, homes, few, u.places ?? []);
  if (!place) return;
  u.place = place;
  u.places = [...(u.places ?? []), place];
}

/** Everybody who has stopped where it stands this evening, or on a seat by it. */
function stirred(state: WorldState, place: Place): EntityId[] {
  const today = dayIndex(state.tick);
  const here = new Set(withSeats(state, place).map((p) => p.id));
  const out: EntityId[] = [];
  for (const r of state.residents) {
    if (r.roundDay !== today || !r.round) continue;
    if (r.round.some((s) => here.has(s.place) && s.flags & RoundFlags.arrived)) out.push(r.id);
  }
  return out;
}

export const onePudding: CardRule = {
  ask(state, def) {
    if (modestPlaces(state, def.n.homes!, def.n.few!).length < 4) return null;
    const place = next(state, def.n.homes!, def.n.few!, []);
    if (!place) return null;
    return {
      target: shareOf(goers(state).length, def.n.percent!, def.n.least!),
      data: [],
      place,
      places: [place],
      who: [],
    };
  },
  hour(state, _ctx, u, def, hour) {
    if (hour === MOVES || !placeOf(state, u.place)) carry(state, u, def.n.homes!, def.n.few!);
    const place = placeOf(state, u.place);
    if (!place || !eveningIsOn(state)) return;
    const who = new Set(u.who);
    for (const id of stirred(state, place)) who.add(id);
    u.who = [...who].sort((a, b) => a - b);
    u.value = u.who.length;
  },
  bends(state, u, def) {
    const place = placeOf(state, u.place);
    return place ? drawAt(withSeats(state, place), def.n.draw!) : [];
  },
  words: (state, u) => [['place', placeName(state, u.place)]],
};
