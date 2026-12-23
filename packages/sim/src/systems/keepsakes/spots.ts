// Where a memory stands (docs/spec/23-two-at-the-table.md, 2: Where it stands is what it is). A memory
// belongs to a tile, not to four planks: whatever people can sit at or gather round within
// `KEEPSAKES.hold` tiles of it holds it, and nudging a bench along, a green coming apart into its benches
// or a square growing up round a well moves it from one place's row to another's and loses nothing. A
// lamp, a planter or a lane that goes by holds nothing that happened on a bench. Take away the last thing
// that holds a spot and its memories wait there for `KEEPSAKES.goneHour`, for whatever is put there next.
//
// `settleMemories` is the only thing that moves one. It runs after every turn with a command in it, so a
// bench taken up and put back says so while the clock stands still, and after the hourly place pass, which
// is when a pattern is found broken or mended.
import { content, KEEPSAKES } from '@qoti/content';
import { HOURS_PER_DAY, MAP_SIZE } from '../../constants';
import type {
  Building,
  EntityId,
  OrphanMemories,
  Place,
  PlaceId,
  PlaceMemory,
  PlaceState,
  WorldState,
} from '../../contracts';
import { buildingRect, decorTileX, decorTileZ } from '../../conditions/geo';
import { findById } from '../../state/entities';
import { hostPlaceId, newPlaceState, placeState } from '../../state/evenings';
import { hourOf } from '../economy/time';
import { doorTile } from '../movement/api';
import { placeIndex } from '../places/index';
import { placeNameFor } from '../places/names';
import { dayIndex } from '../residents/time';
import { memoriesChanged } from './draws';

const S = MAP_SIZE;
const FAR = S * S;

/** Tiles between two tiles, the larger of the two axes. */
export function apart(a: number, b: number): number {
  const ax = a % S;
  const bx = b % S;
  return Math.max(Math.abs(ax - bx), Math.abs((a - ax) / S - (b - bx) / S));
}

/** True for a building that is a place of its own as soon as it stands open. */
function willHost(b: Building): boolean {
  return content.buildingById.get(b.def)?.host !== undefined;
}

/** Tiles from a building to a tile: its door's step, or any of its own ground. */
function fromBuilding(b: Building, tile: number): number {
  const [x0, z0, x1, z1] = buildingRect(b);
  const x = tile % S;
  const z = (tile - x) / S;
  const gap = Math.max(x0 - x, x - x1, z0 - z, z - z1, 0);
  return Math.min(gap, apart(doorTile(b), tile));
}

/** The pieces people sit at or gather round: seats and fires. */
const SEATS = new Set(content.decor.filter((d) => (d.seats ?? 0) + (d.standing ?? 0) > 0).map((d) => d.id));

/**
 * Tiles from what holds a spot at a place to a tile: its seats and fires, its open door. A walk with
 * nothing to sit at along it has only its own ground and pieces, and `bare` is true. The homes that make
 * a green a green are members of it and no part of this, nor is the shop whose tables stand by a bench.
 */
export function holds(state: WorldState, place: Place, tile: number): { tiles: number; bare: boolean } {
  let best = FAR;
  let rest = FAR;
  for (const id of place.members) {
    const d = findById(state.decor, id);
    if (d) {
      const tiles = apart(decorTileZ(d) * S + decorTileX(d), tile);
      if (SEATS.has(d.def)) best = Math.min(best, tiles);
      else rest = Math.min(rest, tiles);
      continue;
    }
    if (place.source === 'seats') continue;
    const b = findById(state.buildings, id);
    if (b && (place.source === 'porch' || willHost(b))) best = Math.min(best, fromBuilding(b, tile));
  }
  if (best < FAR || place.source !== 'site') return { tiles: Math.min(best, rest), bare: false };
  const site = state.hearth.sites.find((s) => s.pattern === place.def && s.anchor === place.tile);
  for (const t of site?.tiles ?? []) rest = Math.min(rest, apart(t, tile));
  return { tiles: rest, bare: true };
}

/** False for what is gone by itself: the ice, a festival's ground, tables that come down in the morning. */
export function lasts(state: WorldState, place: Place): boolean {
  if (place.id.startsWith('ice:') || place.id.startsWith('festival:')) return false;
  return (
    place.members.length === 0 ||
    place.members.some((id) => {
      const d = findById(state.decor, id);
      return !d?.festival || d.festival.kept;
    })
  );
}

/**
 * The nearest place that lasts within `reach` tiles of a tile, a household's own porch never. One with
 * something to sit at comes before a walk that goes by, however near, and of equals the lower id. `walks`
 * says which of those will do at all.
 */
export function nearestPlace(
  state: WorldState,
  tile: number,
  reach: number,
  walks: (p: Place) => boolean = () => true,
): Place | undefined {
  let best: Place | undefined;
  let bestD = 2 * reach + 2;
  for (const p of placeIndex(state).places) {
    // Far off by its anchor alone: a place's own ground is rarely more than a dozen tiles from it.
    if (p.source !== 'site' && apart(p.tile, tile) > reach + 12) continue;
    if (p.household !== undefined || !lasts(state, p)) continue;
    const { tiles, bare } = holds(state, p, tile);
    if (tiles > reach || (bare && !walks(p))) continue;
    const d = tiles + (bare ? reach + 1 : 0);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

function hasPorch(b: Building): boolean {
  return b.rt?.modules?.some(([, m]) => m === 'porch') ?? false;
}

/**
 * True while what holds a row's spot still stands though it is no place just now: a tavern the builders
 * have taken apart, a porch whose family has moved away, a green or a bench that is the festival's for
 * the night.
 */
function sleeps(state: WorldState, id: PlaceId, tile: number): boolean {
  const [source, key, anchor] = id.split(':');
  if (source === 'host' || source === 'porch') {
    const b = findById(state.buildings, Number(key));
    if (!b || !(source === 'porch' ? hasPorch(b) : willHost(b))) return false;
    return fromBuilding(b, tile) <= KEEPSAKES.hold;
  }
  if (!state.festival.live) return false;
  if (source === 'site')
    return state.hearth.sites.some((s) => s.pattern === key && s.anchor === Number(anchor));
  const d = findById(state.decor, Number(key));
  return d !== undefined && apart(decorTileZ(d) * S + decorTileX(d), tile) <= KEEPSAKES.hold;
}

/** A place's saved row, made now for a place the hourly pass has not seen yet. */
export function rowFor(state: WorldState, place: Place): PlaceState {
  const have = placeState(state, place.id);
  if (have) return have;
  const rows = state.places;
  const row = newPlaceState(
    place.id,
    placeNameFor(state, place, new Set(rows.map((r) => r.name))),
    dayIndex(state.tick),
  );
  let at = 0;
  while (at < rows.length && rows[at]!.id < row.id) at++;
  rows.splice(at, 0, row);
  return row;
}

/** A row for a host whose builders are still at it, so what happened on its spot has somewhere to be. */
function rowForSite(state: WorldState, b: Building): PlaceState {
  const door = doorTile(b);
  return rowFor(state, {
    id: hostPlaceId(b.id),
    source: 'host',
    def: b.def,
    tile: door,
    tiles: [door],
    members: [b.id],
    seats: 0,
    childSeats: 0,
    standing: 0,
    kinds: [],
    sheltered: false,
    warm: false,
    outlets: [],
    draw: 0,
    parts: { charm: 0, site: 0, pieces: 0, water: 0, lit: 0, treats: 0, winter: 0 },
  });
}

/**
 * Whoever takes a spot on: the place that had it, if it is back; the nearest with something to sit at, or a
 * walk where it was a walk that kept it; a host still going up; the porch it happened on.
 */
function taker(state: WorldState, { tile, from }: OrphanMemories): PlaceState | undefined {
  const back = placeIndex(state).byId.get(from);
  if (back && holds(state, back, tile).tiles <= KEEPSAKES.hold) return rowFor(state, back);
  const walk = from.split(':')[1];
  const near = nearestPlace(state, tile, KEEPSAKES.hold, (p) => p.def === walk);
  if (near) return rowFor(state, near);
  for (const b of state.buildings) {
    if (b.stage !== 'built' && willHost(b) && fromBuilding(b, tile) <= KEEPSAKES.hold)
      return rowForSite(state, b);
  }
  // A family's porch is their own: it takes up what happened on another that stood there, and never what a
  // bench outside kept.
  if (!from.startsWith('porch:')) return undefined;
  for (const p of placeIndex(state).places) {
    if (p.household !== undefined && holds(state, p, tile).tiles <= KEEPSAKES.hold) return rowFor(state, p);
  }
  return undefined;
}

/** Oldest first; of one day, as they were written. */
function byDay(a: PlaceMemory, b: PlaceMemory): number {
  return a.day - b.day;
}

/** Two counts of who comes most, as one: whichever is the higher for each. */
export function mergeRegulars(
  a: readonly [EntityId, number][],
  b: readonly [EntityId, number][],
): [EntityId, number][] {
  const by = new Map<EntityId, number>(a);
  for (const [id, n] of b) by.set(id, Math.max(n, by.get(id) ?? 0));
  return [...by].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, KEEPSAKES.regularsKept);
}

function giveTo(row: PlaceState, memories: readonly PlaceMemory[], regulars: readonly [EntityId, number][]) {
  // More than a place keeps is let be: a square laid round two benches does not make anybody forget.
  // The next thing to happen there takes the place of the lightest (`write.ts`), one for one.
  row.memories = [...(row.memories ?? []), ...memories].sort(byDay);
  if (regulars.length > 0) row.regulars = mergeRegulars(row.regulars ?? [], regulars);
}

/** The day at whose `goneHour` a spot left bare now is forgotten. */
export function forgottenOn(tick: number): number {
  const hour = hourOf(tick);
  const today = dayIndex(tick);
  const next = hour < KEEPSAKES.goneHour ? today : today + 1;
  const hours = (next - today) * HOURS_PER_DAY + KEEPSAKES.goneHour - hour;
  return hours >= KEEPSAKES.atLeast ? next : next + 1;
}

/** True while there is anything to settle. */
function anything(state: WorldState): boolean {
  return state.keepsakes.orphans.length > 0 || state.places.some((row) => row.memories !== undefined);
}

/**
 * Puts every memory where its spot is held now: takes off each row those whose spot it no longer holds,
 * and gives those and whatever waits to the nearest place that does. What nobody holds waits. Returns
 * whether anything moved.
 */
export function settleMemories(state: WorldState): boolean {
  if (!anything(state)) return false;
  const index = placeIndex(state);
  const waiting = new Map<number, OrphanMemories>(state.keepsakes.orphans.map((o) => [o.tile, o]));
  let moved = false;
  for (const row of [...state.places]) {
    if (!row.memories) continue;
    const place = index.byId.get(row.id);
    const loose = row.memories.filter((m) =>
      place
        ? holds(state, place, m.tile).tiles > KEEPSAKES.hold
        : !sleeps(state, row.id, m.tile) || heldBySite(state, row.id),
    );
    if (loose.length === 0) continue;
    moved = true;
    const kept = row.memories.filter((m) => !loose.includes(m));
    if (kept.length > 0) row.memories = kept;
    else delete row.memories;
    for (const m of loose) {
      const o = waiting.get(m.tile) ?? {
        tile: m.tile,
        until: forgottenOn(state.tick),
        memories: [],
        regulars: [],
      };
      waiting.set(m.tile, {
        ...o,
        from: row.id,
        memories: [...o.memories, m].sort(byDay),
        regulars: mergeRegulars(o.regulars, row.regulars ?? []),
      });
    }
    if (!row.memories) delete row.regulars;
  }
  for (const [tile, o] of waiting) {
    const row = taker(state, o);
    if (!row) continue;
    giveTo(row, o.memories, o.regulars);
    waiting.delete(tile);
    moved = true;
  }
  if (!moved) return false;
  state.keepsakes.orphans = [...waiting.values()].sort((a, b) => a.tile - b.tile);
  memoriesChanged(state);
  return true;
}

/** A pattern's site has taken the building in, so what happened at it is the site's to tell. */
function heldBySite(state: WorldState, id: PlaceId): boolean {
  if (!id.startsWith('host:')) return false;
  const b = Number(id.slice(5));
  return placeIndex(state).places.some((p) => p.source === 'site' && p.members.includes(b));
}

/** At `goneHour`: what has waited long enough is gone. Returns whether anything went. */
export function forgetOrphans(state: WorldState): boolean {
  const k = state.keepsakes;
  const today = dayIndex(state.tick);
  const late = hourOf(state.tick) >= KEEPSAKES.goneHour ? today : today - 1;
  const left = k.orphans.filter((o) => o.until > late);
  if (left.length === k.orphans.length) return false;
  for (const o of k.orphans) if (o.until <= late) k.lost += o.memories.length;
  k.orphans = left;
  return true;
}
