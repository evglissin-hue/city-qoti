// Holding ground on a raid night (P12A, Eyes on the street; docs/build/cycle-p12-one-valley.md).
// Judged once, as the raid starts: a place holds when WATCHED_FOLK folk are there and a lantern lights
// it (a lit tile on its own ground or within WATCHED_PLACE_REACH of it), and a turn-out's kept door
// (P12D's `keptDoor`) holds as it is. The result is saved on the live raid (`LiveRaid.held`), so both
// seats, and a seat that joins mid-raid, read the same night; a raid from before save 13 has none.
// Its folk stay out and take no fright (systems/watch/overrides, run.ts); raiders' plans skirt its
// tiles (grid.ts, HELD_STEP_COST) and a raider on one loses heart (systems/defenses). At
// HOLD_UNTIL_HOUR the folk walk home and the list is emptied (run.ts). Nobody is hurt, and a held
// place (or a kept door's store) is never a raid target.
import { MAP_SIZE, WATCHED } from '../../constants';
import type { EntityId, PlaceId, RaidHeld, WorldState } from '../../contracts';
import { hourOf } from '../economy/time';
import { placeIndex } from '../places';
import { presentAt, stopNow } from '../places/occupancy';
import { keptDoor } from '../projects/turnout';
import { DUSK_HOUR } from '../threats/api';
import { WATCHED_FOLK, WATCHED_PLACE_REACH, watchedTiles } from '../threats/watched';

const S = MAP_SIZE;

/** Held folk walk home at this hour, or when the raid ends if that comes first _(tune)_. */
export const HOLD_UNTIL_HOUR = 23;

const EMPTY: readonly RaidHeld[] = [];

/** The spots holding tonight (empty outside a raid, and for a raid from before save version 13). */
export function heldList(state: WorldState): readonly RaidHeld[] {
  return state.raid?.held ?? EMPTY;
}

/** True during the hours a spot can hold: from dusk to HOLD_UNTIL_HOUR. */
export function holdingHour(tick: number): boolean {
  const h = hourOf(tick);
  return h >= DUSK_HOUR && h < HOLD_UNTIL_HOUR;
}

/** A place's tiles grown by `reach` (a square, as watched ground measures), sorted, without repeats. */
export function grownTiles(tiles: readonly number[], reach: number): number[] {
  const seen = new Set<number>();
  for (const t of tiles) {
    const x = t % S;
    const z = (t - x) / S;
    for (let tz = Math.max(0, z - reach); tz <= Math.min(S - 1, z + reach); tz++)
      for (let tx = Math.max(0, x - reach); tx <= Math.min(S - 1, x + reach); tx++) seen.add(tz * S + tx);
  }
  return [...seen].sort((a, b) => a - b);
}

/**
 * The spots that hold if a raid starts now, sorted by id: every place with WATCHED_FOLK present and a
 * lit tile on the ground it watches, then the turn-out's kept door. Pure: reads, never writes.
 */
export function judgeHeld(state: WorldState): RaidHeld[] {
  const out: RaidHeld[] = [];
  if (holdingHour(state.tick)) {
    const flags = watchedTiles(state);
    // Who is at each place: residents on a stop right now (the Watch goes to its posts instead).
    const watch = new Set<EntityId>(state.watch.members);
    const byPlace = new Map<PlaceId, EntityId[]>();
    for (const r of state.residents) {
      if (watch.has(r.id)) continue;
      const stop = stopNow(state, r);
      if (!stop) continue;
      const list = byPlace.get(stop.place);
      if (list) list.push(r.id);
      else byPlace.set(stop.place, [r.id]);
    }
    for (const place of placeIndex(state).places) {
      const folk = byPlace.get(place.id);
      if (!folk || presentAt(state, place.id) < WATCHED_FOLK) continue;
      const tiles = grownTiles(place.tiles, WATCHED_PLACE_REACH);
      if (!tiles.some((t) => (flags[t]! & WATCHED.lit) !== 0)) continue;
      out.push({ id: place.id, tiles, folk: [...folk].sort((a, b) => a - b) });
    }
  }
  const door = keptDoor(state);
  if (door && !out.some((h) => h.id === door.id))
    out.push({ id: door.id, tiles: [...door.tiles], folk: [...door.folk] });
  out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out;
}

/** The building a held spot is (a host place's, or a kept door's store), or 0. */
export function heldBuilding(h: Pick<RaidHeld, 'id'>): EntityId {
  for (const prefix of ['host:', 'door:']) {
    if (h.id.startsWith(prefix)) {
      const n = Number(h.id.slice(prefix.length));
      return Number.isInteger(n) && n > 0 ? n : 0;
    }
  }
  return 0;
}

interface Lookup {
  tiles: Set<number>;
  /** Folk at a held place (they stay where they are). */
  placeFolk: Set<EntityId>;
  /** Everyone in a held entry, a kept door's hands included. */
  folk: Set<EntityId>;
}

/** Lookups by the held list itself: it is replaced whole when it changes, never edited in place. */
const lookups = new WeakMap<readonly RaidHeld[], Lookup>();
const NONE: Lookup = { tiles: new Set(), placeFolk: new Set(), folk: new Set() };

function lookup(state: WorldState): Lookup {
  const held = state.raid?.held;
  if (!held || held.length === 0) return NONE;
  let l = lookups.get(held);
  if (!l) {
    l = { tiles: new Set(), placeFolk: new Set(), folk: new Set() };
    for (const h of held) {
      for (const t of h.tiles) l.tiles.add(t);
      const door = h.id.startsWith('door:');
      for (const id of h.folk) {
        l.folk.add(id);
        if (!door) l.placeFolk.add(id);
      }
    }
    lookups.set(held, l);
  }
  return l;
}

/** True when a tile is held ground tonight. */
export function onHeldGround(state: WorldState, tile: number): boolean {
  return lookup(state).tiles.has(tile);
}

/** Held tiles tonight (read only). */
export function heldTiles(state: WorldState): ReadonlySet<number> {
  return lookup(state).tiles;
}

/** True when a resident is holding a spot tonight (a place's folk or a kept door's hands). */
export function holding(state: WorldState, residentId: EntityId): boolean {
  return lookup(state).folk.has(residentId);
}

/** True when a resident is holding a place tonight (they stay where they sit). */
export function holdingPlace(state: WorldState, residentId: EntityId): boolean {
  return lookup(state).placeFolk.has(residentId);
}
