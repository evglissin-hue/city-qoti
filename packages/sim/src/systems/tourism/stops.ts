// A guest's hour at a stop (docs/build/i4-wave-notes.md, Rulings 38 and 39). When an hour of the
// evening is done, each guest who planned a stop for it is counted on the place's row
// (`PlaceState.guests`, beside the residents' `visitors` and never in them) and, at the first of their
// stops an outlet serves, buys the evening's one Treat: after the residents of that hour, from the
// outlet's own shelf, paid from outside the valley (booked as `visitors`). The room is paid a night at the planning hour, the same
// way. Money moves with `book()` only, so the money invariant holds.
import { content } from '@qoti/content';
import type { EntityId, Guest, Place, PlaceState, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { placeState } from '../../state/evenings';
import { book } from '../economy/api';
import { takeFromOutlet } from '../economy/outlets';
import { marketOpen, outletFree, priceOf } from '../market/api';
import { TREATS } from '../market/round';
import { doorTile } from '../movement/api';
import { pathBetween } from '../movement/paths';
import { placeById, placeServes, recordSale } from '../places/api';
import { signsOut } from '../residents/evening';
import { approachTile } from '../residents/round';
import { recordThread } from '../threads/api';

const T = content.tourism;

/** One more guest on a place's row tonight; the row's guests are kept an entry an evening, as its visitors are. */
function countGuest(row: PlaceState): void {
  const n = row.visitors.length;
  if (n === 0) return;
  const guests = (row.guests ??= []);
  while (guests.length < n) guests.unshift(0);
  while (guests.length > n) guests.shift();
  guests[n - 1]! += 1;
}

/**
 * 17:00, after the residents' pass pushed the new evening onto every row: the guests' counts get
 * their new evening too, and a row no guest has stopped at in the evenings kept drops them.
 */
export function startGuestEvening(state: WorldState): void {
  for (const row of state.places) {
    const guests = row.guests;
    if (!guests) continue;
    guests.push(0);
    while (guests.length > row.visitors.length) guests.shift();
    let any = false;
    for (const n of guests) if (n > 0) any = true;
    if (!any) delete row.guests;
  }
}

/** Every guest pays tonight's room: money from outside the valley. */
export function payRooms(state: WorldState): void {
  const t = state.tourism;
  if (t.guests.length === 0 || !marketOpen(state)) return;
  const pennies = T.roomPennies * t.guests.length;
  if (pennies <= 0) return;
  book(state, 'visitors', pennies);
  t.season.pennies += pennies;
}

/** The Treat a guest takes at an outlet: the one it has most of to hand (the lower good index of equals), or -1. */
function treatAt(state: WorldState, outlet: EntityId): number {
  let best = -1;
  let most = 0;
  for (const g of TREATS) {
    const free = outletFree(state, outlet, g);
    if (free > most) {
      most = free;
      best = g;
    }
  }
  return best;
}

/** A guest buys one Treat at a place from the first outlet (by id) serving it; false when nothing was to be had. */
function buyTreat(state: WorldState, place: string, outlets: readonly EntityId[]): boolean {
  for (const outlet of outlets) {
    const good = treatAt(state, outlet);
    if (good < 0) continue;
    const got = takeFromOutlet(state, outlet, good, 1);
    if (got <= 0) continue;
    const pennies = marketOpen(state) ? priceOf(state, good) * got : 0;
    if (pennies > 0) {
      book(state, 'visitors', pennies);
      state.tourism.season.pennies += pennies;
    }
    const e = state.economy;
    e.today.consumed[good]! += got;
    e.season.consumed[good]! += got;
    const m = state.market;
    m.boughtToday ??= new Array<number>(content.goods.length).fill(0);
    m.boughtToday[good] = (m.boughtToday[good] ?? 0) + got;
    recordThread(state, outlet, place, good, got);
    recordSale(state, place, outlet, good, got, pennies, true);
    return true;
  }
  return false;
}

/** True when a guest can walk from their inn's door to somewhere to stand at the place. */
function reached(state: WorldState, inn: EntityId, place: Place): boolean {
  const b = findById(state.buildings, inn);
  if (!b) return false;
  const tile = approachTile(state, place);
  return tile >= 0 && pathBetween(state, doorTile(b), tile) !== null;
}

/**
 * The stop a guest buys their Treat at tonight: the first of their stops that an outlet is in reach
 * of (a place's outlets are structural, so this reads the same at any hour and on any seat). One
 * Treat a guest an evening: a full inn takes a round of drinks from the town's shelves, not the cellar.
 */
function treatStop(state: WorldState, stops: Guest['stops']): number {
  for (let k = 0; k < stops.length; k++) {
    const place = placeById(state, stops[k]![0]);
    if (place && place.outlets.length > 0) return k;
  }
  return -1;
}

/**
 * The hour `hour` of the evening is done: guests who planned a stop for it were there. Counts each
 * on the place's row and sells them their Treat where it is served. Returns true when anyone stopped.
 */
export function visitStops(state: WorldState, hour: number): boolean {
  // Signs that came out after the planning hour send the guests back to the inn, as the view draws.
  if (signsOut(state) || state.raid !== null) return false;
  let any = false;
  for (const g of state.tourism.guests) {
    for (let k = 0; k < g.stops.length; k++) {
      const [id, at] = g.stops[k]!;
      if (at !== hour) continue;
      const row = placeState(state, id);
      const place = placeById(state, id);
      // A place gone since the plan, or one no path from the inn reaches (the far bank of an
      // unbridged river), is passed over, as the walkers' view passes over it.
      if (!row || !place || !reached(state, g.inn, place)) continue;
      countGuest(row);
      any = true;
      if (treatStop(state, g.stops) !== k) continue;
      const serving = placeServes(state, place);
      if (serving.length > 1) serving.sort((a, b) => a - b);
      if (serving.length > 0) buyTreat(state, id, serving);
    }
  }
  return any;
}
