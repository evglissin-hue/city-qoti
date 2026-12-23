// The day's wind (docs/build/i4-wave-notes.md, Ruling 20): which way it blows and how hard, from the
// valley's seed, the day and the day's weather. Each valley has a prevailing wind, a step either side
// of an easterly drift (the client's old westerly blew toward the east), that veers a step on some
// days. A steam mill's smoke drifts with it (systems/steam) and V5B's one wind follows it. No
// trigonometry: eight compass steps, 0 north, then clockwise.
import type { WeatherKind, WindView, WorldState } from '../../contracts';
import { cyrb128 } from '../../rng/cyrb128';
import { dayIndex } from '../economy/time';
import { seasonTerm } from '../hand/api';

/** The way the wind blows toward with no seed to lean it: east. */
const DRIFT = 2;
/** Strength by today's weather (0 still to 3 a gale), before the day's gusts. */
const STRENGTH: ReadonlyMap<WeatherKind, number> = new Map<WeatherKind, number>([
  ['clear', 1],
  ['cloudy', 1],
  ['fog', 0],
  ['heat', 0],
  ['rain', 2],
  ['snow', 1],
  ['storm', 3],
]);

let lastSeed = '';
let lastSeedHash = 0;

function seedHash(seed: string): number {
  if (seed !== lastSeed) {
    lastSeed = seed;
    lastSeedHash = cyrb128(`wind:${seed}`)[0]! >>> 0;
  }
  return lastSeedHash;
}

/** A 32-bit mix of two integers (the day's draw; no RNG stream is spent). */
function mix(a: number, b: number): number {
  let h = Math.imul(a ^ (b + 0x9e3779b9), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The way the wind blows on a day (0 north, then clockwise): the weather moves only its strength. */
export function windDirOn(state: WorldState, day: number): number {
  const seed = seedHash(state.seed);
  const prevailing = (DRIFT + (seed % 3) - 1 + 8) & 7;
  // Most days keep the prevailing wind; one in four veers a step either way.
  const r = mix(seed, day) & 7;
  const veer = r === 6 ? 1 : r === 7 ? -1 : 0;
  return (prevailing + veer + 8) & 7;
}

/** The valley's wind today. */
export function windOf(state: WorldState): WindView {
  const seed = seedHash(state.seed);
  const h = mix(seed, dayIndex(state.tick));
  const base = STRENGTH.get(state.weather.today) ?? 1;
  // A gusty day on open weather: one stronger, never past a gale, never on a still day.
  const gust = base > 0 && base < 3 && ((h >>> 3) & 3) === 0 ? 1 : 0;
  // A season can blow all the way through (the 'gale' term), whatever the sky is doing.
  const strength = seasonTerm(state, 'gale') ? 3 : base + gust;
  return { dir: windDirOn(state, dayIndex(state.tick)), strength };
}
