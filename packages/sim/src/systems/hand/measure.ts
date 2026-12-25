// What the undertakings are counted in: crowds, homes, streets, stores and the season's clock, read from
// the state as it stands. Pure. A crowd is the evening's visitors at a place (`PlaceState.visitors`), and
// how big a crowd a card asks for goes by what this town has shown it can do, so the same card is a
// season's work in a village of sixty and in a town of three hundred.
import { content } from '@qoti/content';
import { DAYS_PER_SEASON, MAP_SIZE, PLACE_EVENINGS, TILE_FP } from '../../constants';
import type { Building, Decor, Place, PlaceId, Resident, WorldState } from '../../contracts';
import { decorTileX, decorTileZ, isHomeDef } from '../../conditions/geo';
import { TREE_MATURE, treeStage } from '../../map/layers';
import { canPlaceDecor } from '../../rules/decor';
import { placeState, shownName } from '../../state/evenings';
import { findById } from '../../state/entities';
import { worldIndex } from '../../state/worldIndex';
import { dayIndex } from '../economy/time';
import { placeIndex, type PlaceIndex } from '../places';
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

/** Every visitor a place has had on the evenings it remembers. */
export function crowdsLately(state: WorldState, id: PlaceId): number {
  let n = 0;
  for (const x of placeState(state, id)?.visitors ?? []) n += x;
  return n;
}

/** A place's visitors `back` evenings ago: 1 is the last one it has counted. */
export function visitsBack(state: WorldState, id: PlaceId, back: number): number {
  const row = placeState(state, id);
  return row ? (row.visitors[row.visitors.length - back] ?? 0) : 0;
}

/** The biggest company there has been anywhere on an evening of the last six, festivals aside. */
export function record(state: WorldState): number {
  let best = 0;
  for (const c of companies(state))
    for (let back = 1; back <= PLACE_EVENINGS; back++) {
      let n = 0;
      for (const p of c.all) n += visitsBack(state, p.id, back);
      if (n > best) best = n;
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

/** Steps from somewhere that a seat is still by it. */
const BESIDE = 3;

/** Seats somebody put down, and fires: they belong to whatever they stand by. */
function loose(p: Place): boolean {
  return p.source === 'seats' || p.id.startsWith('fire:');
}

function beside(p: Place, seat: Place): boolean {
  return manhattan(seat.tile, p.tile) <= BESIDE || p.tiles.some((t) => manhattan(seat.tile, t) < BESIDE);
}

/** The ground a place covers, as the tiles at its corners. */
function extent(p: Place): [x0: number, z0: number, x1: number, z1: number] {
  let [x0, z0, x1, z1] = [S, S, 0, 0];
  for (const t of [p.tile, ...p.tiles]) {
    const x = t % S;
    const z = (t - x) / S;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return [x0, z0, x1, z1];
}

/** Whether something is near enough to ask `beside` at all: a big place has many tiles, and most seats are far. */
function near(p: Place): (seat: Place) => boolean {
  const [x0, z0, x1, z1] = extent(p);
  return ({ tile }) => {
    const x = tile % S;
    const z = (tile - x) / S;
    return x >= x0 - BESIDE && x <= x1 + BESIDE && z >= z0 - BESIDE && z <= z1 + BESIDE;
  };
}

/** The squares of ground the town's seats are kept by, for asking which are by a place without asking them all. */
const SQUARE = 8;

/** What finds the seats by a place, in the order they came in: a town of two thousand has hundreds of both. */
function seatsBy(seats: readonly Place[]): (place: Place) => Place[] {
  const squares = new Map<number, number[]>();
  seats.forEach(({ tile }, i) => {
    const x = tile % S;
    const key = Math.floor((tile - x) / S / SQUARE) * S + Math.floor(x / SQUARE);
    const here = squares.get(key);
    if (here) here.push(i);
    else squares.set(key, [i]);
  });
  return (place) => {
    const [x0, z0, x1, z1] = extent(place);
    const found: number[] = [];
    for (let z = Math.floor((z0 - BESIDE) / SQUARE); z <= Math.floor((z1 + BESIDE) / SQUARE); z++)
      for (let x = Math.floor((x0 - BESIDE) / SQUARE); x <= Math.floor((x1 + BESIDE) / SQUARE); x++)
        found.push(...(squares.get(z * S + x) ?? []));
    return found
      .sort((a, b) => a - b)
      .map((i) => seats[i]!)
      .filter((p) => beside(place, p));
  };
}

/**
 * A place and the seats laid round it. To the evening a bench by the well is a place of its own; to
 * whoever is asked to keep the well company it is the well, and so it is to a card.
 */
export function withSeats(state: WorldState, place: Place, open = openPlaces(state)): Place[] {
  const close = near(place);
  return open.filter((p) => p.id === place.id || (loose(p) && close(p) && beside(place, p)));
}

/** The visitors this evening at these places together. */
export function visitorsAt(state: WorldState, places: readonly Place[]): number {
  let n = 0;
  for (const p of places) n += crowdAt(state, p.id);
  return n;
}

/** The grown-up seats at these places together. */
export function seatsAt(places: readonly Place[]): number {
  let n = 0;
  for (const p of places) n += p.seats - p.childSeats;
  return n;
}

/** The visitors this evening at a place and at the seats round it. */
export function crowdRound(state: WorldState, place: Place | undefined): number {
  return place ? visitorsAt(state, withSeats(state, place)) : 0;
}

/** The grown-up seats at a place and round it. */
export function seatsRound(state: WorldState, place: Place | undefined): number {
  return place ? seatsAt(withSeats(state, place)) : 0;
}

/** Somewhere with folk at it, as anybody walking through town would count it: a place and the seats by it. */
export interface Company {
  place: Place;
  all: Place[];
}

/** By the index of places they were read from: they change only when that does, and then it is a new one. */
const known = new WeakMap<PlaceIndex, readonly Company[]>();

/** The town's open places, each with the seats round it and every seat in one of them only. */
export function companies(state: WorldState): readonly Company[] {
  const index = placeIndex(state);
  const had = known.get(index);
  if (had) return had;
  const open = index.places.filter(openTo);
  const seats = open.filter(loose);
  const by = seatsBy(seats);
  const taken = new Set<PlaceId>();
  const out: Company[] = [];
  for (const place of [...open.filter((p) => !loose(p)), ...seats]) {
    if (taken.has(place.id)) continue;
    taken.add(place.id);
    const all = [place];
    for (const p of by(place))
      if (!taken.has(p.id)) {
        taken.add(p.id);
        all.push(p);
      }
    out.push({ place, all });
  }
  known.set(index, out);
  return out;
}

/** The doors with somebody living behind them, one a household. */
export function livedIn(state: WorldState): number[] {
  return state.households.map((h) => doorOf(state, h.homeId)).filter((door) => door >= 0);
}

/** Homes with somebody in them whose door is within `reach` steps of a tile. */
export function homesWithin(
  state: WorldState,
  tile: number,
  reach: number,
  doors: readonly number[] = livedIn(state),
): number {
  let n = 0;
  for (const door of doors) if (manhattan(door, tile) <= reach) n++;
  return n;
}

/** What an evening brings to a place and the seats round it, as the last few have gone. */
export function usualCrowd(state: WorldState, place: Place, open = openPlaces(state)): number {
  let n = 0;
  for (const p of withSeats(state, place, open)) n += crowdsLately(state, p.id);
  return n / PLACE_EVENINGS;
}

/** Steps from a place that a seat more would still be by it. */
const HANDY = 3;

/**
 * Where something that wanders may turn up: nowhere grand (no more than `most` folk of a usual evening),
 * with `homes` homes within a walk and room by it for a seat more, so that a day's work could fill it.
 */
export function modestPlaces(
  state: WorldState,
  homes: number,
  most: number,
  not: readonly PlaceId[] = [],
): Place[] {
  const open = openPlaces(state);
  const doors = livedIn(state);
  return open.filter(
    (p) =>
      !p.id.startsWith('ice:') &&
      !not.includes(p.id) &&
      homesWithin(state, p.tile, content.places.radius, doors) >= homes &&
      usualCrowd(state, p, open) <= most &&
      roomWithin(state, 'bench', p.tile, HANDY),
  );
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

/** Ground somebody could still put something on: nothing built, no road, no water, no tree. */
export function openGround(state: WorldState, tile: number): boolean {
  const m = state.map;
  return !m.occupant[tile] && !m.road[tile] && !m.water[tile] && !m.tree[tile];
}

/** Whether a piece could be put down on a tile as things stand. */
export function roomFor(state: WorldState, def: string, tile: number): boolean {
  const piece = content.decorById.get(def);
  if (!piece || !openGround(state, tile)) return false;
  const at = (v: number): number => v * TILE_FP + (TILE_FP >> 1);
  return canPlaceDecor(worldIndex(state).reader, piece, at(tile % S), at(Math.floor(tile / S)), 0).ok;
}

/** Whether there is room for it within so many steps of a tile. */
export function roomWithin(state: WorldState, def: string, tile: number, steps: number): boolean {
  const x = tile % S;
  const z = (tile - x) / S;
  for (let dz = -steps; dz <= steps; dz++) {
    const w = steps - Math.abs(dz);
    for (let dx = -w; dx <= w; dx++) {
      const [tx, tz] = [x + dx, z + dz];
      if (tx >= 0 && tz >= 0 && tx < S && tz < S && roomFor(state, def, tz * S + tx)) return true;
    }
  }
  return false;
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
