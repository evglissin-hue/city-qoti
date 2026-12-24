// Somebody Saw Something: the one place nobody goes is shunned harder still, until enough folk sit up
// with whatever it is. If the place is taken down, it moves to the next most lonely.
import type { Place, PlaceId, WorldState } from '../../../contracts';
import { content } from '@qoti/content';
import {
  crowdOf,
  crowdRound,
  homesWithin,
  livedIn,
  openPlaces,
  placeName,
  placeOf,
  roomWithin,
  usualCrowd,
  withSeats,
} from '../measure';
import { bestEvening, drawAt } from './crowd';
import type { CardRule } from './rule';

/** Steps from it that a seat would still be by it. */
const HANDY = 3;

/**
 * The place with the fewest visitors over the last few evenings, near enough to homes that it need not be, and
 * with room by it for something to be done about it. Of several that nobody goes to, the one in the middle of
 * most homes: that is the one folk talk about, and the one that would fill if they stopped.
 */
function lonely(state: WorldState, homes: number, not?: PlaceId): Place | undefined {
  let best: Place | undefined;
  let least = Infinity;
  let most = 0;
  const open = openPlaces(state);
  const doors = livedIn(state);
  for (const p of open) {
    if (p.id === not || p.id.startsWith('ice:') || p.seats - p.childSeats < 1) continue;
    const near = homesWithin(state, p.tile, content.places.radius, doors);
    if (near < homes) continue;
    const n = usualCrowd(state, p, open);
    if ((n < least || (n === least && near > most)) && roomWithin(state, 'bench', p.tile, HANDY)) {
      least = n;
      most = near;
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
  count: (state, u) => bestEvening(state, u, () => crowdRound(state, placeOf(state, u.place))),
  live: true,
  // Nobody is afraid of it once it has been sat with.
  bends(state, u, def) {
    const place = u.value >= u.target ? undefined : placeOf(state, u.place);
    return place ? drawAt(withSeats(state, place), def.n.shun!) : [];
  },
  words: (state, u) => [['place', placeName(state, u.place)]],
  spots: (_state, u) => (u.place ? [u.place] : []),
};
