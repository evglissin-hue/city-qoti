// How the cards about an evening count one. A crowd is read while the evening is on, so a count moves as
// folk arrive, and is held once the evening is over: "the best evening yet" never falls, and an evening
// that does what is asked is counted once, the hour it does.
import type { TownEffect } from '@qoti/content';
import type { Place, PlaceId, Undertaken, WorldState } from '../../../contracts';
import { PLACE_EVENINGS } from '../../../constants';
import { placeState } from '../../../state/evenings';
import { dayIndex } from '../../economy/time';
import { crowdAt, eveningIsOn, openPlaces } from '../measure';

/** The hour an evening is over for good: folk are home, on a festival night too. */
export const EVENING_OVER = 22;

/** The best evening yet: what this one comes to so far, when it beats the best before it. */
export function bestEvening(state: WorldState, u: Undertaken, now: () => number): number {
  return eveningIsOn(state) ? Math.max(u.value, now()) : u.value;
}

/** Of these places, how many have had `folk` visitors this evening. */
export function fullPlaces(state: WorldState, places: readonly Place[], folk: number): number {
  let n = 0;
  for (const p of places) if (crowdAt(state, p.id) >= folk) n++;
  return n;
}

/** The visits all of these places have had this evening. */
export function visitsTo(state: WorldState, places: readonly Place[]): number {
  let n = 0;
  for (const p of places) n += crowdAt(state, p.id);
  return n;
}

/** The most visits these places had between them on one of the last few evenings (what a town does by itself). */
export function bestVisits(state: WorldState, places: readonly Place[]): number {
  let best = 0;
  for (let back = 1; back <= PLACE_EVENINGS; back++) {
    let n = 0;
    for (const p of places) n += visitsBack(state, p.id, back);
    if (n > best) best = n;
  }
  return best;
}

/** The most of these places that had `folk` visitors on one of the last few evenings. */
export function bestFull(state: WorldState, places: readonly Place[], folk: number): number {
  let best = 0;
  for (let back = 1; back <= PLACE_EVENINGS; back++) {
    let n = 0;
    for (const p of places) if (visitsBack(state, p.id, back) >= folk) n++;
    if (n > best) best = n;
  }
  return best;
}

/** A place's visitors `back` evenings ago: 1 is the last one it has counted. */
function visitsBack(state: WorldState, id: PlaceId, back: number): number {
  const row = placeState(state, id);
  return row ? (row.visitors[row.visitors.length - back] ?? 0) : 0;
}

/**
 * Counts this evening once if it does what is asked: `u.data[at]` holds the day it was last counted.
 * True the moment it is.
 */
export function countEvening(state: WorldState, u: Undertaken, at: number, done: boolean): boolean {
  const today = dayIndex(state.tick);
  if (!done || !eveningIsOn(state) || u.data[at] === today) return false;
  u.data[at] = today;
  u.value += 1;
  return true;
}

/** Points of draw at each of these places, and nowhere else. */
export function drawAt(places: readonly Place[], n: number): TownEffect[] {
  return places.map((p): TownEffect => ({ key: 'draw', n, where: { tile: p.tile } }));
}

/** Places with a roof or a fire, where winter and rain spare whoever sits there (not the ice). */
export function warmPlaces(state: WorldState): Place[] {
  return openPlaces(state).filter((p) => (p.sheltered || p.warm) && !p.id.startsWith('ice:'));
}

/** Places by the water. */
export function wetPlaces(state: WorldState): Place[] {
  return openPlaces(state).filter((p) => p.parts.water > 0 && !p.id.startsWith('ice:'));
}

/** How many grown-ups the places hold at once, sitting or standing. */
export function roomIn(places: readonly Place[]): number {
  let n = 0;
  for (const p of places) n += p.seats - p.childSeats + p.standing;
  return n;
}
