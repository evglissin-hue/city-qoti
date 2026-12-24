// The night watchman (docs/build/cycle-p7d-valley-tune.md). In a Village, from 22:00 to 04:00, a
// watchman with a lantern walks a seeded round of the main streets near the town hall and calls the
// hour: "Ten o'clock, and all's well" (on a wet night, all's mostly well). Never in a storm. Pure: his
// round and his place come from the shared Mirror and the game tick, so both seats see him at the same
// spot; only his walk cycle and the lantern's sway run on the local clock (the layer's).
import { MAP_SIZE, RANKS, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type MeetingView } from '@qoti/sim';
import { hallSpot } from '../audio/bells';
import { valleySeed } from '../audio/settings';
import type { SoundSpot } from './soundSpots';
import { hash2 } from './coords';
import { customIn } from '../state/settled';
import { along, findPath, type MomentReads, type Spot } from './moments';

/** His hours: out at 22:00, home at 04:00 (the next morning). */
export const WATCH_FROM = 22;
export const WATCH_TO = 4;
/** The hours he calls (each once, in its first quarter hour). */
export const CALL_HOURS: readonly number[] = [22, 23, 0, 1, 2, 3];
export const CALL_WINDOW = 0.25;
/** His pace, tiles a tick (a slow, steady walk: about 8 tiles a game hour). */
export const WATCH_PACE = 0.04;
/** How far from the hall his round reaches, tiles: its corners sit between these. */
export const ROUND_NEAR = 6;
export const ROUND_FAR = 22;
/** His calls carry this far (tiles): heard only near the camera. */
export const CALL_RANGE = 16;
/** And this far where the town has settled that he is to be heard. */
export const ALOUD_RANGE = 34;

export interface WatchReads extends MomentReads {
  readonly tick: { readonly value: number };
  readonly town: { readonly value: { rank: string } | null };
  readonly settings: { readonly value: { valleyName: string; townName: string } };
  readonly weather: { readonly value: { today: string } | null };
  /** What the town has settled about its nights, when the reads have it. */
  readonly meeting?: { readonly value: MeetingView | null };
}

/** How the town has asked its watchman to go about it: a word an hour, in his slippers, or for all to hear. */
export type WatchManner = 'usual' | 'hushed' | 'aloud';

export function watchManner(r: Pick<WatchReads, 'meeting'>): WatchManner {
  if (customIn(r, 'let-them-sleep')) return 'hushed';
  return customIn(r, 'hour-called') ? 'aloud' : 'usual';
}

const VILLAGE = RANKS.indexOf('village');

/** The game's night (the day it began on) and hour at a tick: after midnight it is still last night. */
export function nightAt(tick: number): { night: number; hour: number } {
  const t = tick + START_HOUR * TICKS_PER_HOUR;
  const day = Math.floor(t / TICKS_PER_DAY);
  const hour = (t - day * TICKS_PER_DAY) / TICKS_PER_HOUR;
  return { night: hour < 12 ? day - 1 : day, hour };
}

/** Ticks since he set out tonight (22:00), or -1 when he is not out by the clock. */
export function ticksOut(tick: number): number {
  const { night, hour } = nightAt(tick);
  if (!(hour >= WATCH_FROM || hour < WATCH_TO)) return -1;
  const start = night * TICKS_PER_DAY + WATCH_FROM * TICKS_PER_HOUR - START_HOUR * TICKS_PER_HOUR;
  return tick - start;
}

/** Whether the watch is out: a Village or bigger, at night, not in a storm. */
export function watchOut(r: Pick<WatchReads, 'tick' | 'town' | 'weather'>): boolean {
  if (RANKS.indexOf((r.town.value?.rank ?? 'hamlet') as (typeof RANKS)[number]) < VILLAGE) return false;
  if (r.weather.value?.today === 'storm') return false;
  return ticksOut(r.tick.value) >= 0;
}

/** A round: a closed path of tile middles and its cumulative lengths. */
export interface Round {
  path: [number, number][];
  cum: number[];
}

/**
 * Tonight's round: four corners on the roads round the hall (one each way, picked by a hash of the
 * valley's seed and the night), joined by the way a walker goes, back to the first. Null with no
 * hall or too few roads.
 */
export function watchRound(m: WatchReads, night: number): Round | null {
  const hall = hallSpot(m);
  if (!hall) return null;
  const names = m.settings.value;
  const salt = (valleySeed(names.valleyName, names.townName) ^ Math.imul(night + 1, 0x9e3779b1)) | 0;
  const best: ({ x: number; z: number; k: number } | null)[] = [null, null, null, null];
  const cx = Math.floor(hall.x);
  const cz = Math.floor(hall.z);
  for (let dz = -ROUND_FAR; dz <= ROUND_FAR; dz++)
    for (let dx = -ROUND_FAR; dx <= ROUND_FAR; dx++) {
      const d2 = dx * dx + dz * dz;
      if (d2 < ROUND_NEAR * ROUND_NEAR || d2 > ROUND_FAR * ROUND_FAR) continue;
      const x = cx + dx;
      const z = cz + dz;
      if (m.road(x, z) <= 0 || m.occupant(x, z) !== 0) continue;
      // Which way from the hall: east, south, west, north.
      const q = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : dz > 0 ? 1 : 3;
      const k = hash2(x, z, salt) >>> 0;
      const b = best[q];
      if (!b || k < b.k) best[q] = { x, z, k };
    }
  const corners = best.filter((b): b is { x: number; z: number; k: number } => b !== null);
  if (corners.length < 2) return null;
  const path: [number, number][] = [];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    const leg = roadPath(m, [a.x, a.z], [b.x, b.z]) ?? findPath(m, [a.x, a.z], [b.x, b.z], 6000);
    if (!leg) continue;
    for (const p of path.length ? leg.slice(1) : leg) path.push(p);
  }
  if (path.length < 2) return null;
  const cum = [0];
  for (let i = 1; i < path.length; i++)
    cum.push(cum[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]));
  return { path, cum };
}

/** The shortest way between two road tiles on the roads alone (tile middles, ends included), or null. */
export function roadPath(
  m: Pick<WatchReads, 'road' | 'occupant'>,
  from: [number, number],
  to: [number, number],
  limit = 6000,
): [number, number][] | null {
  const S = MAP_SIZE;
  const start = from[1] * S + from[0];
  const goal = to[1] * S + to[0];
  const prev = new Map<number, number>([[start, -1]]);
  const queue = [start];
  for (let i = 0; i < queue.length && i < limit; i++) {
    const t = queue[i]!;
    if (t === goal) {
      const out: [number, number][] = [];
      for (let k = t; k !== -1; k = prev.get(k)!) out.push([(k % S) + 0.5, Math.floor(k / S) + 0.5]);
      return out.reverse();
    }
    const x = t % S;
    const z = (t - x) / S;
    for (let k = 0; k < 4; k++) {
      const nx = k === 0 ? x + 1 : k === 1 ? x - 1 : x;
      const nz = k === 2 ? z + 1 : k === 3 ? z - 1 : z;
      if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
      const n = nz * S + nx;
      if (prev.has(n) || m.road(nx, nz) <= 0 || m.occupant(nx, nz) !== 0) continue;
      prev.set(n, t);
      queue.push(n);
    }
  }
  return null;
}

/** Where he is on his round `out` ticks after setting out: round and round, at his pace. */
export function watchAt(round: Round, out: number): Spot {
  const total = round.cum[round.cum.length - 1]!;
  const d = total > 0 ? (out * WATCH_PACE) % total : 0;
  return along(round.path, round.cum, d);
}

/** The call for an hour: `watch-22`, or `watch-22-wet` on a rainy or snowy night. */
export function callSound(hour: number, weather: string | undefined): string {
  const hh = String(hour).padStart(2, '0');
  return weather === 'rain' || weather === 'snow' ? `watch-${hh}-wet` : `watch-${hh}`;
}

/** The hour he is calling at a tick (inside a call's window), or null. */
export function callHourAt(tick: number): number | null {
  const { hour } = nightAt(tick);
  for (const h of CALL_HOURS) if (hour >= h && hour < h + CALL_WINDOW) return h;
  return null;
}

/** His spot now: the hour's call where he stands, heard only near him. */
export function watchSpots(r: WatchReads, at: Spot | null): SoundSpot[] {
  const manner = watchManner(r);
  if (!at || !watchOut(r) || manner === 'hushed') return [];
  const h = callHourAt(r.tick.value);
  if (h === null) return [];
  const { night } = nightAt(r.tick.value);
  return [
    {
      key: `watchman:call:${night}:${h}`,
      sound: callSound(h, r.weather.value?.today),
      x: at.x,
      z: at.z,
      play: 'once',
      every: [600, 600],
      range: manner === 'aloud' ? ALOUD_RANGE : CALL_RANGE,
      gain: manner === 'aloud' ? 1 : 0.9,
      priority: 3,
    },
  ];
}
