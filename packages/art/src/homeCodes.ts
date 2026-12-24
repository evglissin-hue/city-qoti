// Homes by the hour, as codes in the `glow` attribute the world material reads (the client's
// render/homes.ts). A window's shutters are drawn twice, open and closed, and a washing line's
// clothes are drawn on it; the material shows one or the other by the hour and the weather, with no
// geometry rebuilt and no work on the CPU. Codes above 5 never light: the night glow reads them as 0.
//
// The low codes (read by the night glow in apps/client/src/render/material.ts, the gallery's copy of it
// and the tests that pin them):
//   0     no glow
//   1     a window pane: lit on a share of windows by the hour (and a candle behind it)
//   1.25  a shop's pane: lit through the evening, whichever windows are, while the shop has its lamp burning
//   2     a lantern flame: always on at night, the era's flame color, flickers, blooms
//   3     a lamp the lamplighter lit: a flame that burns from dusk (lamplight.ts)
//   4     P9A, a lit dial (GLOW_DIAL): a steady, soft ivory backlight for a flat face, such as the
//         town hall's clock. Never flickers, never takes the era's flame color, stays under the bloom
//         (a flame code on a flat panel read as a blown-out orange square)
//   5     a level pennant: no light, a faint lift of its own color at night
//
//   6 + 0.9 * phase   an open shutter leaf (hidden once its window is shut)
//   7 + 0.9 * phase   a closed shutter (shown once its window is shut)
//   9 + 0.9 * phase   the seam of light round a closed shutter (shown with it, glowing at night)
//   8 + 0.1 * wash + 0.089 * line / 0.6   washing on a line: `wash` (0 to 9) picks the days it is
//                     out, `line` (kit-local height of the line, 0 to 0.6 tiles) where it hangs from,
//                     so the wind lifts each cloth more the further below the line
//
//   10 + 0.9 * phase  a door shut (hidden while it stands ajar)
//   11 + 0.9 * phase  the same door ajar, and the lit hall behind it (shown on a warm evening)
//
// `phase` (0 to 1) is the window's place in the dusk: a window shuts once the share of shut windows
// passes it, so a street closes up one window at a time.

/** A shop's window: always one of the lit ones while a street's windows are (a pane, so under 1.5). */
export const GLOW_SHOP = 1.25;

/** A lit dial: a flat face lit softly and steadily from behind at night (the town hall's clock). */
export const GLOW_DIAL = 4;

/** An open shutter leaf. */
export const GLOW_SHUTTER_OPEN = 6;
/** A closed shutter. */
export const GLOW_SHUTTER_SHUT = 7;
/** Washing on a line. */
export const GLOW_WASHING = 8;
/** The warm seam round a closed shutter: shown with it, lit at night (a room behind it). */
export const GLOW_SHUTTER_SEAM = 9;

/** A door shut, and the same door standing ajar with the hall behind it. */
export const GLOW_DOOR_SHUT = 10;
export const GLOW_DOOR_AJAR = 11;
/** The most doors in a street that stand ajar at once: only a door whose phase is under it is drawn both ways. */
export const DOORS_AJAR = 0.24;

/** The glow code of a door: standing `ajar` or shut, at the door's phase (0 to 1). */
export function doorGlow(ajar: boolean, phase: number): number {
  return (ajar ? GLOW_DOOR_AJAR : GLOW_DOOR_SHUT) + Math.min(Math.max(phase, 0), 0.999) * 0.9;
}

/** Whether a face is a door's, shut or ajar. */
export const isDoor = (glow: number): boolean => glow > GLOW_DOOR_SHUT - 0.05;

/** Whether a face shows only while its door stands ajar: whoever measures a house front looks past it. */
export const isAjar = (glow: number): boolean => glow > GLOW_DOOR_AJAR - 0.05 && glow < GLOW_DOOR_AJAR + 0.95;

/** A 0 to 1 hash of three numbers (kit-local spots), stable across builds and seats. */
export function spotHash(a: number, b: number, c: number): number {
  let h = Math.imul(Math.round(a * 997) | 0, 0x9e3779b1) ^ Math.imul(Math.round(b * 991) | 0, 0x85ebca6b);
  h = Math.imul(h ^ Math.imul(Math.round(c * 983) | 0, 0xc2b2ae35), 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The glow code of the lit seam round a closed shutter, at the window's phase (0 to 1). */
export function seamGlow(phase: number): number {
  return GLOW_SHUTTER_SEAM + Math.min(Math.max(phase, 0), 0.999) * 0.9;
}

/** The glow code of a shutter: `open` leaves or the `shut` panel, at the window's phase (0 to 1). */
export function shutterGlow(shut: boolean, phase: number): number {
  const p = Math.min(Math.max(phase, 0), 0.999);
  return (shut ? GLOW_SHUTTER_SHUT : GLOW_SHUTTER_OPEN) + p * 0.9;
}

/** The most a line's height can be (kit-local tiles) in a washing code. */
export const WASHING_LINE_MAX = 0.6;

/** The glow code of washing: `wash` 0 to 9 (its days out), `line` the line's kit-local height. */
export function washingGlow(wash: number, line: number): number {
  const w = Math.min(Math.max(Math.floor(wash), 0), 9);
  const d = Math.min(Math.max(line / WASHING_LINE_MAX, 0), 1);
  return GLOW_WASHING + w * 0.1 + d * 0.089;
}

/** Decodes a glow code into its kind and fields (for tests and the gallery). */
export function decodeHomeGlow(
  glow: number,
):
  { kind: 'open' | 'shut' | 'seam'; phase: number } | { kind: 'washing'; wash: number; line: number } | null {
  if (glow < 5.5) return null;
  const code = Math.floor(glow + 1e-4);
  const f = glow - code;
  if (code === GLOW_SHUTTER_OPEN || code === GLOW_SHUTTER_SHUT || code === GLOW_SHUTTER_SEAM)
    return {
      kind: code === GLOW_SHUTTER_SHUT ? 'shut' : code === GLOW_SHUTTER_SEAM ? 'seam' : 'open',
      phase: f / 0.9,
    };
  if (code === GLOW_WASHING) {
    const wash = Math.floor(f * 10 + 1e-4);
    return {
      kind: 'washing',
      wash,
      line: Math.min(1, Math.max(0, (f * 10 - wash) / 0.89)) * WASHING_LINE_MAX,
    };
  }
  return null;
}
