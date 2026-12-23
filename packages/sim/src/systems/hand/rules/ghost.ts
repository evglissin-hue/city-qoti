// Somebody Saw Something: the one place nobody goes is shunned harder still, until enough folk sit up
// with whatever it is. If the place is taken down, it moves to the next most lonely.
import type { Place, PlaceId, WorldState } from '../../../contracts';
import { content } from '@qoti/content';
import { placeState } from '../../../state/evenings';
import { crowdAt, crowdOf, homesWithin, openPlaces, placeName, placeOf } from '../measure';
import { bestEvening, drawAt } from './crowd';
import type { CardRule } from './rule';

/** The place with the fewest visitors over the last few evenings, near enough to homes that it need not be. */
function lonely(state: WorldState, homes: number, not?: PlaceId): Place | undefined {
  let best: Place | undefined;
  let least = Infinity;
  for (const p of openPlaces(state)) {
    if (p.id === not || p.id.startsWith('ice:') || p.seats - p.childSeats < 1) continue;
    if (homesWithin(state, p.tile, content.places.radius) < homes) continue;
    let n = 0;
    for (const v of placeState(state, p.id)?.visitors ?? []) n += v;
    if (n < least) {
      least = n;
      best = p;
    }
  }
  return best;
}

export const ghost: CardRule = {
  ask(state, def) {
    const folk = crowdOf(state, def.n.percent!, def.n.least!, def.n.most!);
    const place = lonely(state, def.n.homes!);
    return place ? { target: folk, data: [], place: place.id } : null;
  },
  hour(state, _ctx, u, def) {
    if (placeOf(state, u.place) || u.value >= u.target) return;
    const next = lonely(state, def.n.homes!, u.place);
    if (next) u.place = next.id;
  },
  count: (state, u) => bestEvening(state, u, () => (u.place ? crowdAt(state, u.place) : 0)),
  live: true,
  // Nobody is afraid of it once it has been sat with.
  bends(state, u, def) {
    const place = u.value >= u.target ? undefined : placeOf(state, u.place);
    return place ? drawAt([place], def.n.shun!) : [];
  },
  words: (state, u) => [['place', placeName(state, u.place)]],
  spots: (_state, u) => (u.place ? [u.place] : []),
};
