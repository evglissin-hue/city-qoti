// The bells of a tower, down for an evening (docs/spec/23-two-at-the-table.md, 8): the frame they hang in, low
// enough to be looked up into, a set of ropes at each end of it, and each bell with its wheel and its clapper,
// apart, so that they can swing. And the plate for when they have gone up. Kit-local: the frame stands along
// x with the biggest bell to the left as one faces it from +z.
import type { BufferGeometry } from 'three';
import { seeded, ShapeBuilder, type V3, vary } from '../geometry';
import { palette } from '../palette';
import { ropeRun } from '../rope';
import { beam, cylX, cylZ } from '../shapes';
import { SURFACE } from '../surface';
import { blade, PLAQUE_FACES, plateBoard } from './duetPlates';
import type { Kit } from './types';

const OAK = 0x8d6a49;
const PALE = 0xb58c5f;
const BRONZE = 0xb78a43;
const BRONZE_DARK = 0x8a6331;
const BRONZE_LIGHT = 0xd2a963;
const IRON = 0x454049;

/** The three of them, the big one first: how wide at the mouth from its middle, how tall, and where it hangs. */
export const BELLS3: readonly { r: number; h: number; x: number }[] = [
  { r: 0.212, h: 0.34, x: -0.66 },
  { r: 0.176, h: 0.285, x: -0.02 },
  { r: 0.144, h: 0.235, x: 0.53 },
];
/** How high the bells turn, and where the ropes come down: how far out along the frame, and the three of them across it. */
export const BELL_PIVOT = 1.07;
export const BELL_ROPES = { x: 1.42, y: 1.13, z: [-0.17, 0, 0.17] } as const;

/** Red, white and blue: a rope's grip is told by its wool. */
export const SALLIES = [0xb8453a, 0xf1e6cd, 0x4a6f94] as const;

const X = 1.02;

/** The timber the bells hang in: two pairs of legs, a beam to turn on, and an arm at each end for the ropes. */
export function bellFrame(seed = 1): BufferGeometry {
  const rnd = seeded(seed * 19 + 3);
  const s = new ShapeBuilder();
  s.surface(SURFACE.woodGrain);
  const top = BELL_PIVOT + 0.1;
  for (const side of [-1, 1]) {
    const x = side * X;
    for (const k of [-1, 1]) beam(s, [x, 0, k * 0.36], [x, top, k * 0.055], 0.042, vary(OAK, rnd, 0.4));
    beam(s, [x, 0.2, -0.31], [x, 0.2, 0.31], 0.03, vary(OAK, rnd, 0.5));
    beam(s, [x, 0.66, -0.18], [x, 0.66, 0.18], 0.026, vary(OAK, rnd, 0.5));
    // A brace into the frame, clear of the bells.
    beam(s, [x - side * 0.02, top - 0.3, 0], [x - side * 0.24, top - 0.02, 0], 0.022, vary(OAK, rnd, 0.5));
    // Pegs through the head of it.
    for (const y of [top - 0.05, top - 0.12]) cylZ(s, -0.1, 0.1, x, y, 0.011, 0xe6cc9a, 6);
    // The arm the ropes come down from, and a block for each of them.
    const out = side * BELL_ROPES.x;
    beam(s, [x, top + 0.02, 0], [out, top + 0.02, 0], 0.03, vary(OAK, rnd, 0.4));
    beam(s, [out, top + 0.02, -0.25], [out, top + 0.02, 0.25], 0.026, vary(OAK, rnd, 0.4));
    beam(s, [x, top - 0.24, 0], [x + side * 0.22, top, 0], 0.02, vary(OAK, rnd, 0.5));
    for (const z of BELL_ROPES.z) {
      s.surface(SURFACE.woodGrain);
      for (const k of [-1, 1])
        s.rbox(
          out - 0.024,
          top - 0.062,
          z + k * 0.016 - 0.006,
          out + 0.024,
          top - 0.002,
          z + k * 0.016 + 0.006,
          vary(PALE, rnd, 0.5),
          0.004,
        );
      cylZ(s, z - 0.01, z + 0.01, out, top - 0.036, 0.026, IRON, 10);
    }
  }
  beam(s, [-X - 0.13, top + 0.02, 0], [X + 0.13, top + 0.02, 0], 0.05, vary(OAK, rnd, 0.3));
  // The ledges the bells' gudgeons turn in.
  for (const b of BELLS3) {
    for (const k of [-1, 1]) {
      const x = b.x + k * (b.r * 0.72);
      s.surface(SURFACE.woodGrain);
      s.rbox(x - 0.026, BELL_PIVOT - 0.036, -0.045, x + 0.026, top + 0.0, 0.045, vary(PALE, rnd, 0.4), 0.006);
      s.surface(SURFACE.wroughtIron);
      s.box(x - 0.028, BELL_PIVOT - 0.012, -0.048, x + 0.028, BELL_PIVOT + 0.012, 0.048, IRON);
    }
  }
  // Something for each foot to stand on, so that it does not walk about the grass.
  s.surface(SURFACE.woodGrain);
  for (const side of [-1, 1])
    s.rbox(side * X - 0.06, 0, -0.46, side * X + 0.06, 0.036, 0.46, vary(OAK, rnd, 0.6), 0.008);
  return s.build();
}

/** The outside of a bell, from its shoulder to its lip: how far out and how far down, in shares of its size. */
const PROFILE: readonly (readonly [r: number, y: number])[] = [
  [0, 0],
  [0.3, -0.005],
  [0.46, -0.05],
  [0.53, -0.13],
  [0.555, -0.3],
  [0.6, -0.5],
  [0.68, -0.68],
  [0.81, -0.83],
  [0.97, -0.95],
  [1, -1],
];

/** What hangs from its origin has no foot on the ground to be dark at. */
const HANGS = false;

/** A bell hung from the origin on its headstock, with the wheel its rope goes round; it turns about x. */
export function bellGeometry(which: 0 | 1 | 2, seed = 1): BufferGeometry {
  const { r, h } = BELLS3[which]!;
  const rnd = seeded(seed * 31 + which * 7 + 1);
  const s = new ShapeBuilder();
  const crown = -0.055;
  s.surface(SURFACE.plain);
  const n = 26;
  for (let i = 0; i + 1 < PROFILE.length; i++) {
    const [r0, y0] = PROFILE[i]!;
    const [r1, y1] = PROFILE[i + 1]!;
    // Bands cast into it, a darker one and a bright one, and the lip worn bright.
    const hex = i === 3 || i === 6 ? BRONZE_DARK : i >= 7 ? BRONZE_LIGHT : BRONZE;
    ring(s, r0 * r, crown + y0 * h, r1 * r, crown + y1 * h, n, vary(hex, rnd, 0.12), true);
  }
  // The inside, dark, up to where the clapper hangs.
  ring(s, r, crown - h, r * 0.9, crown - h * 0.985, n, BRONZE_LIGHT, false);
  ring(s, r * 0.9, crown - h * 0.985, r * 0.56, crown - h * 0.55, n, 0x4b3a24, false);
  ring(s, r * 0.56, crown - h * 0.55, r * 0.4, crown - h * 0.1, n, 0x33281b, false);
  s.surface(SURFACE.woodGrain);
  const half = r * 0.72 - 0.03;
  s.rbox(-half, -0.05, -0.034, half, 0.034, 0.034, vary(PALE, rnd, 0.3), 0.01);
  s.surface(SURFACE.wroughtIron);
  for (const k of [-0.5, 0.5]) s.box(half * k - 0.009, -0.066, -0.038, half * k + 0.009, 0.039, 0.038, IRON);
  cylX(s, -r * 0.72 - 0.02, r * 0.72 + 0.02, 0, 0, 0.012, IRON, 8);
  // The wheel: a rim and four spokes, on the side the ropes go.
  const wx = half + 0.012;
  const wr = 0.075 + r * 0.32;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const b = ((i + 1) / 16) * Math.PI * 2;
    beam(
      s,
      [wx, Math.cos(a) * wr, Math.sin(a) * wr],
      [wx, Math.cos(b) * wr, Math.sin(b) * wr],
      0.0075,
      vary(PALE, rnd, 0.3),
    );
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI + 0.4;
    const v: V3 = [wx, Math.cos(a) * wr, Math.sin(a) * wr];
    beam(s, v, [wx, -v[1], -v[2]], 0.0055, vary(PALE, rnd, 0.3));
  }
  return s.build(HANGS);
}

/** A bell's clapper, hung from the same pivot. */
export function clapperGeometry(which: 0 | 1 | 2): BufferGeometry {
  const { r, h } = BELLS3[which]!;
  const s = new ShapeBuilder();
  s.surface(SURFACE.wroughtIron);
  beam(s, [0, -0.09, 0], [0, -0.055 - h * 0.86, 0], 0.0085, 0x3b3530);
  s.blob(0, -0.055 - h * 0.9, 0, r * 0.15, r * 0.17, r * 0.15, 0x3b3530, 1);
  beam(s, [0, -0.055 - h * 0.98, 0], [0, -0.055 - h * 1.12, 0], 0.011, 0x3b3530);
  return s.build(HANGS);
}

/** A band of a turned thing between two heights, facing outward or inward. */
function ring(
  s: ShapeBuilder,
  r0: number,
  y0: number,
  r1: number,
  y1: number,
  n: number,
  hex: number,
  outward: boolean,
): void {
  const dr = r1 - r0;
  const dy = y0 - y1;
  const l = Math.hypot(dr, dy) || 1;
  const k = outward ? 1 : -1;
  const at = (r: number, y: number, a: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
  const nor = (a: number): V3 => [(Math.cos(a) * dy * k) / l, (dr * k) / l, (Math.sin(a) * dy * k) / l];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    const [na, nb] = [nor(a), nor(b)];
    const [p, q] = [at(r0, y0, a), at(r1, y1, b)];
    const [u, v] = [at(r1, y1, a), at(r0, y0, b)];
    // Wound to face the way its normals do.
    if (outward) s.triNv(p, q, u, na, nb, na, hex).triNv(p, v, q, na, nb, nb, hex);
    else s.triNv(p, u, q, na, na, nb, hex).triNv(p, q, v, na, nb, nb, hex);
  }
}

/** The wool on a rope where the hands go, a finger under the origin and down from there. */
export function sallyGeometry(which: 0 | 1 | 2): BufferGeometry {
  const s = new ShapeBuilder();
  s.surface(SURFACE.cloth);
  const hex = SALLIES[which]!;
  const rows: readonly (readonly [y: number, r: number])[] = [
    [0, 0.0125],
    [-0.012, 0.022],
    [-0.05, 0.0245],
    [-0.1, 0.0245],
    [-0.15, 0.0235],
    [-0.17, 0.0125],
  ];
  for (let i = 0; i + 1 < rows.length; i++) {
    const [y0, r0] = rows[i]!;
    const [y1, r1] = rows[i + 1]!;
    // Striped round it, one turn in the length.
    const n = 10;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const b = ((k + 1) / n) * Math.PI * 2;
      const color = (k + i * 2) % 5 < 2 ? 0xf1e6cd : which === 1 ? 0xc9b48a : hex;
      const v = (r: number, y: number, t: number): V3 => [Math.cos(t) * r, y, Math.sin(t) * r];
      const m = (t: number): V3 => [Math.cos(t), 0, Math.sin(t)];
      s.triNv(v(r0, y0, a), v(r1, y1, b), v(r1, y1, a), m(a), m(b), m(a), color);
      s.triNv(v(r0, y0, a), v(r0, y0, b), v(r1, y1, b), m(a), m(b), m(b), color);
    }
  }
  return s.build(HANGS);
}

/** Cast in the metal that was left over, on a stone the frame stood on, with a tuft off one of the ropes. */
export const plaqueBells: Kit = {
  id: 'plaque-bells',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 83);
    const s = new ShapeBuilder();
    const face = PLAQUE_FACES['plaque-bells']!;
    s.surface(SURFACE.stone);
    // A block of the tower's own stone, its face cut back to take the plate.
    const w = face.w / 2 + 0.062;
    const top = face.at[1] + Math.cos(face.lean) * (face.h / 2 + 0.05);
    s.rbox(-w, 0, -0.1, w, 0.07, 0.115, vary(palette.stone, rnd, 0.5), 0.014);
    const back = -0.085;
    const lowZ = 0.1;
    const highZ = lowZ - Math.tan(face.lean) * (top - 0.07);
    const p = (x: number, y: number, z: number): V3 => [x, y, z];
    const [x0, x1] = [-w + 0.018, w - 0.018];
    const hex = vary(palette.stone, rnd, 0.4);
    const c = Math.cos(face.lean);
    const n = Math.sin(face.lean);
    s.quad(p(x0, 0.07, lowZ), p(x1, 0.07, lowZ), p(x1, top, highZ), p(x0, top, highZ), hex, [0, n, c]);
    s.quad(p(x0, 0.07, back), p(x1, 0.07, back), p(x1, top, back), p(x0, top, back), hex, [0, 0, -1]);
    s.quad(
      p(x0, top, back),
      p(x1, top, back),
      p(x1, top, highZ),
      p(x0, top, highZ),
      vary(palette.stone, rnd, 0.5),
      [0, 1, 0],
    );
    for (const [x, k] of [
      [x0, -1],
      [x1, 1],
    ] as const)
      s.quad(
        p(x, 0.07, back),
        p(x, 0.07, lowZ),
        p(x, top, highZ),
        p(x, top, back),
        vary(palette.stone, rnd, 0.6),
        [k, 0, 0],
      );
    plateBoard(s, face, { board: 0x9b7434, edge: 0x7a5827, line: 0xe2bf77, thick: 0.012 });
    // A small bell cast over the words.
    s.surface(SURFACE.plain);
    const by = face.at[1] + c * (face.h / 2 + 0.034);
    const bz = face.at[2] - n * (face.h / 2 + 0.034) + 0.008;
    s.cylinder(0, bz, 0.022, 0.011, by - 0.004, by + 0.022, 0xc99d4f, 12);
    s.cylinder(0, bz, 0.026, 0.022, by - 0.01, by - 0.004, 0xe2bf77, 12);
    s.blob(0, by + 0.026, bz, 0.006, 0.006, 0.006, 0xc99d4f, 1);
    s.surface(SURFACE.cloth);
    ropeRun(
      s,
      [
        [w - 0.06, top + 0.012, back + 0.05],
        [w - 0.02, top + 0.014, back + 0.045],
        [w + 0.012, top - 0.03, back + 0.05],
        [w + 0.016, top - 0.1, back + 0.055],
      ],
      0.0085,
      2.6,
    );
    s.cylinder(w + 0.016, back + 0.055, 0.0165, 0.0165, top - 0.17, top - 0.1, SALLIES[0], 9);
    s.surface(SURFACE.leaf);
    for (let i = 0; i < 9; i++) {
      const x = -w + (i / 8) * w * 2 + (rnd() - 0.5) * 0.04;
      blade(
        s,
        [x, 0, 0.12 + rnd() * 0.03],
        [x + (rnd() - 0.5) * 0.03, 0.03 + rnd() * 0.04, 0.13],
        vary(palette.leaf, rnd, 1.2),
      );
    }
    return s.build();
  },
};
