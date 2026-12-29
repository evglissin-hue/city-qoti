// The birds of the season and the things the wind plays with, in the wildlife's family
// (kits/wildlife.ts): soft forms that the birds layer moves with instance matrices and bends. Facing
// +z, standing on y 0, in tile units. The birds themselves are in kits/birdPaint.ts: a white stork
// stands about 0.5 tall (her neck curls back over her for the bill clatter), her nest is a wide ring of sticks for a
// chimney's top; a kite is a diamond with a tail of bows.
import type { BufferGeometry } from 'three';
import { ShapeBuilder, type V3 } from '../geometry';
import { Makings, type Making } from '../making';
import { palette } from '../palette';
import { beam, panel } from '../shapes';
import type { AnimalLevel } from './animals';
import { storkOf, type StorkArt } from './birdPaint';

const STORKS = new Makings(
  (level: AnimalLevel) => level,
  (level) => storkOf(level === 'near'),
);

/** The making of what `storkArt` gives, for whoever has a moment to spare for it. */
export const storkMaking = (level: AnimalLevel = 'far'): Making<StorkArt> => STORKS.of(level);

/** The white stork at a make (`far`, or `near` up close with eyes), built once. */
export const storkArt = (level: AnimalLevel = 'far'): StorkArt => storkMaking(level).get();

function seeded(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** The nest's rim, tiles from its middle, and its height: where the storks stand and sit. */
export const NEST_RADIUS = 0.2;
export const NEST_HEIGHT = 0.09;

/**
 * The storks' nest: a wide, shallow cartwheel of sticks, its base at y 0 (a chimney's top), with
 * `chicks` (0 to 2) small gray heads showing over the rim in summer.
 */
export function storkNest(chicks = 0): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(77);
  const twig = [0x6b5137, 0x7d6244, 0x57422c, 0x8a7150];
  // The platform and a darker hollow.
  s.cylinder(0, 0, NEST_RADIUS * 0.72, NEST_RADIUS * 0.95, 0, NEST_HEIGHT * 0.7, 0x5e4a33, 9);
  s.cylinder(0, 0, NEST_RADIUS * 0.95, NEST_RADIUS * 0.8, NEST_HEIGHT * 0.7, NEST_HEIGHT, 0x6b5137, 9);
  s.cylinder(
    0,
    0,
    NEST_RADIUS * 0.62,
    NEST_RADIUS * 0.62,
    NEST_HEIGHT * 0.86,
    NEST_HEIGHT * 0.86,
    0x4a3a28,
    9,
  );
  // Sticks woven round the rim, their ends poking out.
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const r = NEST_RADIUS * (0.7 + rnd() * 0.3);
    const y = NEST_HEIGHT * (0.15 + rnd() * 0.85);
    const along = a + Math.PI / 2 + (rnd() - 0.5) * 0.9;
    const len = 0.1 + rnd() * 0.1;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const dx = Math.cos(along) * len;
    const dz = Math.sin(along) * len;
    const tip = (rnd() - 0.5) * 0.05;
    beam(s, [cx - dx, y - tip, cz - dz], [cx + dx, y + tip, cz + dz], 0.0065, twig[i % twig.length]!);
  }
  for (let c = 0; c < chicks; c++) {
    const x = c === 0 ? -0.05 : 0.055;
    const z = c === 0 ? 0.02 : -0.03;
    s.blob(x, NEST_HEIGHT + 0.03, z, 0.034, 0.036, 0.04, 0xd9d6cc, 0);
    s.blob(x, NEST_HEIGHT + 0.075, z + 0.018, 0.02, 0.02, 0.022, 0xe6e3da, 0);
    beam(s, [x, NEST_HEIGHT + 0.074, z + 0.03], [x, NEST_HEIGHT + 0.068, z + 0.075], 0.005, 0x3a3432);
  }
  return s.build(false);
}

export { flierArt, flierMaking } from './birdPaint';
export type { FlierArt, FlierKind, StorkArt } from './birdPaint';

/** Kite colors, by a child's seed. */
export const KITE_COLORS = [0xd9482b, 0xe8b53a, 0x3f7fb5, 0x4f9a5a, 0xc2577f] as const;

/**
 * A kite: a diamond 0.3 tall in the xy plane (its face toward +z, the bridle point at the origin),
 * a cross of spars, and a tail of three bows hanging from its foot.
 */
export function kiteArt(color: number): BufferGeometry {
  const s = new ShapeBuilder();
  const topP: V3 = [0, 0.11, 0];
  const foot: V3 = [0, -0.19, 0];
  const l: V3 = [-0.1, 0.02, 0];
  const r: V3 = [0.1, 0.02, 0];
  const mid: V3 = [0, 0.02, 0.012];
  const dim = (k: number): number =>
    (Math.round(((color >> 16) & 255) * k) << 16) |
    (Math.round(((color >> 8) & 255) * k) << 8) |
    Math.round((color & 255) * k);
  const shade = dim(0.82);
  // Paper lets the light through: both faces shade as one that looks up the line at the sky.
  const lit: V3 = [0, 0.35, 0.94];
  for (const face of [1, -1]) {
    const f: V3 = [0, 0, face];
    const k = face > 0 ? color : dim(0.9);
    const k2 = face > 0 ? shade : dim(0.75);
    s.triN(topP, l, mid, lit, k, k, k, f);
    s.triN(topP, mid, r, lit, k2, k2, k2, f);
    s.triN(l, foot, mid, lit, k2, k2, k2, f);
    s.triN(mid, foot, r, lit, k, k, k, f);
  }
  beam(s, topP, foot, 0.004, 0x6b5137);
  beam(s, l, r, 0.004, 0x6b5137);
  // The tail: a string and three bows.
  let at: V3 = foot;
  for (let i = 0; i < 3; i++) {
    const next: V3 = [(i % 2 ? -1 : 1) * 0.018, foot[1] - 0.075 * (i + 1), -0.01 * (i + 1)];
    beam(s, at, next, 0.0022, 0xe9e2d0);
    s.tri(
      [next[0] - 0.026, next[1] + 0.014, next[2]],
      [next[0], next[1], next[2]],
      [next[0] - 0.026, next[1] - 0.014, next[2]],
      0xf4efe0,
      [0, 0, 1],
    );
    s.tri(
      [next[0] + 0.026, next[1] + 0.014, next[2]],
      [next[0] + 0.026, next[1] - 0.014, next[2]],
      [next[0], next[1], next[2]],
      0xf4efe0,
      [0, 0, 1],
    );
    s.tri(
      [next[0] - 0.026, next[1] + 0.014, next[2]],
      [next[0] - 0.026, next[1] - 0.014, next[2]],
      [next[0], next[1], next[2]],
      0xe2dccb,
      [0, 0, -1],
    );
    s.tri(
      [next[0] + 0.026, next[1] + 0.014, next[2]],
      [next[0], next[1], next[2]],
      [next[0] + 0.026, next[1] - 0.014, next[2]],
      0xe2dccb,
      [0, 0, -1],
    );
    at = next;
  }
  return s.build(false);
}

/**
 * A weathervane's fixed foot at (x, y, z): the spike and the four arms of the compass. The cock
 * turns on it (`vaneArt`, drawn by the client where the kit's `vanes` anchor says).
 */
export function vanePost(s: ShapeBuilder, x: number, y: number, z: number): void {
  beam(s, [x, y, z], [x, y + 0.27, z], 0.008, palette.metal);
  beam(s, [x - 0.07, y + 0.15, z], [x + 0.07, y + 0.15, z], 0.004, palette.metal);
  beam(s, [x, y + 0.15, z - 0.07], [x, y + 0.15, z + 0.07], 0.004, palette.metal);
}

let vane: BufferGeometry | null = null;

/**
 * The part of a weathervane that turns: an arrow with a broad tail and a cock standing on it, its
 * pivot at the origin (the spike's foot), the arrow's head toward +x. The wind pushes the tail, so
 * the head points into the wind.
 */
export function vaneArt(): BufferGeometry {
  if (vane) return vane;
  const s = new ShapeBuilder();
  const c = palette.ink;
  const y = 0.22;
  beam(s, [-0.1, y, 0], [0.1, y, 0], 0.0045, c);
  // The head and the tail.
  panel(s, [0.085, y + 0.022, 0], [0.085, y - 0.022, 0], [0.125, y, 0], [0.125, y, 0], c);
  panel(s, [-0.125, y + 0.035, 0], [-0.125, y - 0.035, 0], [-0.075, y - 0.012, 0], [-0.075, y + 0.012, 0], c);
  // The cock: body, tail feathers, neck and head, comb.
  panel(s, [-0.045, y + 0.012, 0], [0.035, y + 0.012, 0], [0.045, y + 0.085, 0], [-0.03, y + 0.075, 0], c);
  panel(s, [-0.03, y + 0.03, 0], [-0.03, y + 0.075, 0], [-0.085, y + 0.125, 0], [-0.075, y + 0.06, 0], c);
  panel(s, [0.02, y + 0.07, 0], [0.045, y + 0.07, 0], [0.058, y + 0.135, 0], [0.03, y + 0.14, 0], c);
  panel(
    s,
    [0.056, y + 0.118, 0],
    [0.056, y + 0.132, 0],
    [0.078, y + 0.122, 0],
    [0.078, y + 0.122, 0],
    palette.mustard,
  );
  panel(
    s,
    [0.03, y + 0.138, 0],
    [0.056, y + 0.134, 0],
    [0.05, y + 0.156, 0],
    [0.036, y + 0.158, 0],
    palette.accentRed,
  );
  vane = s.build(false);
  return vane;
}

let hand: BufferGeometry | null = null;

/**
 * A clock's hand: a slim dark bar from a little behind the pivot (the origin) to y 1, flat in the
 * xy plane and facing +z. The client scales it to the face (a shorter, broader one for the hour).
 */
export function clockHandArt(): BufferGeometry {
  if (hand) return hand;
  const s = new ShapeBuilder();
  s.box(-0.05, -0.14, 0, 0.05, 1, 0.05, palette.ink);
  hand = s.build(false);
  return hand;
}
