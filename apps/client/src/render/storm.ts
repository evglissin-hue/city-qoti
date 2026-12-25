// Thunder. In a storm the light goes white and violet for a blink, every quarter of a minute or so: the
// whole valley in two paints, a bolt standing over the hills, and a glow that dies away behind the cloud. Pure, from
// the clock and a hash, so a test can hold it to what is safe to look at: never more than two beats in a
// stroke and never two strokes within eight seconds (three flashes in a second is where harm begins, WCAG
// 2.3.1), and with calm or reduced motion no flash and no bolt, only the slow glow.
import { Vector4 } from 'three';
import { hash2 } from './coords';

export interface Thunder {
  /** 0 to 1: how far the valley is in the bolt's light. */
  flash: number;
  /** 0 to 1: the glow behind the cloud. */
  glow: number;
  /** 0 to 1: the bolt itself. */
  bolt: number;
  /** Which way it stands (radians from +z toward +x), and the number its shape is drawn from. */
  bearing: number;
  seed: number;
}

/** Seconds from one chance of a stroke to the next; about three in four are taken. */
export const THUNDER_EVERY = 13;

const NONE: Thunder = { flash: 0, glow: 0, bolt: 0, bearing: 0, seed: 0 };

/** A beat of light: up in `rise` seconds, then dying away. */
function beat(u: number, rise: number, fall: number): number {
  if (u < 0) return 0;
  return u < rise ? u / rise : Math.exp(-(u - rise) / fall);
}

/** The storm's light at `t` seconds of the ambient clock, for a storm of strength 0 to 1. */
export function thunderAt(t: number, storm: number, calm: boolean): Thunder {
  if (storm <= 0.05) return NONE;
  const k = Math.floor(t / THUNDER_EVERY);
  if (hash2(k, 7, 3) < 0.26) return NONE;
  // Somewhere in the first few seconds of its turn, so they never come like a clock.
  const u = t - k * THUNDER_EVERY - 0.5 - 4 * hash2(k, 11, 5);
  if (u < 0 || u > 4) return NONE;
  const bearing = hash2(k, 17, 9) * Math.PI * 2;
  const seed = hash2(k, 23, 13);
  const slow = u < 2.6 ? Math.sin((Math.PI * u) / 2.6) ** 2 : 0;
  if (calm) return { flash: 0, glow: 0.6 * storm * slow, bolt: 0, bearing, seed };
  const near = 0.55 + 0.45 * hash2(k, 29, 1);
  const light = beat(u, 0.05, 0.13) + 0.6 * beat(u - 0.3, 0.05, 0.3);
  const flash = Math.min(1, light) * storm * near;
  return {
    flash: flash < 0.02 ? 0 : flash,
    glow: storm * Math.max(0.8 * beat(u, 0.1, 0.8), 0.35 * slow),
    bolt: u < 0.75 ? Math.min(1, light * 1.4) * storm : 0,
    bearing,
    seed,
  };
}

/** The bolt for the weather's draw (layers/weather.ts): x its bearing, y its seed, z how bright, w unused. */
export const BOLT = { value: new Vector4() };
