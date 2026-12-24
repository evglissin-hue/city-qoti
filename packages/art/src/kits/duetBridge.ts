// What a bridge is opened with (docs/spec/23-two-at-the-table.md, 8): a painted post at each bank with half a
// ribbon rolled on the top of it; and after, a plate on a pair of stones off the end of it, with the bow they
// tied. Kit-local, standing at the origin and facing +z. The ribbon itself is written each frame by whatever
// has hold of it (the client's render/duets/bridge).
import type { BufferGeometry } from 'three';
import { seeded, ShapeBuilder, type V3, vary } from '../geometry';
import { palette } from '../palette';
import { beam, cylZ } from '../shapes';
import { SURFACE } from '../surface';
import { blade, PLAQUE_FACES, plateBoard } from './duetPlates';
import type { Kit } from './types';

/** The ribbon's own red, and the back of it. */
export const RIBBON = 0xc8382e;
export const RIBBON_DARK = 0x9b2722;
const WHITE = 0xf3ead6;

/** How high the reel is on its post, where the ribbon comes away from it. */
export const POST_TALL = 0.46;

/** A white post with a reel on it: `full` of it still there, or `spent` with the ribbon paid out. */
export function ribbonPost(full = true, seed = 1): BufferGeometry {
  const rnd = seeded(seed * 13 + 7);
  const s = new ShapeBuilder();
  s.surface(SURFACE.woodGrain);
  s.cylinder(0, 0, 0.0215, 0.0185, 0, POST_TALL - 0.02, vary(WHITE, rnd, 0.3), 9);
  // A turn of red painted up it, as somebody thought it ought to have.
  for (let i = 0; i < 9; i++) {
    const a = i * 0.9;
    const b = (i + 1) * 0.9;
    const y = (k: number): number => 0.07 + k * 0.034;
    beam(
      s,
      [Math.cos(a) * 0.0205, y(i), Math.sin(a) * 0.0205],
      [Math.cos(b) * 0.0205, y(i + 1), Math.sin(b) * 0.0205],
      0.0062,
      RIBBON,
    );
  }
  s.cylinder(0, 0, 0.034, 0.03, 0, 0.026, vary(palette.stone, rnd, 0.4), 9);
  s.blob(0, POST_TALL + 0.052, 0, 0.0165, 0.0165, 0.0165, 0xe6bc5a, 1);
  // The reel, on a pin through the head of the post.
  s.surface(SURFACE.plain);
  const r = full ? 0.047 : 0.022;
  cylZ(s, -0.02, 0.02, 0, POST_TALL, r, RIBBON, 14);
  for (const z of [-0.026, 0.022]) cylZ(s, z, z + 0.005, 0, POST_TALL, 0.055, vary(0xd9b878, rnd, 0.3), 14);
  cylZ(s, -0.034, 0.034, 0, POST_TALL, 0.009, 0x5a4a3c, 7);
  return s.build();
}

/** A strip along a line, as wide as `w`, seen from either side: for a ribbon that stays as it was tied. */
function strip(s: ShapeBuilder, line: readonly V3[], w: number, side: V3): void {
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    const o = (p: V3, k: number): V3 => [
      p[0] + side[0] * w * k,
      p[1] + side[1] * w * k,
      p[2] + side[2] * w * k,
    ];
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const n: V3 = [
      d[1] * side[2] - d[2] * side[1],
      d[2] * side[0] - d[0] * side[2],
      d[0] * side[1] - d[1] * side[0],
    ];
    s.quad(o(a, -1), o(b, -1), o(b, 1), o(a, 1), RIBBON, n);
    s.quad(o(a, -1), o(b, -1), o(b, 1), o(a, 1), RIBBON_DARK, [-n[0], -n[1], -n[2]]);
  }
}

/** The line of a loop of ribbon from its knot at the origin out to `l` tiles along `way`, and back. */
export function bowLoop(l: number, way: 1 | -1, n = 14): V3[] {
  return Array.from({ length: n + 1 }, (_, i): V3 => {
    const a = (i / n) * Math.PI * 2;
    // A drop on its side: pinched at the knot, round at the end.
    const out = (1 - Math.cos(a)) / 2;
    return [
      way * l * out,
      Math.sin(a) * l * 0.36 * Math.sqrt(out) + l * 0.12 * out,
      0.012 * Math.sin(a * 0.5),
    ];
  });
}

/** Which way a bow's width lies, in its loops and in its ends: turned to be seen from in front, and from over it. */
export const BOW_LIES: { loop: V3; end: V3 } = { loop: [0, 0.78, 0.63], end: [0.87, 0, 0.5] };

/** A bow as somebody left it: its two loops, in tiles, and the ends of it, cut to `ends` of their length. */
export function bowGeometry(left: number, right: number, w = 0.013, ends = 1): BufferGeometry {
  const s = new ShapeBuilder();
  s.surface(SURFACE.cloth);
  for (const [l, way] of [
    [left, -1],
    [right, 1],
  ] as const) {
    strip(s, bowLoop(l, way), w, BOW_LIES.loop);
    strip(
      s,
      [
        [0, 0, 0.008],
        [way * 0.02, -0.03 * ends, 0.012],
        [way * 0.034, -0.07 * ends, 0.008],
        [way * 0.055, -0.115 * ends, 0.014],
      ],
      w * 0.95,
      BOW_LIES.end,
    );
  }
  s.blob(0, 0, 0.004, 0.015, 0.0145, 0.0165, RIBBON, 1);
  return s.build(false);
}

/** Slate let into a stone off the bank, the bow over it on a nail. */
export const plaqueBridge: Kit = {
  id: 'plaque-bridge',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 97);
    const s = new ShapeBuilder();
    const face = PLAQUE_FACES['plaque-bridge']!;
    s.surface(SURFACE.stone);
    // Two river stones on end, and a third across their feet.
    for (const [x, h, r] of [
      [-0.2, 0.37, 0.052],
      [0.2, 0.345, 0.056],
    ] as const) {
      s.cylinder(x, -0.012, r * 1.12, r, 0, h * 0.6, vary(palette.stone, rnd, 0.6), 8);
      s.cylinder(x, -0.012, r, r * 0.72, h * 0.6, h, vary(palette.stone, rnd, 0.6), 8);
      s.blob(x, h, -0.012, r * 0.72, r * 0.36, r * 0.72, vary(palette.stone, rnd, 0.5), 1);
    }
    s.rbox(-0.25, 0, -0.07, 0.25, 0.055, 0.052, vary(palette.stone, rnd, 0.8), 0.016);
    plateBoard(s, face, { board: 0x6b675f, edge: 0x4d4a44, line: 0xd9d3c2, thick: 0.018 });
    s.surface(SURFACE.leaf);
    for (let i = 0; i < 10; i++) {
      const x = (rnd() - 0.5) * 0.5;
      const z = 0.06 + rnd() * 0.05;
      blade(
        s,
        [x, 0, z],
        [x + (rnd() - 0.5) * 0.03, 0.04 + rnd() * 0.05, z + 0.01],
        vary(palette.leaf, rnd, 1.2),
      );
    }
    return s.build();
  },
};
