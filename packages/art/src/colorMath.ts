// The kits' color sums, on plain numbers. A home mixes, varies and tints a few thousand colors as it is
// built, and three's Color pays the sRGB curve (a power each way, per channel) for every one of them;
// here the way in is a table of the 256 values a hex channel can have and the way out a search among
// the 256 it can come to. The results are Color's own, to the bit (colorMath.test.ts).

/** Three's two curves, written as it writes them. */
const curveIn = (c: number): number =>
  c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4);
const curveOut = (c: number): number => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055);

/** Linear light for each 8-bit sRGB value. */
const LINEAR = new Float64Array(256);
/** The least linear light that rounds to each 8-bit sRGB value. */
const FLOOR = new Float64Array(257);
for (let i = 0; i < 256; i++) LINEAR[i] = curveIn(i / 255);
FLOOR[0] = -Infinity;
FLOOR[256] = Infinity;
for (let i = 1; i < 256; i++) {
  // The two are not quite each other's inverse, so the edge is found, not worked out.
  let lo = LINEAR[i - 1]!;
  let hi = LINEAR[i]!;
  for (let k = 0; k < 60 && lo < hi; k++) {
    const m = (lo + hi) / 2;
    if (m === lo || m === hi) break;
    if (Math.round(curveOut(m) * 255) >= i) hi = m;
    else lo = m;
  }
  FLOOR[i] = hi;
}
/** A first guess at the 8-bit value for a linear one, by its 1024th part (never too high). */
const GUESS = new Uint8Array(1025);
for (let i = 0, g = 0; i <= 1024; i++) {
  while (g < 255 && FLOOR[g + 1]! <= i / 1024) g++;
  GUESS[i] = g;
}

/** One channel of linear light as the 8-bit sRGB value it rounds to. */
function byteOf(l: number): number {
  if (!(l > 0)) return 0;
  if (l >= 1) return 255;
  let g = GUESS[(l * 1024) | 0]!;
  while (l >= FLOOR[g + 1]!) g++;
  return g;
}

export type Triple = [number, number, number];

/** A hex color as linear light, into `out`. */
export function toLinear(hex: number, out: Triple): Triple {
  out[0] = LINEAR[(hex >> 16) & 255]!;
  out[1] = LINEAR[(hex >> 8) & 255]!;
  out[2] = LINEAR[hex & 255]!;
  return out;
}

/** Linear light as the hex color it rounds to. */
export function toHex(r: number, g: number, b: number): number {
  return (byteOf(r) << 16) | (byteOf(g) << 8) | byteOf(b);
}

/** Two colors mixed in linear light; t 0 is `a`, 1 is `b`. */
export function mix(a: number, b: number, t: number): number {
  const r = LINEAR[(a >> 16) & 255]!;
  const g = LINEAR[(a >> 8) & 255]!;
  const u = LINEAR[a & 255]!;
  return toHex(
    r + (LINEAR[(b >> 16) & 255]! - r) * t,
    g + (LINEAR[(b >> 8) & 255]! - g) * t,
    u + (LINEAR[b & 255]! - u) * t,
  );
}

/** A hex color's hue, saturation and lightness (of its linear light, as Color takes them), into `out`. */
export function toHsl(hex: number, out: { h: number; s: number; l: number }): typeof out {
  const r = LINEAR[(hex >> 16) & 255]!;
  const g = LINEAR[(hex >> 8) & 255]!;
  const b = LINEAR[hex & 255]!;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (min + max) / 2;
  let h = 0;
  let s = 0;
  if (min !== max) {
    const d = max - min;
    s = l <= 0.5 ? d / (max + min) : d / (2 - max - min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  out.h = h;
  out.s = s;
  out.l = l;
  return out;
}

function channel(p: number, q: number, t: number): number {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * 6 * (2 / 3 - t);
  return p;
}

/** The hex color of a hue, saturation and lightness (of linear light). */
export function fromHsl(h: number, s: number, l: number): number {
  h = ((h % 1) + 1) % 1;
  s = s < 0 ? 0 : s > 1 ? 1 : s;
  l = l < 0 ? 0 : l > 1 ? 1 : l;
  if (s === 0) return toHex(l, l, l);
  const q = l <= 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return toHex(channel(p, q, h + 1 / 3), channel(p, q, h), channel(p, q, h - 1 / 3));
}
