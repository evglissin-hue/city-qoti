// Early Ice: the river freezes before the first evening, and anywhere on it is the place to be.
import type { Place, PlaceId, WorldState } from '../../../contracts';
import { isFrozen } from '../../seasons/api';
import { freeze } from '../../seasons';
import { findSkatingSpots } from '../../seasons/place';
import { crowdAt, goers, homeDoor, homesWithin, manhattan, openPlaces, shareOf } from '../measure';
import { bestEvening, drawAt, visitsTo } from './crowd';
import type { CardRule } from './rule';

/** The hour it will bear: before anybody plans their evening. */
const BEARS = 16;
/** How far folk walk to it, and how many homes must be that near for it to be a card for this town. */
const REACH = 12;

function ice(state: WorldState): Place[] {
  return openPlaces(state).filter((p) => p.id.startsWith('ice:'));
}

/** The ice does not remember. The bench nearest the busiest of it does. */
function bank(state: WorldState): PlaceId[] {
  const busiest = ice(state).sort((a, b) => crowdAt(state, b.id) - crowdAt(state, a.id))[0];
  if (!busiest) return [];
  const near = openPlaces(state)
    .filter((p) => p.seats > 0 && !p.id.startsWith('ice:'))
    .sort((a, b) => manhattan(a.tile, busiest.tile) - manhattan(b.tile, busiest.tile))[0];
  return near ? [near.id] : [];
}

export const earlyIce: CardRule = {
  ask(state, def) {
    const spots = isFrozen(state) ? ice(state).map((p) => p.tile) : findSkatingSpots(state);
    if (!spots.some((tile) => homesWithin(state, tile, REACH) >= def.n.homes!)) return null;
    // A share of those who live near enough to go, however many live up the hill.
    const near = goers(state).filter((r) => {
      const door = homeDoor(state, r);
      return door >= 0 && spots.some((tile) => manhattan(tile, door) <= REACH);
    });
    return { target: shareOf(near.length, def.n.percent!, def.n.least!, def.n.most!), data: [] };
  },
  hour(state, ctx, u, _def, hour) {
    if (hour >= BEARS && !isFrozen(state)) freeze(state, ctx);
    if (visitsTo(state, ice(state)) > u.value) u.places = bank(state);
  },
  count: (state, u) => bestEvening(state, u, () => visitsTo(state, ice(state))),
  bends: (state, _u, def) => drawAt(ice(state), def.n.draw!),
  spots: (_state, u) => u.places ?? [],
};
