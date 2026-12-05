// P5D: the air over the valley, the weather's and the hour's moments: a rain day's shower that ends
// in the afternoon (broken cloud, wet ground, mist and, now and then, a rainbow), cloud shadows on a
// part-cloudy day, mist at dawn, after rain and on autumn evenings, and light shafts at the golden
// hour. Pure functions of what both laptops share (the weather kind, the day, the hour), so both
// see the same sky; the renderer applies them on its light step (lighting.ts `AIR`, `CLOUD`), so a
// still frame folds them in and never restarts.
import type { WeatherKind } from '@qoti/sim';
import { hash2 } from './coords';
import type { WeatherLook } from './seasons';

function ramp(x: number, a: number, b: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * The hour a rain day's shower ends (13:00 to 17:30, by the day), or null for any other kind. A
 * storm blows all day; a rain day clears in the afternoon, so its evening has the after-rain look.
 */
export function showerEndAt(kind: WeatherKind | null | undefined, day: number): number | null {
  if (kind !== 'rain') return null;
  return showerPin ?? 13 + 4.5 * hash2(day, 41, 3);
}

/** Debug only (the renderer's `?debug&shower=15`): every rain day's shower ends then, with a bow. */
let showerPin: number | null = null;
export function pinShower(hour: number | null): void {
  showerPin = hour;
}

/** Hours since today's shower ended (negative while it rains), or null on a day without one. */
export function sinceShower(kind: WeatherKind | null | undefined, day: number, hour: number): number | null {
  const end = showerEndAt(kind, day);
  return end === null ? null : hour - end;
}

/**
 * The weather's look once the shower has passed: the rain stops and the cloud breaks to a
 * part-cloudy sky, and `wet` is how wet the ground stays (drying over two and a half hours).
 */
export function afterShower(
  look: WeatherLook,
  kind: WeatherKind | null | undefined,
  day: number,
  hour: number,
): { look: WeatherLook; wet: number } {
  const since = sinceShower(kind, day, hour);
  if (since === null || since < 0) return { look, wet: look.rain };
  const wet = look.rain * 0.75 * (1 - ramp(since, 0, 2.5));
  return { look: { ...look, rain: 0, overcast: 0.4 }, wet };
}

/**
 * A rainbow's strength (0 to 1): rare, short and soft. Only in the three quarters of an hour after a
 * shower ends, on about half the rain days, with the sun up but under 38 degrees (the bow sits 42
 * degrees from the point opposite the sun, so a high sun sinks it below the horizon). `sunY` is the
 * sun direction's height (sin of its elevation).
 */
export function rainbowAt(
  kind: WeatherKind | null | undefined,
  day: number,
  hour: number,
  sunY: number,
  night: number,
): number {
  const since = sinceShower(kind, day, hour);
  if (since === null || since < 0 || since > 0.75) return 0;
  if (showerPin === null && hash2(day, 53, 7) >= 0.5) return 0;
  if (night > 0.3 || sunY < 0.04 || sunY > 0.62) return 0;
  const bell = ramp(since, 0, 0.12) * (1 - ramp(since, 0.45, 0.75));
  return bell * (1 - ramp(sunY, 0.45, 0.62)) * ramp(sunY, 0.04, 0.12);
}

/**
 * Low mist (0 to 1): pooling over the river and in the hollows before dawn and burning off by mid
 * morning, after a shower for a couple of hours, and thinly on an autumn evening. Fog days have
 * their own haze; mist adds little to them.
 */
export function mistAt(
  hour: number,
  season: number,
  since: number | null,
  fog: number,
  storm: number,
): number {
  const h = ((hour % 24) + 24) % 24;
  const dawn = ramp(h, 3.5, 5.5) * (1 - ramp(h, 7.5, 10));
  const rain = since !== null && since >= 0 ? 0.75 * ramp(since, 0, 0.4) * (1 - ramp(since, 1, 3)) : 0;
  const autumn = season === 2 ? 0.45 * (h >= 12 ? ramp(h, 17.5, 20) : 1 - ramp(h, 0, 3.5)) : 0;
  const m = Math.max(dawn, rain, autumn) * (1 - 0.6 * fog) * (1 - storm);
  return Math.round(m * 32) / 32;
}

/** Light shafts in the haze (0 to 1): the golden hour's, and a lesser dawn's, under a broken sky at most. */
export function shaftsAt(hour: number, overcast: number): number {
  const h = ((hour % 24) + 24) % 24;
  const golden = ramp(h, 16.6, 17.6) * (1 - ramp(h, 18.9, 19.6));
  const dawn = 0.6 * ramp(h, 6.1, 6.7) * (1 - ramp(h, 7.6, 8.6));
  const s = Math.max(golden, dawn) * (1 - ramp(overcast, 0.45, 0.8));
  return Math.round(s * 32) / 32;
}

/**
 * Cloud shadows on the ground (`strength`, the share of the sun they take at most, and `cover`, the
 * share of the valley under them): none under a clear sky or a full overcast, where the sun is
 * already soft; most on a part-cloudy day. The moon casts them faintly.
 */
export function cloudShadeAt(overcast: number, night: number): { strength: number; cover: number } {
  const k = ramp(overcast, 0.08, 0.32) * (1 - ramp(overcast, 0.7, 0.95));
  return {
    strength: Math.round(0.68 * k * (1 - 0.6 * night) * 64) / 64,
    cover: Math.min(0.75, 0.3 + 0.45 * overcast),
  };
}

/** Clouds in the sky (0 a few fair-weather puffs, 1 a grey lid), from the overcast. */
export function skyCoverAt(overcast: number): number {
  return Math.min(1, overcast * 1.15);
}

/** Cloud shadows' drift downwind, in tiles a second (they run on the clock that stops at rest). */
export const CLOUD_SPEED = 2.4;
