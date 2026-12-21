// The guests' evening (docs/build/i4-wave-notes.md, Ruling 38). At the planning hour, after every
// resident has planned, each guest plans one to three stops, an hour each, on the room the residents'
// plans leave: scored as residents score a place (its draw, the walk from where they are, a whim),
// but a place with no room left is never crowded into. Their own inn's common room needs no reason to
// go: it is downstairs, so on a wet night, or in a town with little else, a guest still has an evening
// (and the inn's own jug a customer). Guests are counted apart from the town's own
// folk at every step: they read `plannedCounts` and never write it, so no resident's plan, seat or
// tally moves for them. The stops are saved on the guest's row, so a seat joining mid-evening reads
// the same plan.
//
// Determinism: guests plan in id order; the whim is a hash of the guest, the place and the day; no
// RNG stream is drawn. Distance is Manhattan, as the residents' plan measures.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Guest, Place, PlaceId, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { dayIndex } from '../economy/time';
import { mix } from '../growth/desirability';
import { doorTile } from '../movement/api';
import { placeDraw, placesNear } from '../places/api';
import { signsOut } from '../residents/evening';
import { eveningWeather, plannedCounts } from '../residents/round';

const T = content.tourism;
const P = content.places;

/** The first and last hours of day a guest sets off for a stop: from the planning hour, home by the round's end. */
export function stopHours(): [first: number, last: number] {
  return [T.planHour, Math.min(P.homeHour, T.planHour + T.stopsMax) - 1];
}

/** True on an evening guests keep to the inn: a storm, a raid's signs out (the stranger walks alone), a raid on. */
export function guestsStayIn(state: WorldState): boolean {
  return eveningWeather(state) === 'storm' || signsOut(state) || state.raid !== null;
}

function manhattan(a: number, b: number): number {
  const S = MAP_SIZE;
  const ax = a % S;
  const bx = b % S;
  return Math.abs(ax - bx) + Math.abs((a - ax) / S - (b - bx) / S);
}

/** A place a guest of one inn may stop at, with what the residents' plans leave of it. */
interface Candidate {
  place: Place;
  /** Its draw now, in hundredths. */
  draw: number;
  /** Room left by the residents' plans and the guests planned so far, by hour from the first. */
  room: Int32Array;
  /** The inn's own common room: worth it to its guests whatever it scores. */
  own: boolean;
}

/** Places a guest may go to: nobody's porch, not the festival (it keeps its own guests), room for grown-ups, shelter in the rain. */
function open(place: Place, rainy: boolean): boolean {
  if (place.household !== undefined) return false;
  if (place.id.startsWith('festival:')) return false;
  if (rainy && !place.sheltered) return false;
  return place.seats - place.childSeats + place.standing > 0;
}

/** The places in reach of an inn's door with room at some hour of the evening, in id order. */
function candidatesFor(
  state: WorldState,
  inn: number,
  door: number,
  rainy: boolean,
  counts: ReadonlyMap<PlaceId, Int32Array>,
  first: number,
  last: number,
): Candidate[] {
  const out: Candidate[] = [];
  const hours = last - first + 1;
  const own = `host:${inn}`;
  for (const place of placesNear(state, door, P.radius)) {
    if (!open(place, rainy)) continue;
    const planned = counts.get(place.id);
    const all = place.seats - place.childSeats + place.standing;
    const room = new Int32Array(hours);
    let any = false;
    for (let k = 0; k < hours; k++) {
      const left = all - (planned?.[first + k] ?? 0);
      if (left > 0) {
        room[k] = left;
        any = true;
      }
    }
    if (any) out.push({ place, draw: placeDraw(state, place) * 100, room, own: place.id === own });
  }
  return out;
}

/** A guest's whim for a place tonight, in hundredths (a hash, never the stream). */
function whim(g: Guest, place: Place, day: number): number {
  return ((mix(mix(g.id, place.tile), day) % (2 * P.whim + 1)) - P.whim) * 100;
}

/**
 * Plans tonight's stops for every guest and saves them on the rows. On an evening guests keep to
 * the inn, and for a guest with nowhere worth the walk, the stops are empty.
 */
export function planGuests(state: WorldState): void {
  const guests = state.tourism.guests;
  if (guests.length === 0) return;
  for (const g of guests) if (g.stops.length > 0) g.stops = [];
  const [first, last] = stopHours();
  if (last < first || guestsStayIn(state)) return;
  const rainy = eveningWeather(state) === 'rain';
  const counts = plannedCounts(state);
  const day = dayIndex(state.tick);
  const least = P.minScore * 100;
  // One list of candidates an inn, shared by its guests: each stop planned takes from its room.
  const byInn = new Map<number, { door: number; list: Candidate[] } | null>();
  for (const g of guests) {
    let inn = byInn.get(g.inn);
    if (inn === undefined) {
      const b = findById(state.buildings, g.inn);
      const door = b ? doorTile(b) : -1;
      inn = door < 0 ? null : { door, list: candidatesFor(state, g.inn, door, rainy, counts, first, last) };
      byInn.set(g.inn, inn);
    }
    if (!inn || inn.list.length === 0) continue;
    const want = 1 + (mix(mix(g.id, day), 7) % Math.max(1, T.stopsMax));
    const stops: Guest['stops'] = [];
    const chosen: Candidate[] = [];
    let from = inn.door;
    for (let hour = first; hour <= last && stops.length < want; hour++) {
      const k = hour - first;
      let best: Candidate | null = null;
      let bestScore = 0;
      for (const c of inn.list) {
        if (c.room[k]! <= 0 || chosen.includes(c)) continue;
        const walk = manhattan(from, c.place.tile);
        if (stops.length > 0 && walk > P.nextStopRadius) continue;
        const score = c.draw - walk * P.distanceHundredths + whim(g, c.place, day);
        if (score < least && !c.own) continue;
        // The list is in id order, so of equal scores the lower id stays.
        if (!best || score > bestScore) {
          best = c;
          bestScore = score;
        }
      }
      if (!best) continue;
      best.room[k]! -= 1;
      chosen.push(best);
      stops.push([best.place.id, hour]);
      from = best.place.tile;
    }
    g.stops = stops;
  }
}
