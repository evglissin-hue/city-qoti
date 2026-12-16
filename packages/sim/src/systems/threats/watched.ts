// Watched ground (P12.0; docs/build/cycle-p12-one-valley.md): where the town has eyes. Derived, never
// saved: one byte of WATCHED flags a tile, a pure function of saved state at the tick it is read, and
// memoized by tick and turn as occupancy is (a raid reads it every tick; nobody else pays for it).
//
// A tile is watched when:
//   - `lit`: it is on or next to a lantern lit tonight (the raids' own `litTiles`: by the night settled
//     last, so the reading does not flicker by the hour);
//   - `folk`: it is within WATCHED_PLACE_REACH tiles of a place with WATCHED_FOLK folk on its seats or
//     standing there right now;
//   - `post`: it is within WATCHED_POST_REACH tiles of a Watch member out in a raid (guarding or
//     heading off a raider), where they stand;
//   - `tower`: it is in the range of a tower with a crew: the raid's crews during one, and outside a
//     raid the towers the Watch as it stands would crew (the same count, by its members);
//   - `usual`: it is within WATCHED_PLACE_REACH tiles of a place that drew WATCHED_USUAL visitors on
//     the last closed evening. Nobody is there now: it is what tonight should bring, for a judgment
//     made before the evening fills (P12B's homes that stay in, the Threat overlay by day).
// Readers mask the byte: WATCHED_NOW for a raider or the scout, WATCHED_TONIGHT for the evening ahead.
// Reaches are measured as raids measure a tower's (a square, not a diamond).
import { content } from '@qoti/content';
import { MAP_SIZE, WATCHED, WATCHED_NOW, WATCHED_TONIGHT } from '../../constants';
import type { Building, WatchedView, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { placeState } from '../../state/evenings';
import { hourOf } from '../economy/time';
import { placeIndex } from '../places';
import { presentAt } from '../places/occupancy';
import { towerCrews } from '../raids/run';
import { litTiles, towerRange, towers } from './api';

const S = MAP_SIZE;

/** Folk at a place, sitting or standing, for it to watch the ground about it _(tune)_. */
export const WATCHED_FOLK = 6;
/** Visitors on the last closed evening for a place to count as usually watched _(tune)_. */
export const WATCHED_USUAL = 12;
/** Tiles about a place's own that its folk watch _(tune)_. */
export const WATCHED_PLACE_REACH = 2;
/** Tiles about a Watch member out in a raid that they watch _(tune)_. */
export const WATCHED_POST_REACH = 3;

interface Memo {
  tick: number;
  turn: number;
  flags: Uint8Array;
}

const memos = new WeakMap<WorldState, Memo>();

function mark(flags: Uint8Array, x: number, z: number, reach: number, bit: number): void {
  const x0 = Math.max(0, x - reach);
  const x1 = Math.min(S - 1, x + reach);
  const z0 = Math.max(0, z - reach);
  const z1 = Math.min(S - 1, z + reach);
  for (let tz = z0; tz <= z1; tz++) {
    const row = tz * S;
    for (let tx = x0; tx <= x1; tx++) flags[row + tx]! |= bit;
  }
}

/** Visitors of the last closed evening (the evening under way is the last entry until it closes). */
function lastClosed(state: WorldState, visitors: readonly number[]): number {
  const h = hourOf(state.tick);
  const underWay = h >= content.places.eveningHour && h < content.places.homeHour;
  return visitors[visitors.length - (underWay ? 2 : 1)] ?? 0;
}

/** Towers with a crew: the raid's during one, else those the Watch as it stands would crew. */
function crewedTowers(state: WorldState): Building[] {
  if (state.raid) return towerCrews(state).map(([tower]) => tower);
  const tw = towers(state);
  return tw.slice(0, Math.min(tw.length, Math.floor(state.watch.members.length / 2)));
}

function compute(state: WorldState, flags: Uint8Array): void {
  flags.fill(0);
  for (const t of litTiles(state)) flags[t]! |= WATCHED.lit;
  for (const place of placeIndex(state).places) {
    let bit = presentAt(state, place.id) >= WATCHED_FOLK ? WATCHED.folk : 0;
    const row = placeState(state, place.id);
    if (row && lastClosed(state, row.visitors) >= WATCHED_USUAL) bit |= WATCHED.usual;
    if (!bit) continue;
    for (const t of place.tiles) {
      const x = t % S;
      mark(flags, x, (t - x) / S, WATCHED_PLACE_REACH, bit);
    }
  }
  for (const tower of crewedTowers(state)) mark(flags, tower.x, tower.z, towerRange(tower), WATCHED.tower);
  const raid = state.raid;
  if (!raid) return;
  for (const w of raid.watch) {
    if (w.state !== 'guard' && w.state !== 'intercept') continue;
    const r = findById(state.residents, w.resident);
    if (!r || r.inside) continue;
    const x = r.tile % S;
    mark(flags, x, (r.tile - x) / S, WATCHED_POST_REACH, WATCHED.post);
  }
}

/**
 * The watched flags of every tile right now (index z * MAP_SIZE + x). Read only: callers must not
 * write to what it returns, and must not keep it past the tick (the next call reuses the buffer).
 */
export function watchedTiles(state: WorldState): Uint8Array {
  let m = memos.get(state);
  if (!m) {
    m = { tick: -1, turn: -1, flags: new Uint8Array(S * S) };
    memos.set(state, m);
  }
  if (m.tick !== state.tick || m.turn !== state.lastTurn) {
    compute(state, m.flags);
    m.tick = state.tick;
    m.turn = state.lastTurn;
  }
  return m.flags;
}

/**
 * Drops the tick's reading, for a caller that changed what it is made of inside the tick (a lantern
 * lit, a Watch member moved) and reads it again before the tick ends.
 */
export function invalidateWatched(state: WorldState): void {
  const m = memos.get(state);
  if (m) m.tick = -1;
}

/** Somebody has eyes on the tile this tick (light, a crowd, the Watch, a crewed tower). */
export function watchedNow(state: WorldState, tile: number): boolean {
  return (watchedTiles(state)[tile]! & WATCHED_NOW) !== 0;
}

/** The town expects eyes on the tile tonight (light, a place that drew a crowd last evening, the Watch, a tower). */
export function watchedTonight(state: WorldState, tile: number): boolean {
  return (watchedTiles(state)[tile]! & WATCHED_TONIGHT) !== 0;
}

/**
 * Tiles from `tile` to the nearest one whose flags meet `mask`, measured as a square (0 on such a
 * tile), or `limit + 1` when none lies within `limit` tiles.
 */
export function watchedDistance(state: WorldState, tile: number, mask: number, limit: number): number {
  const flags = watchedTiles(state);
  const x = tile % S;
  const z = (tile - x) / S;
  for (let r = 0; r <= limit; r++) {
    const x0 = x - r;
    const x1 = x + r;
    const z0 = z - r;
    const z1 = z + r;
    for (let tz = z0; tz <= z1; tz++) {
      if (tz < 0 || tz >= S) continue;
      const edge = tz === z0 || tz === z1;
      for (let tx = x0; tx <= x1; tx += edge ? 1 : Math.max(1, x1 - x0)) {
        if (tx < 0 || tx >= S) continue;
        if (flags[tz * S + tx]! & mask) return r;
      }
    }
  }
  return limit + 1;
}

/** A copy of the flags for the client (`watched.updated`, WorldView.watched). */
export function watchedView(state: WorldState): WatchedView {
  return { flags: watchedTiles(state).slice() };
}

/** Hours of the evening the view is sent: with footfall's, from the evening's first hour to the walk home. */
export function watchedHour(state: WorldState): boolean {
  const h = hourOf(state.tick);
  return (h >= content.places.eveningHour && h <= content.places.homeHour) || h === 6 || state.raid !== null;
}
