// The brushes the plants of the sheet are painted with (herbs.ts the meadow's, gardenHerbs.ts the garden's).
import type { Easel, P2 } from './easel';
import { mixHex, vary } from './geometry';

export const TAU = Math.PI * 2;
export const UP = Math.PI / 2;

export const STEM = 0x7fa052;
export const STEM_DEEP = 0x4f7a45;
export const LEAF = 0x6f9d4e;
export const LEAF_LIT = 0xa3c25f;
export const LEAF_DEEP = 0x3f6e46;

export type Rnd = () => number;
export type Paint = (e: Easel, r: Rnd, variant: number) => void;

export interface Herb {
  id: string;
  /** How high a grown one stands, in tiles (its cell is as wide as it is high). */
  tall: number;
  /** The color it leaves on the meadow from afar. */
  tint: number;
  paint: Paint;
  /** A whole company of small plants seen from over it, for the ground's own paint: never a card that stands. */
  laid?: true;
}

/** Turns with the middle of `spread`, as often to one side as to the other. */
export const sway = (r: Rnd, spread: number): number => (r() - 0.5) * 2 * spread;

/** A stem from the ground at x0 up to (x1, y1), bowing a little; returns the points along it. */
export function stem(
  e: Easel,
  r: Rnd,
  x0: number,
  x1: number,
  y1: number,
  w = 0.016,
  foot = STEM_DEEP,
  tip = STEM,
): P2[] {
  const bow = sway(r, 0.05);
  const points = [0, 0.3, 0.6, 0.85, 1].map((t): P2 => [
    x0 + (x1 - x0) * t * t + bow * Math.sin(t * Math.PI),
    y1 * t,
  ]);
  e.line(points, w, w * 0.7, foot, tip);
  return points;
}

/** Leaves in a rosette on the ground. */
export function rosette(
  e: Easel,
  r: Rnd,
  n: number,
  length: number,
  width: number,
  foot = LEAF_DEEP,
  tip = LEAF,
  x = 0,
): void {
  for (let k = 0; k < n; k++) {
    const t = n > 1 ? k / (n - 1) : 0.5;
    const a = 0.22 + (Math.PI - 0.44) * t + sway(r, 0.12);
    e.leaf(x, 0.015, a, length * (0.8 + 0.3 * r()), width * (0.85 + 0.3 * r()), foot, vary(tip, r, 1), 0.6);
  }
}

/** Long leaves of grass round a plant's foot, so it stands in the meadow and not on it. */
export function blades(
  e: Easel,
  r: Rnd,
  n: number,
  tall: number,
  spread: number,
  foot = STEM_DEEP,
  tip = LEAF_LIT,
  w = 0.022,
): void {
  for (let k = 0; k < n; k++) {
    const x = sway(r, spread * 0.45);
    const lean = x * 0.9 + sway(r, spread);
    const h = tall * (0.6 + 0.4 * r());
    e.line(
      [
        [x, 0],
        [x + lean * 0.22, h * 0.45],
        [x + lean * 0.6, h * 0.82],
        [x + lean, h],
      ],
      w,
      w * 0.18,
      foot,
      vary(tip, r, 1.2),
    );
  }
}

/** How far up a stem its points stand (`stem`). */
const KNOTS = [0, 0.3, 0.6, 0.85, 1] as const;

/** The place `t` of the way up a stem. */
export function along(points: readonly P2[], t: number): P2 {
  let i = 0;
  while (i < KNOTS.length - 2 && t > KNOTS[i + 1]!) i++;
  const f = (t - KNOTS[i]!) / (KNOTS[i + 1]! - KNOTS[i]!);
  const [a, b] = [points[i]!, points[i + 1]!];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

/** A flower's two colors: where the light falls on it, and in its heart and its shade. */
export type Ink = readonly [light: number, deep: number];

/** An open flower, seen a little from above: `n` broad petals and an eye. */
export function saucer(
  e: Easel,
  r: Rnd,
  x: number,
  y: number,
  s: number,
  [light, deep]: Ink,
  eye: number,
  n = 5,
  tilt = 0.8,
): void {
  e.petals(x, y, s, n, (s * 5.4) / n, tilt, light, deep, r() * 6, 0.68);
  e.oval(x, y + s * 0.05, s * 0.25, s * 0.2, eye, mixHex(eye, deep, 0.5));
}

/** A cup on its stem's end at (x, y), its far petals behind and a near one over them: a tulip, a crocus. */
export function goblet(
  e: Easel,
  r: Rnd,
  x: number,
  y: number,
  w: number,
  h: number,
  [light, deep]: Ink,
): void {
  const mid = mixHex(light, deep, 0.45);
  e.leaf(x - w * 0.16, y, UP + 0.2, h, w * 0.66, deep, mid, 0.42);
  e.leaf(x + w * 0.16, y, UP - 0.2, h, w * 0.66, deep, mixHex(mid, light, 0.4), 0.42);
  e.leaf(x + sway(r, w * 0.05), y - h * 0.02, UP + sway(r, 0.08), h * 0.95, w * 0.82, mid, light, 0.4);
}

/** A full head, petals laid ring in ring: a peony, a dahlia, an old rose. */
export function fullHead(
  e: Easel,
  r: Rnd,
  x: number,
  y: number,
  s: number,
  [light, deep]: Ink,
  n = 9,
  rings = 3,
): void {
  e.oval(x, y, s * 0.92, s * 0.8, mixHex(light, deep, 0.5), deep);
  for (let k = 0; k < rings; k++) {
    const q = 1 - k / (rings + 0.4);
    e.petals(
      x,
      y + s * 0.07 * k,
      s * q,
      Math.max(5, Math.round(n * (0.6 + 0.4 * q))),
      (s * q * 5) / n,
      0.82,
      mixHex(deep, light, 0.5 + (0.5 * (k + 1)) / rings),
      deep,
      r() * 6,
      0.7,
    );
  }
  e.oval(x, y + s * 0.16, s * 0.15, s * 0.11, light, mixHex(light, deep, 0.4));
}

/** A leaf cut into fingers, as a lupin's or a delphinium's. */
export function hand(
  e: Easel,
  r: Rnd,
  x: number,
  y: number,
  s: number,
  n: number,
  foot: number,
  tip: number,
): void {
  for (let k = 0; k < n; k++) {
    const a = 0.1 + ((Math.PI - 0.2) * (k + 0.5)) / n + sway(r, 0.1);
    e.leaf(x, y, a, s * (0.8 + 0.3 * r()), s * 0.3, foot, vary(tip, r, 1), 0.62);
  }
}
