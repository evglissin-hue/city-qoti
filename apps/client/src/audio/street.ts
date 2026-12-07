// P7A: street-level hearing (docs/build/cycle-p7a-world-sounds.md, Direction 3). Below P6C's street
// curve (20 tiles in to the nearest, 4.5) the camera's little world closes in: hearing narrows from
// 12 tiles to 5, the valley-wide beds settle back a few dB, and the near sounds come forward. Pure
// and dependency free, so the render layers' sound spots and the audio side share it cheaply.
import type { WeatherKind } from '@qoti/sim';

/** P6C's street curve (input/camera.ts `STREET_FROM`, `STREET_AT`; a test keeps them equal). */
export const STREET_FROM = 20;
export const STREET_AT = 4.5;
/** Hearing, in tiles: as far as today from STREET_FROM out, this at STREET_AT. */
export const HEARING_OUT = 12;
export const HEARING_STREET = 5;
/** The valley-wide beds settle by this much at the street (a gain; about 4 dB). */
export const BED_SETTLE = 0.63;

/** How far into the street the camera has come: 0 from STREET_FROM out, 1 at STREET_AT. */
export function streetShare(distance: number): number {
  const x = (STREET_FROM - distance) / (STREET_FROM - STREET_AT);
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

/** The least the mix hears, in tiles, along the street curve (12 out, 5 at the street). */
export function streetHearing(distance: number): number {
  return HEARING_OUT + (HEARING_STREET - HEARING_OUT) * streetShare(distance);
}

/**
 * A spot's range at this camera distance: its own out of the street, closing in toward the street's
 * hearing (and a little beyond it, so a sound just out of the circle fades rather than stops).
 */
export function spotRange(range: number, distance: number): number {
  const t = streetShare(distance);
  if (t <= 0) return range;
  return Math.min(range, range + (streetHearing(distance) + 2 - range) * t);
}

/** Small sounds under the rain bed: as the rain would drown them. */
export function wetDamp(weather: WeatherKind | undefined): number {
  return weather === 'storm' ? 0.4 : weather === 'rain' ? 0.6 : 1;
}
