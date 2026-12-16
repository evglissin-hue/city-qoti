// The scout (P12C; docs/build/cycle-p12-one-valley.md): at dusk on the eve of a raid a stranger walks
// from the raid's side to the richest store's door and back, on the way the band's first raider would
// take, and is judged at 20:30 by the ground he crossed. He is view only, like the circus's visitors:
// nothing about him is saved, and where he is at any tick is worked out from the tick and his way.
// The judgment writes one sign (`scout-seen` or `scout`) to the scheduled raid; seen, the band is
// smaller. The way is the raids' own plan (`firstRaiderPath`), memoized on what it reads.
import { content, scoutWords } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_HOUR, WATCHED_NOW } from '../../constants';
import type { ScheduledRaid, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { dayIndex, tickOfDay } from '../economy/time';
import { raiderGrid } from '../raids/grid';
import { firstRaiderPath, raidTargets, sideName } from '../raids/run';
import { raidStartTick } from './api';
import { watchedTiles } from './watched';

const S = MAP_SIZE;

/** He sets out from the raid's side at 19:00 _(tune)_ (ticks since midnight). */
export const SCOUT_SETS_OFF = 19 * TICKS_PER_HOUR;
/** He is judged at 20:30, back at the edge of the woods _(tune)_. */
export const SCOUT_JUDGED = 20 * TICKS_PER_HOUR + TICKS_PER_HOUR / 2;
/** Watched tiles on his way out for him to have been seen _(tune)_. */
export const SCOUT_SEEN_TILES = 6;
/** Raiders fewer tomorrow when he was seen _(tune)_ (never under RAIDERS_MIN). */
export const SCOUT_DETERRED = 2;

/** The scout's sign ids, written once each eve (never both). */
export const SCOUT_SIGNS = ['scout', 'scout-seen'] as const;

/** True when the raid's signs hold the scout's reading, seen or not. */
export function scouted(r: ScheduledRaid): boolean {
  return r.signs.includes('scout') || r.signs.includes('scout-seen');
}

/**
 * The raid the scout walks for tonight: shown, coming tomorrow at dusk, no raid on the map, in a
 * standard valley off Peaceful. Null otherwise.
 */
export function scoutRaid(state: WorldState): ScheduledRaid | null {
  if (!isStandard(state) || state.settings.threat === 'peaceful' || state.raid) return null;
  const r = state.threats.scheduled;
  if (!r || state.tick < r.telegraphTick) return null;
  if (dayIndex(raidStartTick(r)) !== dayIndex(state.tick) + 1) return null;
  return r;
}

interface Way {
  key: string;
  tiles: number[];
}

const ways = new WeakMap<WorldState, Way>();

/**
 * The scout's way out: the band's first raider's planned path from `side` to the richest store's
 * door, on the state as it stands (`firstRaiderPath`). Memoized on the side, the store and the
 * raiders' grid; empty with no store worth robbing. Read only: callers must not change it.
 */
export function scoutWay(state: WorldState, side: ScheduledRaid['side']): readonly number[] {
  const target = raidTargets(state)[0];
  if (!target) return [];
  const key = `${side}:${target.id}:${target.x}:${target.z}:${raiderGrid(state).epoch}`;
  const hit = ways.get(state);
  if (hit && hit.key === key) return hit.tiles;
  const tiles = firstRaiderPath(state, side);
  ways.set(state, { key, tiles });
  return tiles;
}

/** Tiles of his way out that somebody has eyes on right now (WATCHED_NOW). */
export function scoutWatched(state: WorldState, way: readonly number[]): number {
  const flags = watchedTiles(state);
  let n = 0;
  for (const t of way) if (flags[t]! & WATCHED_NOW) n++;
  return n;
}

/**
 * Where the scout is now: his tile and position along his way, there and back between 19:00 and
 * 20:30 on the eve, or null when he is not out. Out in the first half, back in the second; he keeps
 * an even pace so the walk fits the evening whatever its length. View only (floats are fine).
 */
export function scoutAt(
  state: WorldState,
): { x: number; z: number; tile: number; heading: [number, number]; way: readonly number[] } | null {
  const tod = tickOfDay(state.tick);
  if (tod < SCOUT_SETS_OFF || tod >= SCOUT_JUDGED) return null;
  const r = scoutRaid(state);
  if (!r || scouted(r)) return null;
  const way = scoutWay(state, r.side);
  if (way.length < 2) return null;
  const half = (SCOUT_JUDGED - SCOUT_SETS_OFF) / 2;
  const t = tod - SCOUT_SETS_OFF;
  const back = t >= half;
  const f = back ? (2 * half - t) / half : t / half;
  const last = way.length - 1;
  const pos = Math.min(last, f * last);
  const i = Math.min(last - 1, Math.floor(pos));
  const a = way[i]!;
  const b = way[i + 1]!;
  const k = pos - i;
  const ax = (a % S) + 0.5;
  const az = Math.floor(a / S) + 0.5;
  const bx = (b % S) + 0.5;
  const bz = Math.floor(b / S) + 0.5;
  const x = ax + (bx - ax) * k;
  const z = az + (bz - az) * k;
  const dx = back ? ax - bx : bx - ax;
  const dz = back ? az - bz : bz - az;
  return { x, z, tile: Math.floor(z) * S + Math.floor(x), heading: [dx, dz], way };
}

/**
 * The footprints the unseen scout left: his way while the raid's signs hold `scout`, until the raid
 * comes. Undefined otherwise (ThreatView.scoutPath).
 */
export function scoutPrints(state: WorldState): number[] | undefined {
  const r = state.threats.scheduled;
  if (!r || state.raid || state.tick < r.telegraphTick || !r.signs.includes('scout')) return undefined;
  const way = scoutWay(state, r.side);
  return way.length > 0 ? [...way] : undefined;
}

/** The store he asked after, in words ("storehouse"), or the stores. */
function storeWord(state: WorldState): string {
  const b = raidTargets(state)[0];
  const name = b ? content.buildingById.get(b.def)?.name : undefined;
  return name ? name.toLowerCase() : 'stores';
}

/**
 * The evening edition's line about him on the eve he walked (`day` is the evening's day index), or
 * null. Pure: both seats read the same.
 */
export function scoutNews(state: WorldState, day: number): string | null {
  const r = state.threats.scheduled;
  if (!r || state.raid || dayIndex(raidStartTick(r)) !== day + 1) return null;
  const side = sideName(r.side);
  if (r.signs.includes('scout-seen'))
    return scoutWords.seen.replace('{store}', storeWord(state)).replace('{side}', side);
  if (r.signs.includes('scout')) return scoutWords.unseen.replace('{side}', side);
  return null;
}
