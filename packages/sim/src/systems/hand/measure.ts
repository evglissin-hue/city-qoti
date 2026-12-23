// What the undertakings are counted in: crowds, homes, streets, stores and the season's clock, read from
// the state as it stands. Pure. A crowd is the evening's visitors at a place (`PlaceState.visitors`), and
// how big a crowd a card asks for goes by what this town has shown it can do, so the same card is a
// season's work in a village of sixty and in a town of three hundred.
import { content } from '@qoti/content';
import { DAYS_PER_SEASON, MAP_SIZE, TILE_FP } from '../../constants';
import type { Building, Decor, Place, PlaceId, Resident, WorldState } from '../../contracts';
import { decorTileX, decorTileZ, isHomeDef } from '../../conditions/geo';
import { TREE_MATURE, treeStage } from '../../map/layers';
import { placeState, shownName } from '../../state/evenings';
import { findById } from '../../state/entities';
import { worldIndex } from '../../state/worldIndex';
import { dayIndex } from '../economy/time';
import { placeIndex } from '../places';
import { chebyshev, doorOf, manhattan } from '../residents/places';

const S = MAP_SIZE;

// --- The season's clock --------------------------------------------------------------------------

export interface SeasonNow {
  /** The absolute season index, and which of the four it is. */
  index: number;
  season: 0 | 1 | 2 | 3;
  /** The day of it, 1 to 6, and the day index since the valley began. */
  day: number;
  today: number;
}

export function seasonNow(state: WorldState): SeasonNow {
  return seasonOn(dayIndex(state.tick));
}

export function seasonOn(today: number): SeasonNow {
  const index = Math.floor(today / DAYS_PER_SEASON);
  return {
    index,
    season: (index % 4) as 0 | 1 | 2 | 3,
    day: (today % DAYS_PER_SEASON) + 1,
    today,
  };
}

// --- Crowds --------------------------------------------------------------------------------------

/** A place anybody may go to of an evening: not a household's own porch, not the festival's ground. */
export function openTo(place: Place): boolean {
  return place.household === undefined && !place.id.startsWith('festival:');
}

/** The town's open places, sorted by id. */
export function openPlaces(state: WorldState): Place[] {
  return placeIndex(state).places.filter(openTo);
}

/** True while the evening's counts are today's (from 17:00 until midnight). */
export function eveningIsOn(state: WorldState): boolean {
  return state.evenings.tonight.day === dayIndex(state.tick);
}

/** The visitors a place has had this evening (0 before 17:00). */
export function crowdAt(state: WorldState, id: PlaceId): number {
  if (!eveningIsOn(state)) return 0;
  const row = placeState(state, id);
  return row ? (row.visitors[row.visitors.length - 1] ?? 0) : 0;
}

/** The visitors a place had on the last evening that is over (or this one, once it is on). */
export function lastCrowd(state: WorldState, id: PlaceId): number {
  const row = placeState(state, id);
  return row ? (row.visitors[row.visitors.length - 1] ?? 0) : 0;
}

/** The most visitors one open place has had on an evening of the last six, festivals aside. */
export function record(state: WorldState): number {
  let best = 0;
  for (const place of openPlaces(state)) {
    const row = placeState(state, place.id);
    if (row) for (const n of row.visitors) if (n > best) best = n;
  }
  return best;
}

/** A crowd's size for this town: a percent of its record, no fewer than `least` and no more than `most`. */
export function crowdOf(state: WorldState, percent: number, least: number, most: number): number {
  return Math.max(least, Math.min(most, Math.round((record(state) * percent) / 100)));
}

/** Everybody of an age to go out of an evening (young and grown, not the elders, as the tally has it). */
export function goers(state: WorldState): Resident[] {
  return state.residents.filter((r) => r.stage === 'young' || r.stage === 'adult');
}

/** A share of them, in percent, no fewer than `least` and no more than `most`. */
export function shareOf(n: number, percent: number, least: number, most = Infinity): number {
  return Math.max(least, Math.min(most, Math.round((n * percent) / 100)));
}

// --- Places --------------------------------------------------------------------------------------

/** What a place is called by now, or a plain word when it has gone. */
export function placeName(state: WorldState, id: PlaceId | undefined): string {
  const row = id === undefined ? undefined : placeState(state, id);
  return row ? shownName(row) : 'a quiet corner';
}

export function placeOf(state: WorldState, id: PlaceId | undefined): Place | undefined {
  return id === undefined ? undefined : placeIndex(state).byId.get(id);
}

/** Homes with somebody in them whose door is within `reach` steps of a tile. */
export function homesWithin(state: WorldState, tile: number, reach: number): number {
  let n = 0;
  for (const h of state.households) {
    const door = doorOf(state, h.homeId);
    if (door >= 0 && manhattan(door, tile) <= reach) n++;
  }
  return n;
}

/**
 * Where something that wanders may turn up: open places with room for a few, near enough to `homes`
 * homes, neither the busiest third of last evening nor `not` (busiest first; ties by id).
 */
export function modestPlaces(state: WorldState, homes: number, not: readonly PlaceId[] = []): Place[] {
  const list = openPlaces(state)
    .filter((p) => !p.id.startsWith('ice:') && p.seats - p.childSeats + p.standing >= 3)
    .filter((p) => homesWithin(state, p.tile, content.places.radius) >= homes)
    .map((p) => ({ p, n: lastCrowd(state, p.id) }))
    .sort((a, b) => b.n - a.n || (a.p.id < b.p.id ? -1 : 1))
    .map((x) => x.p);
  const rest = list.slice(Math.floor(list.length / 3)).filter((p) => !not.includes(p.id));
  return rest.length > 0 ? rest : list.filter((p) => !not.includes(p.id));
}

// --- The ground ----------------------------------------------------------------------------------

/** Pieces whose tile lies within `reach` steps (every way) of a tile, by id. */
export function piecesNear(state: WorldState, tile: number, reach: number): Decor[] {
  const x = tile % S;
  const z = (tile - x) / S;
  const radius = Math.ceil((reach + 1) * TILE_FP * 1.5);
  const out: Decor[] = [];
  for (const d of worldIndex(state).decorGrid.near((x + 0.5) * TILE_FP, (z + 0.5) * TILE_FP, radius)) {
    if (Math.abs(decorTileX(d) - x) <= reach && Math.abs(decorTileZ(d) - z) <= reach) out.push(d);
  }
  return out.sort((a, b) => a.id - b.id);
}

/** The tile a piece stands on. */
export function pieceTile(d: Pick<Decor, 'fx' | 'fz'>): number {
  return decorTileZ(d) * S + decorTileX(d);
}

/** True when a piece's def has the tag. */
export function tagged(def: string, tag: string): boolean {
  return content.decorById.get(def)?.tags.includes(tag) ?? false;
}

/** Tiles that hold a tree: the map's own (any stage: a sapling counts) and the trees among the pieces. */
export function treeTiles(state: WorldState): Uint8Array {
  const out = new Uint8Array(S * S);
  const tree = state.map.tree;
  for (let i = 0; i < tree.length; i++) if (tree[i] !== 0) out[i] = 1;
  for (const d of state.decor) if (tagged(d.def, 'tree')) out[pieceTile(d)] = 1;
  return out;
}

export function grownTree(state: WorldState, tile: number): boolean {
  const v = state.map.tree[tile]!;
  return v !== 0 && treeStage(v) >= TREE_MATURE;
}

/** Homes that stand, by id, with their door's tile. */
export function homes(state: WorldState): { b: Building; door: number }[] {
  const out: { b: Building; door: number }[] = [];
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !isHomeDef(content.buildingById.get(b.def))) continue;
    const door = doorOf(state, b.id);
    if (door >= 0) out.push({ b, door });
  }
  return out;
}

/** The door a household lives behind, or -1. */
export function homeDoor(state: WorldState, r: Resident): number {
  return doorOf(state, findById(state.households, r.householdId)?.homeId ?? 0);
}

export { chebyshev, manhattan };

/** The stars of this season's festival, once it is over, or null. */
export function festivalStars(state: WorldState): number | null {
  const now = seasonNow(state);
  const last = state.festival.history[state.festival.history.length - 1];
  return last && last.season === now.season && last.year === Math.floor(now.index / 4) ? last.stars : null;
}
