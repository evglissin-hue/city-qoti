// The guests' evening (docs/build/i4-wave-notes.md, Ruling 38). At the planning hour, after the
// residents' planning hour (those who keep long hours plan an hour later still, on the residents'
// counts alone, and take their seats as ever), each guest plans one to three stops, an hour each, on
// the room the residents' plans leave: scored as residents score a place (its draw, the walk from where
// they are, a whim), but a place with no room left is never crowded into. Their own inn's common room
// needs no reason to go: it is downstairs, so on a wet night, or in a town with little else, a guest
// still has an evening (and the inn's own jug a customer). Guests are counted apart from the town's own
// folk at every step: they read the residents' saved rounds and never write them, so no resident's
// plan, seat or tally moves for them. The stops are saved on the guest's row, so a seat joining
// mid-evening reads the same plan.
//
// The room the residents left is what `plannedCounts` (residents/round.ts) counts, taken here only for
// the places in reach of an inn (`residentsPlanned`): counting a whole City's plans afresh cost more
// than the guests' budget by itself, and almost none of those plans are near the inn.
//
// Determinism: guests plan in id order; the whim is a hash of the guest, the place and the day; no RNG
// stream is drawn. Distance is Manhattan, as the residents' plan measures.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Building, Guest, Place, PlaceId, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { dayIndex } from '../economy/time';
import { mix } from '../growth/desirability';
import { doorTile } from '../movement/api';
import { walkGrid } from '../movement/grid';
import { hostsHere, placePull, placesNear } from '../places/api';
import { signsOut } from '../residents/evening';
import { approachTile, eveningWeather } from '../residents/round';
import { HOUR } from '../residents/time';

const T = content.tourism;
const P = content.places;
const S = MAP_SIZE;

/** The hours a guest may set off for a stop: from the planning hour, home by the round's end. */
export function stopHours(): [first: number, last: number] {
  return [T.planHour, Math.min(P.homeHour, T.planHour + T.stopsMax) - 1];
}

/** True on an evening guests keep to the inn: a storm, a raid's signs out (the stranger is about), a raid. */
export function guestsStayIn(state: WorldState): boolean {
  return eveningWeather(state) === 'storm' || signsOut(state) || state.raid !== null;
}

function manhattan(a: number, b: number): number {
  const ax = a % S;
  const bx = b % S;
  return Math.abs(ax - bx) + Math.abs((a - ax) / S - (b - bx) / S);
}

/**
 * A place a guest may stop at, with what the residents' plans leave of it (one for a place, shared by
 * every inn in reach of it).
 */
interface Candidate {
  place: Place;
  /** Its draw now, in hundredths. */
  draw: number;
  /** Room left by the residents' plans and the guests planned so far, by hour from the first. */
  room: Int32Array;
}

/**
 * Places a guest may go to: nobody's porch, not the festival (it keeps its own guests), room for
 * grown-ups, shelter in the rain.
 */
function open(place: Place, rainy: boolean): boolean {
  if (place.household !== undefined) return false;
  if (place.id.startsWith('festival:')) return false;
  if (rainy && !place.sheltered) return false;
  return place.seats - place.childSeats + place.standing > 0;
}

/**
 * Tiles a resident's stop at a candidate place may be on (the place's anchor, the tiles round it and
 * its own tiles: everywhere `approachTile` can send them), marked while the residents' plans are
 * counted and cleared after. A scratch layer, never read outside `residentsPlanned`.
 */
const nearCandidate = new Uint8Array(S * S);

function markTiles(place: Place, marked: number[]): void {
  const x = place.tile % S;
  const z = (place.tile - x) / S;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
      const t = nz * S + nx;
      if (!nearCandidate[t]) {
        nearCandidate[t] = 1;
        marked.push(t);
      }
    }
  }
  for (const t of place.tiles) {
    if (!nearCandidate[t]) {
      nearCandidate[t] = 1;
      marked.push(t);
    }
  }
}

/**
 * Takes the residents' plans off the candidates' room: every stop of today's saved rounds at a
 * candidate place, by the hour it is planned for, as `plannedCounts` counts them (a shop or a visit is
 * no stop at a place). Only stops on a tile where a candidate can be approached are looked up, so a
 * City's plans elsewhere cost a glance each.
 */
function residentsPlanned(
  state: WorldState,
  byPlace: ReadonlyMap<PlaceId, Candidate>,
  first: number,
  last: number,
): void {
  const marked: number[] = [];
  for (const c of byPlace.values()) markTiles(c.place, marked);
  const day = dayIndex(state.tick);
  const residents = state.residents;
  for (let i = 0; i < residents.length; i++) {
    const r = residents[i]!;
    if (r.roundDay !== day) continue;
    const round = r.round;
    if (!round) continue;
    for (let k = 0; k < round.length; k++) {
      const s = round[k]!;
      if (!nearCandidate[s.tile] || s.kind === 'shop' || s.kind === 'visit') continue;
      const hour = Math.max(0, Math.min(23, Math.floor((s.at ?? 0) / HOUR)));
      if (hour < first || hour > last) continue;
      const c = byPlace.get(s.place);
      if (c) c.room[hour - first]! -= 1;
    }
  }
  for (const t of marked) nearCandidate[t] = 0;
}

/** A guest's whim for a place tonight, in hundredths (a hash, never the stream). */
function whim(g: Guest, place: Place, day: number): number {
  return ((mix(mix(g.id, place.tile), day) % (2 * P.whim + 1)) - P.whim) * 100;
}

/**
 * The room the residents' plans leave tonight at the places in reach of the inns with guests, by
 * place: [hour, room] for each hour of the guests' evening with any left. What `planGuests` plans
 * on; tests hold it against `plannedCounts`.
 */
export function roomLeft(state: WorldState): Map<PlaceId, [hour: number, room: number][]> {
  const [first, last] = stopHours();
  const { byPlace } = candidates(state, eveningWeather(state) === 'rain', first, last);
  const out = new Map<PlaceId, [number, number][]>();
  for (const c of byPlace.values()) {
    const hours: [number, number][] = [];
    for (let k = 0; k < c.room.length; k++) if (c.room[k]! > 0) hours.push([first + k, c.room[k]!]);
    if (hours.length > 0) out.set(c.place.id, hours);
  }
  return out;
}

interface Candidates {
  /** Every candidate, by place. */
  byPlace: Map<PlaceId, Candidate>;
  /** By inn with guests: the inn, its door and the candidates in reach of it, in id order (null: it is gone). */
  byInn: Map<number, { inn: Building; door: number; list: Candidate[] } | null>;
}

/** The places in reach of each inn with guests, with the room the residents' plans leave of them. */
function candidates(state: WorldState, rainy: boolean, first: number, last: number): Candidates {
  const hours = Math.max(0, last - first + 1);
  const byPlace = new Map<PlaceId, Candidate>();
  const byInn: Candidates['byInn'] = new Map();
  const cost = walkGrid(state).cost;
  for (const g of state.tourism.guests) {
    if (byInn.has(g.inn)) continue;
    const b = findById(state.buildings, g.inn);
    if (!b) {
      byInn.set(g.inn, null);
      continue;
    }
    const door = doorTile(b);
    const list: Candidate[] = [];
    for (const place of placesNear(state, door, P.radius)) {
      if (!open(place, rainy)) continue;
      let c = byPlace.get(place.id);
      if (!c) {
        // Somewhere to stand at it, as the residents' plan asks.
        if (approachTile(state, place, cost) < 0) continue;
        const room = new Int32Array(hours).fill(place.seats - place.childSeats + place.standing);
        c = { place, draw: placePull(state, place) * 100, room };
        byPlace.set(place.id, c);
      }
      list.push(c);
    }
    byInn.set(g.inn, { inn: b, door, list });
  }
  if (byPlace.size > 0) residentsPlanned(state, byPlace, first, last);
  return { byPlace, byInn };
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
  const { byInn } = candidates(state, eveningWeather(state) === 'rain', first, last);
  const day = dayIndex(state.tick);
  const least = P.minScore * 100;
  for (const g of guests) {
    const home = byInn.get(g.inn);
    if (!home || home.list.length === 0) continue;
    const want = 1 + (mix(mix(g.id, day), 7) % Math.max(1, T.stopsMax));
    const stops: Guest['stops'] = [];
    const chosen: Candidate[] = [];
    let from = home.door;
    for (let hour = first; hour <= last && stops.length < want; hour++) {
      const k = hour - first;
      let best: Candidate | null = null;
      let bestScore = 0;
      for (const c of home.list) {
        if (c.room[k]! <= 0 || chosen.includes(c)) continue;
        const walk = manhattan(from, c.place.tile);
        if (stops.length > 0 && walk > P.nextStopRadius) continue;
        const score = c.draw - walk * P.distanceHundredths + whim(g, c.place, day);
        // Their own inn is worth it to its guests whatever it scores, on a corner cafe's site or its
        // own; a street that only runs past its door is one more walk.
        if (score < least && !hostsHere(c.place, home.inn)) continue;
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
