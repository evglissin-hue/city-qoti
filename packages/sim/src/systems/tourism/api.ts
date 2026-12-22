// Guests and the evening's performances (docs/build/i4-wave-notes.md, Rulings 37 to 41): what other
// systems ask of tourism. The draw asks `performanceAt` for every place each tick, so it returns at
// once for a place that holds no host; this file stays a leaf of the place pass (no import from
// places, residents or the views).
import { content } from '@qoti/content';
import { DAYS_PER_SEASON, MAP_SIZE, ResidentFlags } from '../../constants';
import type { Building, Place, WorldState } from '../../contracts';
import type { Binding } from '../../conditions';
import { Water } from '../../map/layers';
import { footprintSize } from '../../rules/footprint';
import { findById } from '../../state/entities';
import { placesHosting, placeState } from '../../state/evenings';
import { dayIndex } from '../economy/time';
import { eraAtLeast } from '../era/api';
import { treatsOnShelf } from '../market/round';

const T = content.tourism;
const S = MAP_SIZE;

/** The bandstand's def id: the host that holds band nights, and what its bandmaster is a master of. */
export const BANDSTAND = 'bandstand';
/** The tag of a host that puts on shows (the theater). */
export const SHOW_TAG = 'theater';
/** The tag of a building that takes guests (its rooms are `HostDef.rooms`). */
export const INN_TAG = 'inn';

/** The nights a host def holds: none, the theater's shows, the bandstand's band nights. */
const Nights = { none: 0, show: 1, band: 2 } as const;
type Nights = (typeof Nights)[keyof typeof Nights];

/** By def id, found once (the draw asks for every host every tick). */
const nightsByDef = new Map<string, Nights>();

function nightsOf(def: string): Nights {
  let n = nightsByDef.get(def);
  if (n === undefined) {
    n =
      def === BANDSTAND
        ? Nights.band
        : (content.buildingById.get(def)?.tags?.includes(SHOW_TAG) ?? false)
          ? Nights.show
          : Nights.none;
    nightsByDef.set(def, n);
  }
  return n;
}

/** The day of the season, 1 to DAYS_PER_SEASON. */
function seasonDay(state: WorldState): number {
  return (dayIndex(state.tick) % DAYS_PER_SEASON) + 1;
}

/** The story arcs whose character is the bandstand's master once the arc is done (Juniper Reed's). */
const BANDMASTER_ARCS: readonly string[] = content.stories
  .filter((a) => a.mastery === BANDSTAND)
  .map((a) => a.id);

/** True while the bandstand's master lives in town (a story master of the bandstand, made by the masters pass). */
export function bandmasterInTown(state: WorldState): boolean {
  for (const s of state.stories) {
    if (!s.residentId || !BANDMASTER_ARCS.includes(s.arc)) continue;
    const r = findById(state.residents, s.residentId);
    if (r && r.flags & ResidentFlags.master && r.mastery === BANDSTAND) return true;
  }
  return false;
}

/** True on a show night at the theater (days of the season, `TourismTuning.showDays`). */
export function showTonight(state: WorldState): boolean {
  return T.showDays.includes(seasonDay(state));
}

/**
 * True on a band night at the bandstand: the brass band's day of the season, from the Age of Steam.
 * The festival keeps the season's last day to itself, so the two never share an evening.
 */
export function bandTonight(state: WorldState): boolean {
  return seasonDay(state) === T.bandDay && eraAtLeast(state, 'steam');
}

/** What a host's own night adds to the draw tonight: a show, a band night, or nothing. */
function nightDraw(state: WorldState, def: string): number {
  const nights = nightsOf(def);
  if (nights === Nights.none) return 0;
  if (nights === Nights.show) return showTonight(state) ? T.showDraw : 0;
  if (!bandTonight(state)) return 0;
  return T.bandDraw + (bandmasterInTown(state) ? T.bandmasterDraw : 0);
}

/**
 * What tonight's show or band night adds to a place's draw (DrawParts.performance): a pure function
 * of the day, the era and who lives in town, counted from midnight so the afternoon's planners and
 * the evening's see the same place. A host keeps its nights when a pattern's site takes it in: the
 * bandstand on its green holds band night as it did alone. Of two hosts on one site the better night
 * counts.
 */
export function performanceAt(state: WorldState, place: Place): number {
  const hosts = place.hosts;
  if (hosts === undefined) return 0;
  let most = 0;
  for (const def of hosts) most = Math.max(most, nightDraw(state, def));
  return most;
}

/** River water (never a pond or a canal) within `within` tiles of a building's footprint. */
function riverWithin(state: WorldState, b: Building, within: number): boolean {
  const def = content.buildingById.get(b.def);
  if (!def) return false;
  const [w, d] = footprintSize(def, b.rot);
  const water = state.map.water;
  for (let z = Math.max(0, b.z - within); z <= Math.min(S - 1, b.z + d - 1 + within); z++) {
    for (let x = Math.max(0, b.x - within); x <= Math.min(S - 1, b.x + w - 1 + within); x++) {
      const v = water[z * S + x];
      if (v === Water.river || v === Water.riverDeep) return true;
    }
  }
  return false;
}

/** How near the river the captain's inn must stand, in tiles, unless the condition says. */
export const INN_RIVER_TILES = 6;
/** How many folk make an evening at the captain's inn, unless the condition says. */
export const INN_EVENING_FOLK = 6;

function param(params: readonly [string, number][], name: string, fallback: number): number {
  for (const [k, v] of params) if (k === name) return v;
  return fallback;
}

/** True for a built building that takes guests under the inn's tag. */
function isInn(b: Building): boolean {
  return b.stage === 'built' && (content.buildingById.get(b.def)?.tags?.includes(INN_TAG) ?? false);
}

/** An inn stands by the river, within `within` tiles of it (the captain's step: Rook comes ashore to one). */
export function innByRiver(
  state: WorldState,
  _bind: Binding,
  params: readonly [string, number][],
  _ref?: string,
): boolean {
  const within = param(params, 'within', INN_RIVER_TILES);
  for (const b of state.buildings) if (isInn(b) && riverWithin(state, b, within)) return true;
  return false;
}

/** An inn has a Treat in its own stock, ready to pour (the captain's step: something in the cellar). */
export function innPours(state: WorldState): boolean {
  for (const b of state.buildings) if (isInn(b) && treatsOnShelf(state, b)) return true;
  return false;
}

/**
 * An inn by the river (within `within` tiles) had an evening: `folk` or more stopped at the place it
 * hosts (its own, or the corner cafe it stands on) in one of the evenings that place remembers, the
 * town's own folk and guests counted together.
 */
export function innEvening(
  state: WorldState,
  _bind: Binding,
  params: readonly [string, number][],
  _ref?: string,
): boolean {
  const within = param(params, 'within', INN_RIVER_TILES);
  const folk = param(params, 'folk', INN_EVENING_FOLK);
  for (const b of state.buildings) {
    if (!isInn(b) || !riverWithin(state, b, within)) continue;
    for (const id of placesHosting(state, b.id)) {
      const row = placeState(state, id);
      if (!row) continue;
      const guests = row.guests;
      // The guests' counts end where the visitors' do: the last entry of each is the same evening.
      const shift = guests ? row.visitors.length - guests.length : 0;
      for (let k = 0; k < row.visitors.length; k++) {
        if (row.visitors[k]! + (guests?.[k - shift] ?? 0) >= folk) return true;
      }
    }
  }
  return false;
}
