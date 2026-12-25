// The air over the valley, the weather's and the hour's moments: a rain day's shower that comes over
// in the morning and ends in the afternoon (a shelf of cloud before it; broken cloud, wet ground, mist
// and, now and then, a rainbow after), cloud shadows on a
// part-cloudy day, mist at dawn, after rain and on autumn evenings, and light shafts at the golden
// hour. Pure functions of what both laptops share (the weather kind, the day, the hour), so both
// see the same sky; the renderer applies them on its light step (lighting.ts `AIR`, `CLOUD`), so a
// still frame folds them in and never restarts.
import { calendar, type WeatherKind } from '@qoti/sim';
import { hash2 } from './coords';
import type { WeatherLook } from './seasons';

function ramp(x: number, a: number, b: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * The hour a rain day's shower ends (13:00 to 17:30, by the day), or null for any other kind. A
 * storm blows all day; a rain day clears in the afternoon, so its evening is the best light there is.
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

/** A rain day's shower, in hours of the day. */
export interface Shower {
  /** The shelf of cloud shows over the hills the wind comes from. */
  gathers: number;
  /** The first drops. */
  starts: number;
  /** The last ones: the shower moves on over the far hills. */
  ends: number;
}

/**
 * Today's shower, or null on a day without one. The morning of a rain day is fair with a few clouds; the
 * shelf comes over in the two hours before the first drops, which fall between nine and eleven.
 */
export function showerOf(kind: WeatherKind | null | undefined, day: number): Shower | null {
  const ends = showerEndAt(kind, day);
  if (ends === null) return null;
  const starts = Math.min(9 + 2 * hash2(day, 67, 13), ends - 3);
  return { gathers: starts - 2.25, starts, ends };
}

/** The day the air's moments are seeded from (a number of its own for every day of a valley). */
export function airDayOf(cal: { year: number; season: number; day: number }): number {
  return (cal.year - 1) * 4096 + cal.season * 128 + cal.day;
}

/**
 * The day's weather as somebody standing in it would call it at a tick: a rain day is only cloudy before its
 * shower and after it, and what a storm brings in winter is snow. Umbrellas and the sound of rain go by
 * this, so nobody hears rain under a blue sky, or on a white street.
 */
export function weatherAtTick(
  kind: WeatherKind | null | undefined,
  tick: number,
): WeatherKind | null | undefined {
  if (kind !== 'rain' && kind !== 'storm') return kind;
  const cal = calendar(tick);
  if (kind === 'storm') return cal.season === 3 ? 'snow' : kind;
  const s = showerOf(kind, airDayOf(cal))!;
  const hour = cal.hour + cal.minute / 60;
  return hour >= s.starts && hour < s.ends ? kind : 'cloudy';
}

/** Hours since today's shower ended (negative while it rains), or null on a day without one. */
export function sinceShower(kind: WeatherKind | null | undefined, day: number, hour: number): number | null {
  const end = showerEndAt(kind, day);
  return end === null ? null : hour - end;
}

/** The weather as it stands at an hour of the day, from the day's kind (`weatherOfDay`). */
export interface HoursWeather {
  look: WeatherLook;
  /** How wet the ground, the roofs and the leaves are: with the rain, and after it as they dry. */
  wet: number;
  /** The shelf of cloud before a shower: 0 not in sight, 1 overhead. It stays 1 while it rains. */
  shelf: number;
  /** The shower that has moved on, standing over the far hills: 1 as it leaves, 0 gone. */
  gone: number;
}

/** How much of a fog day's bank is left while the sun is up: enough to know the day by, and a street under it. */
export const FOG_LIFTED = 0.3;

/**
 * How thick a fog day's bank lies at an hour (0 to 1, of the day's own fog). All of it from the evening to
 * eight in the morning; then the sun works through it, and from half past ten it is a veil in the hollows
 * with the lanes and the yards plain under it, until it gathers again as the light goes.
 */
export function fogAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return 1 - (1 - FOG_LIFTED) * ramp(h, 8, 10.5) * (1 - ramp(h, 16.5, 19.5));
}

/**
 * The weather's look at an hour of the day. Two kinds of day have a story. A rain day: a fair morning, a
 * shelf of cloud and a rising wind, rain that comes in over half an hour and falls in waves, and then the
 * cloud breaking from the side the wind comes from while everything still shines. What fell takes three
 * hours to dry, most of the shine in the first. A fog day: a bank that lifts by the middle of the morning
 * and comes back with the dusk (`fogAt`). Any other day is its look from end to end.
 */
export function weatherOfDay(
  look: WeatherLook,
  kind: WeatherKind | null | undefined,
  day: number,
  hour: number,
): HoursWeather {
  if (kind === 'fog') {
    const lying = fogAt(hour);
    const fog = look.fog * lying;
    // The cloud thins with the bank, so the middle of the day has a sun in it.
    return {
      look: { ...look, fog, overcast: look.overcast * (0.5 + 0.5 * lying) },
      wet: 0,
      shelf: 0,
      gone: 0,
    };
  }
  const s = showerOf(kind, day);
  if (!s) return { look, wet: look.rain, shelf: 0, gone: 0 };
  if (hour < s.starts) {
    const shelf = ramp(hour, s.gathers, s.starts);
    const overcast = 0.2 + (look.overcast - 0.2) * shelf * shelf;
    return { look: { ...look, rain: 0, overcast }, wet: 0, shelf, gone: 0 };
  }
  if (hour < s.ends) {
    // Waves some forty minutes apart; never less than two thirds of the day's rain between them.
    const wave = 0.84 + 0.16 * Math.sin((hour - s.starts) * 9.2 + day);
    const falls = ramp(hour, s.starts - 0.1, s.starts + 0.5) * (1 - 0.55 * ramp(hour, s.ends - 0.5, s.ends));
    return {
      look: { ...look, rain: look.rain * wave * falls },
      wet: look.rain * ramp(hour, s.starts - 0.1, s.starts + 0.6),
      shelf: 1,
      gone: 0,
    };
  }
  const since = hour - s.ends;
  return {
    look: { ...look, rain: 0, overcast: look.overcast + (0.1 - look.overcast) * ramp(since, -0.4, 1.6) },
    wet: look.rain * (1 - 0.45 * ramp(since, 0.4, 1.5)) * (1 - ramp(since, 1, 3)),
    shelf: 0,
    gone: 1 - ramp(since, 0, 2),
  };
}

/**
 * The edge of a shower's cloud on the land: where it stands along the wind (tiles from the middle of the
 * valley, downwind positive), how much of the sun it takes, and whether the shade lies upwind of it (the
 * shelf coming, 1) or downwind (the shower leaving, -1). The shade crosses the valley ahead of the rain and
 * the sun comes back the same way behind it.
 */
export function cloudEdgeAt(w: Pick<HoursWeather, 'shelf' | 'gone'>): {
  along: number;
  shade: number;
  side: 1 | -1;
} {
  const reach = 150;
  if (w.shelf > 0) return { along: -reach + 2 * reach * w.shelf, shade: 0.72, side: 1 };
  // The sun is back on the town within the half hour; the shower stands on the hills a good while longer.
  if (w.gone > 0) return { along: reach - 2 * reach * ramp(w.gone, 0.6, 1), shade: 0.6, side: -1 };
  return { along: 0, shade: 0, side: 1 };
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

/**
 * The first sun on frost, or on dew (0 to 1): points of light in the grass for the hour and a half after the
 * light has reached the valley floor, brightest on a clear winter morning, a few on a clear one in spring or
 * summer. None under cloud.
 */
export function glintAt(hour: number, season: number, overcast: number, wind: number): number {
  const h = ((hour % 24) + 24) % 24;
  const k = ramp(h, 6.4, 7) * (1 - ramp(h, 8.4, 9.75)) * (1 - ramp(overcast, 0.15, 0.4));
  const much = season === 3 ? 1 : season === 2 ? 0.6 : 0.45;
  return Math.round(k * much * (1 - 0.6 * ramp(wind, 0.35, 0.8)) * 32) / 32;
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
    strength: Math.round(0.48 * k * (1 - 0.6 * night) * 64) / 64,
    cover: Math.min(0.75, 0.3 + 0.45 * overcast),
  };
}

/** Clouds in the sky (0 a few fair-weather puffs, 1 a gray lid), from the overcast. */
export function skyCoverAt(overcast: number): number {
  return Math.min(1, overcast * 1.15);
}

/** Cloud shadows' drift downwind, in tiles a second (they run on the clock that stops at rest). */
export const CLOUD_SPEED = 2.4;
