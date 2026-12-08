// P7E kites: on windy fair days in spring and autumn, children at play fly kites instead of their
// usual game. The day and the hour decide it from the shared Mirror (`kiteWeather`, pure), a child
// stands with their back to the wind holding the line (`kiteFlyer`, used by the pose in
// render/doingPoses.ts and by the wind toys layer that draws the kite), and the kite rides downwind
// of them on a long line, lifting and bobbing with the gusts that cross the grass (`kiteAt`).
import { calendar } from '@qoti/sim';
import type { WeatherKind } from '@qoti/sim';
import { hash2 } from './coords';
import { weatherLookFor } from './seasons';
import { gustAt, windAt } from './wind';

/** The wind's strength (render/wind.ts `windAt`, 0 to 1) from which kites come out. */
export const KITE_WIND = 0.5;
/** A group flies at most this many kites; the rest of the children watch. */
export const KITES_PER_GROUP = 2;

/**
 * Whether children fly kites at this tick: spring or autumn, a fair day (clear or cloudy), between
 * 9 and 18, with the day's wind at `KITE_WIND` or more. Pure: the same on both seats.
 */
export function kiteWeather(tick: number, today: WeatherKind | null | undefined): boolean {
  const cal = calendar(tick);
  if (cal.season !== 0 && cal.season !== 2) return false;
  if (today !== 'clear' && today !== 'cloudy') return false;
  const hour = cal.hour + cal.minute / 60;
  if (hour < 9 || hour >= 18) return false;
  // The air's day (renderer.ts `airDay`): the wind the grass and the vanes show.
  const airDay = (cal.year - 1) * 4096 + cal.season * 128 + cal.day;
  return windAt(weatherLookFor(today, false), airDay, hour).gust >= KITE_WIND;
}

/** The wind the kites fly in: the env's, set by the wind toys layer each frame (the way it blows, its gusts). */
export const kiteWind = { x: 0.79, z: 0.61, gust: 0.6 };

/** What a kite's flyer needs of the game's plan (doingPoses.ts `GamePlan`). */
export interface KiteGroup {
  cx: number;
  cz: number;
  n: number;
  index: number;
  key: number;
}

/** Where a kite's flyer stands (tiles) and the way they face: side by side across the wind, looking downwind at the kite. */
export function kiteFlyer(g: KiteGroup): { x: number; z: number; heading: number } {
  const flyers = Math.min(g.n, KITES_PER_GROUP);
  const across = (g.index - (flyers - 1) / 2) * 0.7;
  return {
    x: g.cx - kiteWind.z * across,
    z: g.cz + kiteWind.x * across,
    heading: Math.atan2(kiteWind.x, kiteWind.z),
  };
}

/**
 * A kite at a time (seconds), from its flyer's hand: tiles downwind, across the wind and up, and how
 * taut the line is (0 slack to 1). It climbs with the wind, dips in a lull and swings from side to side.
 */
export function kiteAt(
  key: number,
  index: number,
  handX: number,
  handZ: number,
  t: number,
): { out: number; side: number; up: number; taut: number } {
  const seed = key * 3 + index;
  const line = 2.3 + 0.9 * hash2(seed, 5, 709);
  // The gust where the kite flies, a little ahead of the child's.
  const g = gustAt(
    handX + kiteWind.x * 2,
    handZ + kiteWind.z * 2,
    t,
    { x: kiteWind.x, y: kiteWind.z },
    kiteWind.gust,
  );
  const lift = Math.min(1, 0.35 + kiteWind.gust * 0.6 + g * 0.5);
  const p = hash2(seed, 7, 719) * 6.283;
  const angle = 0.5 + 0.5 * lift + Math.sin(t * 0.9 + p) * 0.05;
  return {
    out: Math.cos(angle) * line,
    side: Math.sin(t * 0.55 + p) * 0.45 + Math.sin(t * 1.7 + p * 2) * 0.12 * (1.2 - lift),
    up: Math.sin(angle) * line + Math.sin(t * 2.3 + p) * 0.06,
    taut: lift,
  };
}
