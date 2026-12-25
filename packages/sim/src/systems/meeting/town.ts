// The town as a petition sees it (docs/spec/23-two-at-the-table.md, 5): what the needs, the people who
// bring one and the facts of a brief all read, worked out once on the morning it goes up. It runs once a
// season, so it reads plainly and keeps nothing; every list is in id order and nothing here is saved.
import { content, type PetitionDef } from '@qoti/content';
import { DAYS_PER_SEASON, MAP_SIZE } from '../../constants';
import type { Building, EntityId, Place, PlaceState, Resident, Street, WorldState } from '../../contracts';
import { isHomeDef } from '../../conditions/geo';
import { Road, TREE_MATURE, treeSpecies, treeStage, Water } from '../../map/layers';
import { findById } from '../../state/entities';
import { placeState, shownName } from '../../state/evenings';
import { dayIndex } from '../economy/time';
import { doorTile } from '../movement/api';
import { placeIndex } from '../places';
import { streetTiles } from '../places/streets';
import { doorOf, manhattan, tileX, tileZ } from '../residents/places';
import { townHallOf } from '../supplies/crate';

const S = MAP_SIZE;

/** Where a petition is about, when it is about somewhere. */
export interface Spot {
  tile: number;
  street?: Street;
  /** The street's tiles. */
  run?: ReadonlySet<number>;
}

export interface Home {
  building: Building;
  door: number;
  people: Resident[];
  /** The people its rooms are for. */
  room: number;
}

export interface Town {
  state: WorldState;
  today: number;
  season: number;
  hall: Building | undefined;
  /** The hall's door, or the middle of the homes in a town without one. */
  heart: number;
  /** Everybody who lives here and is not on their way in or out. */
  people: Resident[];
  grown: Resident[];
  homes: Home[];
  homeOf: ReadonlyMap<EntityId, Home>;
  /** Places with their rows, as they closed last evening. */
  places: { place: Place; row: PlaceState; last: number }[];
  /** The tavern most people went to last night. */
  tavern: { place: Place; row: PlaceState; last: number } | undefined;
  streets: { street: Street; tiles: number[]; homes: Home[]; name: string }[];
}

/** Whether a resident is settled here: not a child on nobody's knee, but not on the road either. */
function isHere(r: Resident): boolean {
  return r.activity.kind !== 'arrive' && r.activity.kind !== 'leave';
}

function homesOf(state: WorldState, people: readonly Resident[]): Home[] {
  const homes: Home[] = [];
  for (const b of state.buildings) {
    const def = content.buildingById.get(b.def);
    if (b.stage !== 'built' || !isHomeDef(def)) continue;
    homes.push({ building: b, door: doorTile(b, def), people: [], room: def?.housing?.residents ?? 0 });
  }
  const byId = new Map(homes.map((h) => [h.building.id, h]));
  for (const r of people) {
    const h = findById(state.households, r.householdId);
    if (h) byId.get(h.homeId)?.people.push(r);
  }
  return homes;
}

/** The middle of the homes: where the town is, for one with no hall to measure from. */
function middle(homes: readonly Home[]): number {
  if (homes.length === 0) return (S * S + S) / 2;
  let x = 0;
  let z = 0;
  for (const h of homes) {
    x += tileX(h.door);
    z += tileZ(h.door);
  }
  return Math.floor(z / homes.length) * S + Math.floor(x / homes.length);
}

/** Homes whose door is on a street, or a step off it. */
export function homesOn(homes: readonly Home[], run: ReadonlySet<number>): Home[] {
  return homes.filter(({ door }) => {
    if (run.has(door)) return true;
    return run.has(door - 1) || run.has(door + 1) || run.has(door - S) || run.has(door + S);
  });
}

export function readTown(state: WorldState): Town {
  const people = state.residents.filter(isHere);
  const homes = homesOf(state, people);
  const homeOf = new Map<EntityId, Home>();
  for (const h of homes) for (const r of h.people) homeOf.set(r.id, h);
  const hall = townHallOf(state);
  const today = dayIndex(state.tick);
  const places: Town['places'] = [];
  let tavern: Town['tavern'];
  for (const place of placeIndex(state).places) {
    const row = placeState(state, place.id);
    if (!row) continue;
    const one = { place, row, last: row.visitors[row.visitors.length - 1] ?? 0 };
    places.push(one);
    if (place.hosts?.includes('tavern') && (!tavern || one.last > tavern.last)) tavern = one;
  }
  const streets = state.streets.map((street) => {
    const tiles = streetTiles(state, street);
    return { street, tiles, homes: homesOn(homes, new Set(tiles)), name: shownName(street) };
  });
  return {
    state,
    today,
    season: Math.floor(today / DAYS_PER_SEASON) % 4,
    hall,
    heart: hall ? doorOf(state, hall.id) : middle(homes),
    people,
    grown: people.filter((r) => r.stage !== 'child'),
    homes,
    homeOf,
    places,
    tavern,
    streets,
  };
}

/** The door somebody goes home to, or -1. */
export function doorOfResident(t: Town, r: Resident): number {
  return t.homeOf.get(r.id)?.door ?? -1;
}

// --- Who works where -------------------------------------------------------------------------------

/** Whether a building answers to `what`: its trade, its def, one of its tags, or the part its hands play. */
export function isWork(b: Building, what: string): boolean {
  if (b.trade === what || b.def === what) return true;
  const def = content.buildingById.get(b.def);
  if (what === 'porter' || what === 'builder') return def?.jobs?.role === what;
  if (what === 'shop') return b.trade !== undefined && content.tradeById.get(b.trade)?.zone === 'shops';
  if (what === 'farm') return b.trade !== undefined && content.tradeById.get(b.trade)?.zone === 'farms';
  return def?.tags?.includes(what) ?? false;
}

/** Whether somebody works at one. */
export function worksAt(state: WorldState, r: Resident, what: string): boolean {
  if (r.jobId === 0) return false;
  const b = findById(state.buildings, r.jobId);
  return !!b && b.stage === 'built' && isWork(b, what);
}

/** "the dairy", "the sawmill", or what the sign over the door says. */
export function workName(b: Building): string {
  const sign = b.custom?.sign;
  if (typeof sign === 'string' && sign.length > 0) return sign;
  const name =
    (b.trade !== undefined ? content.tradeById.get(b.trade)?.name : undefined) ??
    content.buildingById.get(b.def)?.name ??
    'their work';
  return `the ${name.toLowerCase()}`;
}

// --- Trees, water and lanes --------------------------------------------------------------------------

export function isGrownTree(state: WorldState, tile: number): boolean {
  const v = state.map.tree[tile]!;
  return v !== 0 && treeStage(v) >= TREE_MATURE;
}

export function treeName(state: WorldState, tile: number): string {
  const species = treeSpecies(state.map.tree[tile]!);
  return content.trees.find((t) => t.species === species)?.name.toLowerCase() ?? 'tree';
}

export function isRiver(state: WorldState, tile: number): boolean {
  const w = state.map.water[tile];
  return w === Water.river || w === Water.riverDeep;
}

/** Calls `fn` for every tile within `r` steps of `tile` (up, down and across), in map order. */
export function eachTileWithin(tile: number, r: number, fn: (tile: number, steps: number) => void): void {
  const x = tileX(tile);
  const z = tileZ(tile);
  for (let dz = -r; dz <= r; dz++) {
    const span = r - Math.abs(dz);
    if (z + dz < 0 || z + dz >= S) continue;
    for (let dx = -span; dx <= span; dx++) {
      if (x + dx >= 0 && x + dx < S) fn((z + dz) * S + x + dx, Math.abs(dx) + Math.abs(dz));
    }
  }
}

/** The four tiles beside one that are on the map. */
export function beside(tile: number): number[] {
  const x = tileX(tile);
  const out: number[] = [];
  if (tile >= S) out.push(tile - S);
  if (x > 0) out.push(tile - 1);
  if (x < S - 1) out.push(tile + 1);
  if (tile < S * (S - 1)) out.push(tile + S);
  return out;
}

/**
 * Times a day somebody passes over a tile. Both footfall layers are halved each night and gain a day's
 * steps each day, so in the morning, just halved, they hold about a day's worth.
 */
export function passings(state: WorldState, tile: number): number {
  return state.map.footfallDay[tile]! + state.map.footfallEve[tile]!;
}

export function isRoad(state: WorldState, tile: number): boolean {
  return state.map.road[tile]! !== Road.none;
}

// --- The spot a petition is about --------------------------------------------------------------------

/** How far from the hall a lane's tree or a street is still the middle of town. */
const IN_TOWN = 34;
/** Homes that must look across a street at another before anybody hangs a line. */
export const FACING_HOMES = 4;

/** Homes on a street that look straight across it at another, in id order. */
export function facingHomes(homes: readonly Home[], tiles: readonly number[]): Home[] {
  if (tiles.length < 2) return [];
  const across = tiles[1]! - tiles[0]! === 1 ? S : 1;
  // Which side of the street a home stands on, by where its walls are from its door.
  const side = (h: Home): number => {
    const b = h.building;
    const middleOf = across === S ? b.z : b.x;
    const line = across === S ? tileZ(tiles[0]!) : tileX(tiles[0]!);
    return middleOf < line ? -1 : 1;
  };
  const along = (h: Home): number => (across === S ? tileX(h.door) : tileZ(h.door));
  return homes.filter((h) =>
    homes.some((o) => o !== h && side(o) !== side(h) && Math.abs(along(o) - along(h)) <= 1),
  );
}

/** The old tree by a lane that most people pass, an oak for choice, and the street it stands in. */
function laneTree(t: Town): Spot | null {
  const { state } = t;
  let best: Spot | null = null;
  let top = -1;
  for (const { street, tiles, homes } of t.streets) {
    if (homes.length === 0) continue;
    const run = new Set(tiles);
    for (const lane of tiles) {
      if (manhattan(lane, t.heart) > IN_TOWN) continue;
      for (const tile of beside(lane)) {
        if (run.has(tile) || !isGrownTree(state, tile)) continue;
        const score = passings(state, lane) * 2 + (treeName(state, tile) === 'oak' ? 40 : 0);
        if (score > top) {
          top = score;
          best = { tile, street, run };
        }
      }
    }
  }
  return best;
}

/** The street with most homes looking across it at each other. */
function facingStreet(t: Town): Spot | null {
  let best: Spot | null = null;
  let top = FACING_HOMES - 1;
  for (const { street, tiles, homes } of t.streets) {
    const facing = facingHomes(homes, tiles);
    if (facing.length > top) {
      top = facing.length;
      best = { tile: facing[0]!.door, street, run: new Set(tiles) };
    }
  }
  return best;
}

/** The spot a petition would be about, null when it needs one and there is none, undefined when it needs none. */
export function spotFor(t: Town, p: PetitionDef): Spot | null | undefined {
  if (p.needs.includes('lane-tree')) return laneTree(t);
  if (p.needs.includes('facing-homes')) return facingStreet(t);
  return undefined;
}
