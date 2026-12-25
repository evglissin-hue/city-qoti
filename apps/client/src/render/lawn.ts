// Where on a mown green the daisies are: in drifts, a few steps across, with plain grass between (flora.ts).
import { hash2 } from './coords';

/** Tiles from the middle of one drift of daisies to the next, about. */
const SPAN = 3.4;
/** How much of the ground a drift can hold: under the first level none, over the second its heart. */
const FROM = 0.56;
const FULL = 0.86;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Value noise on whole numbers, 0 to 1. */
function noise(x: number, z: number): number {
  const [ix, iz] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [x - ix, z - iz];
  const [u, v] = [fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)];
  const h = (a: number, b: number): number => hash2(ix + a, iz + b, 1201);
  const [a, b, c, d] = [h(0, 0), h(1, 0), h(0, 1), h(1, 1)];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** How thick the daisies stand at a place on a lawn (0 none, 1 the heart of a drift). */
export function daisies(x: number, z: number): number {
  return smoothstep(FROM, FULL, noise(x / SPAN, z / SPAN));
}
