// What says something: the fingerpost at a parting of the ways, the board with the town's papers on it,
// a shop's sign on its bracket, the vane that tells the wind and the dial that tells the hour. Written on
// the way a hand writes, in strokes too small to read and plainly words.
import { mixHex, PLAIN_BLOB, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette, palette2 } from '../palette';
import { SURFACE } from '../surface';
import { footFlowers } from './blooms';
import { farBox, farCylinder } from './decorFar';
import { bar, block, cobble, curl, cut, lathe, off, rod, tone } from './handwork';
import { cock } from './props';
import { lookOf } from './seats';
import type { Kit } from './types';

const TAU = Math.PI * 2;
const CORNER = Math.PI / 4;
const INK = 0x4a3a44;

/**
 * A line of writing on a face: words as strokes of a brush, from `a` along the unit `u`, `long` in all,
 * `high` tall, the face looking along `n`.
 */
export function writing(
  s: ShapeBuilder,
  a: V3,
  u: V3,
  v: V3,
  n: V3,
  long: number,
  high: number,
  hex: number,
  rnd: () => number,
): void {
  let x = 0;
  while (x < long - high * 0.4) {
    const w = Math.min(long - x, high * (0.7 + rnd() * 1.9));
    const p = off(a, u, x);
    const [lo, hi] = [rnd() < 0.3 ? -0.3 * high : 0, high * (rnd() < 0.4 ? 1.12 : 0.8)];
    s.quad(off(p, v, lo), off(off(p, u, w), v, 0), off(off(p, u, w), v, hi * 0.9), off(p, v, hi), hex, n);
    x += w + high * 0.42;
  }
}

/** A foot of turf and two stones, where a post goes into the ground. */
function footing(s: ShapeBuilder, r: number, rnd: () => number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.stone);
    for (let i = 0; i < 3; i++) {
      const a = 0.8 + i * 2.2 + rnd() * 0.6;
      cobble(
        s,
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.02 + rnd() * 0.008,
        0.016,
        vary(palette.stone, rnd, 1.6),
        rnd,
      );
    }
    s.surface(SURFACE.plain);
    for (let i = 0; i < 7; i++) {
      const a = rnd() * TAU;
      const q = r * (0.7 + rnd() * 0.7);
      s.grassBlade(
        Math.cos(a) * q,
        Math.sin(a) * q,
        0.035 + rnd() * 0.035,
        0.009,
        0.018,
        a,
        0x6f9a48,
        0xa8c86a,
        1,
      );
    }
  });
}

// --- The fingerpost --------------------------------------------------------------------------------

export const POST_LOOKS = 3;

interface Finger {
  y: number;
  turn: number;
  long: number;
  paint: number;
}

const FINGERS: readonly (readonly Finger[])[] = [
  [
    { y: 0.392, turn: 0.12, long: 0.23, paint: 0xf0e2c2 },
    { y: 0.31, turn: Math.PI - 0.32, long: 0.21, paint: palette.wood },
  ],
  [
    { y: 0.402, turn: -0.5, long: 0.2, paint: 0xf0e2c2 },
    { y: 0.336, turn: 1.9, long: 0.185, paint: 0xbcd0c4 },
    { y: 0.268, turn: Math.PI + 0.2, long: 0.22, paint: 0xf0e2c2 },
  ],
  [
    { y: 0.396, turn: Math.PI + 0.1, long: 0.225, paint: 0xe7c9a0 },
    { y: 0.32, turn: 0.42, long: 0.195, paint: palette.wood },
  ],
];

/** One arm of a fingerpost: a board cut to a point, a finger's worth of writing on each side. */
function finger(s: ShapeBuilder, f: Finger, rnd: () => number): void {
  const u: V3 = [Math.cos(f.turn), 0.035 * (rnd() - 0.5), Math.sin(f.turn)];
  const v: V3 = [0, 1, 0];
  const n: V3 = [-Math.sin(f.turn), 0, Math.cos(f.turn)];
  const h = 0.031;
  const L = f.long;
  const o: V3 = [n[0] * 0.031, f.y, n[2] * 0.031];
  const c = vary(f.paint, rnd, 0.5);
  s.surface(f.paint === palette.wood ? SURFACE.woodGrain : SURFACE.paintedWood);
  cut(
    s,
    [
      [-0.055, -h],
      [L - 0.036, -h * 0.94],
      [L, 0],
      [L - 0.036, h * 0.94],
      [-0.055, h],
      [-0.04, 0],
    ],
    o,
    u,
    v,
    0.013,
    c,
    { edge: tone(c, -0.3) },
  );
  s.surface(SURFACE.plain);
  const ink = f.paint === palette.wood ? 0x3f2f2a : INK;
  for (const d of [1, -1]) {
    const face: V3 = [n[0] * d, 0, n[2] * d];
    const w: V3 = [u[0] * d, u[1] * d, u[2] * d];
    const from = off(off(o, n, d * 0.0072), u, d > 0 ? 0.03 : L - 0.05);
    writing(s, off(from, v, -0.009), w, v, face, L - 0.1, 0.019, ink, rnd);
  }
  // Two nails.
  s.surface(SURFACE.wroughtIron);
  for (const y of [-0.013, 0.013]) {
    const p = off(off(o, n, 0.008), v, y);
    s.blob(p[0], p[1], p[2], 0.0036, 0.0036, 0.0036, palette.metal, 0, PLAIN_BLOB);
  }
}

/** A post where ways part, with an arm to each: which arms, how many and which way is the look. */
export const signpost: Kit = {
  id: 'signpost',
  kind: 'decor',
  build: (opts) => {
    const look = lookOf(opts, POST_LOOKS);
    const rnd = seeded((opts?.seed ?? 9) + look * 37);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const oak = vary(look === 1 ? palette.white : palette.timber, rnd, 0.4);
    s.surface(look === 1 ? SURFACE.paintedWood : SURFACE.woodGrain);
    s.levels(
      () => {
        bar(s, [0, 0, 0], [0.006, 0.45, 0.004], oak, {
          w: 0.05,
          h: 0.05,
          up: [0, 0, 1],
          soft: 0.4,
          edges: 'all',
          wear: 0.24,
          open: 'ab',
          taper: 0.9,
        });
        // A ring of dark paint at the foot, and an acorn on top.
        if (look === 1)
          lathe(
            s,
            [
              [0.0375, 0, INK],
              [0.0365, 0.075, INK],
            ],
            4,
            { turn: CORNER, flat: true },
          );
        lathe(
          s,
          [
            [0.03, 0.448, oak],
            [0.036, 0.456, tone(oak, 0.24)],
            [0.03, 0.466, oak],
            [0.022, 0.472, tone(oak, -0.2)],
            [0.027, 0.488, oak],
            [0.018, 0.51, tone(oak, 0.16)],
            [0, 0.526, tone(oak, 0.24)],
          ],
          7,
          { x: 0.006, z: 0.004 },
        );
        for (const f of FINGERS[look]!) finger(s, f, rnd);
      },
      () => {
        farCylinder(s, 0, 0, 0.034, 0.03, 0, 0.46, oak, 4, CORNER, false);
        farCylinder(s, 0, 0, 0.033, 0, 0.46, 0.525, oak, 4, CORNER);
        for (const f of FINGERS[look]!) {
          const u: V3 = [Math.cos(f.turn), 0, Math.sin(f.turn)];
          const n: V3 = [-u[2], 0, u[0]];
          const o: V3 = [n[0] * 0.03, f.y, n[2] * 0.03];
          const q = (a: number, y: number): V3 => off(off(o, u, a), [0, 1, 0], y);
          for (const d of [1, -1]) {
            const face: V3 = [n[0] * d, 0, n[2] * d];
            s.quad(
              q(-0.05, -0.03),
              q(f.long - 0.036, -0.03),
              q(f.long - 0.036, 0.03),
              q(-0.05, 0.03),
              f.paint,
              face,
            );
            s.tri(q(f.long - 0.036, -0.03), q(f.long, 0), q(f.long - 0.036, 0.03), f.paint, face);
          }
        }
      },
    );
    footing(s, 0.05, rnd);
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The notice board --------------------------------------------------------------------------------

export const BOARD_LOOKS = 3;

/**
 * A paper pinned to a face at z, [x, y] its middle: a heading, lines of writing, now and then a picture or
 * a border, one corner curling away from the board.
 */
export function paper(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  kind: number,
  tilt: number,
  d: 1 | -1,
  rnd: () => number,
): void {
  const u: V3 = [Math.cos(tilt) * d, Math.sin(tilt), 0];
  const v: V3 = [-Math.sin(tilt) * d, Math.cos(tilt), 0];
  const n: V3 = [0, 0, d];
  const o: V3 = [x, y, z];
  const at = (a: number, b: number, k = 0): V3 => off(off(off(o, u, a * w), v, b * h), n, k);
  const sheet = [0xfbf4e2, 0xf5e6be, 0xeaf0ea, 0xf6dcd0][kind % 4]!;
  const c = vary(sheet, rnd, 0.6);
  s.surface(SURFACE.plain);
  const curl0 = 0.012 + rnd() * 0.01;
  // Its foot lifts off the board, one side more than the other.
  s.quad(at(-0.5, -0.24, 0.0012), at(0.5, -0.24, 0.0012), at(0.5, 0.5), at(-0.5, 0.5), c, n);
  s.quad(
    at(-0.5, -0.5, curl0 * 0.3),
    at(0.5, -0.5, curl0),
    at(0.5, -0.24, 0.0012),
    at(-0.5, -0.24, 0.0012),
    tone(c, 0.3),
    off(n, [0, 1, 0], 0.4),
  );
  s.quad(
    at(-0.5, -0.5, curl0 * 0.3),
    at(0.5, -0.5, curl0),
    at(0.5, -0.24, 0.001),
    at(-0.5, -0.24, 0.001),
    tone(c, -0.2),
    [0, 0, -d],
  );
  const e = 0.0018;
  if (kind === 1) {
    // A bill for a fair: a block of color with a star of paper left in it.
    const bill = [palette.accentRed, palette.teal, palette.navy][Math.floor(rnd() * 3)]!;
    s.quad(at(-0.4, -0.02, e), at(0.4, -0.02, e), at(0.4, 0.42, e), at(-0.4, 0.42, e), bill, n);
    for (let k = 0; k < 5; k++) {
      const [a0, a1] = [(k / 5) * TAU + 0.3, ((k + 0.5) / 5) * TAU + 0.3];
      s.tri(
        at(0, 0.2, e * 1.6),
        at(Math.cos(a0) * 0.2, 0.2 + (Math.sin(a0) * 0.2 * w) / h, e * 1.6),
        at(Math.cos(a1) * 0.09, 0.2 + (Math.sin(a1) * 0.09 * w) / h, e * 1.6),
        c,
        n,
      );
    }
    writing(s, at(-0.38, -0.17, e), u, v, n, w * 0.76, h * 0.09, INK, rnd);
  } else {
    writing(
      s,
      at(-0.36, 0.27, e),
      u,
      v,
      n,
      w * (0.5 + rnd() * 0.22),
      h * 0.13,
      kind === 3 ? palette.accentRed : INK,
      rnd,
    );
    for (let i = 0; i < 3; i++)
      writing(
        s,
        at(-0.4, 0.08 - i * 0.13, e),
        u,
        v,
        n,
        w * (0.8 - (i === 2 ? 0.3 : 0)),
        h * 0.055,
        tone(INK, 0.22),
        rnd,
      );
  }
  const p = at(0, 0.43, 0.003);
  s.blob(
    p[0],
    p[1],
    p[2],
    0.0058,
    0.0058,
    0.0042,
    [palette.accentRed, palette.mustard, palette.teal][kind % 3]!,
    0,
    PLAIN_BLOB,
  );
}

/** Where the papers are, a look of the board: [x, y, width, height, kind, tilt]. */
const PAPERS: readonly (readonly (readonly [number, number, number, number, number, number])[])[] = [
  [
    [-0.128, 0.41, 0.076, 0.1, 0, 0.05],
    [-0.036, 0.39, 0.086, 0.128, 1, -0.03],
    [0.062, 0.42, 0.074, 0.078, 2, 0.08],
    [0.138, 0.392, 0.056, 0.1, 0, -0.07],
    [-0.12, 0.298, 0.09, 0.078, 3, -0.05],
    [0.064, 0.302, 0.084, 0.096, 0, 0.03],
    [0.146, 0.288, 0.05, 0.06, 2, 0.14],
  ],
  [
    [-0.115, 0.372, 0.1, 0.148, 1, 0.03],
    [0.005, 0.43, 0.09, 0.066, 3, -0.06],
    [0.005, 0.328, 0.078, 0.104, 0, 0.05],
    [0.118, 0.39, 0.096, 0.12, 2, -0.02],
    [0.126, 0.278, 0.07, 0.056, 0, 0.1],
  ],
  [
    [-0.136, 0.416, 0.06, 0.08, 2, -0.1],
    [-0.062, 0.4, 0.066, 0.1, 0, 0.04],
    [0.02, 0.418, 0.07, 0.074, 0, -0.03],
    [0.118, 0.374, 0.1, 0.15, 1, 0.04],
    [-0.118, 0.296, 0.086, 0.09, 3, 0.07],
    [-0.012, 0.302, 0.08, 0.1, 2, -0.06],
  ],
];

/** Two posts, a framed board of planks between them full of the town's papers, and a little lapped roof over it. */
export const noticeBoard: Kit = {
  id: 'notice-board',
  kind: 'decor',
  build: (opts) => {
    const look = lookOf(opts, BOARD_LOOKS);
    const rnd = seeded((opts?.seed ?? 25) + look * 41);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const oak = palette.timber;
    const roof = vary([palette.roofTerracotta, palette.roofSlate, palette.roofMoss][look]!, rnd, 0.4);
    const [z0, z1] = [-0.004, 0.026];
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        for (const x of [-0.212, 0.212]) {
          bar(s, [x, 0, 0.01], [x, 0.56, 0.01], oak, {
            w: 0.044,
            h: 0.05,
            up: [0, 0, 1],
            soft: 0.36,
            edges: 'all',
            wear: 0.24,
            open: 'ab',
          });
          // A knee from post to roof plate, front and back.
          for (const d of [-1, 1])
            bar(s, [x, 0.47, 0.01 + d * 0.018], [x, 0.545, 0.01 + d * 0.078], oak, {
              w: 0.02,
              h: 0.018,
              soft: 0,
              open: 'ab',
            });
        }
        // The planks, then the frame that holds them.
        for (let i = 0; i < 5; i++) {
          const x = -0.158 + i * 0.079;
          const c = vary(0xb98f5e, rnd, 1.1);
          s.box(x - 0.0388, 0.236, z0, x + 0.0388, 0.482, z1, c, 'tb');
        }
        for (const y of [0.228, 0.49])
          bar(s, [-0.2, y, 0.013], [0.2, y, 0.013], tone(oak, 0.08), {
            w: 0.044,
            h: 0.026,
            wear: 0.3,
            open: 'ab',
          });
        for (const x of [-0.19, 0.19])
          bar(s, [x, 0.24, 0.013], [x, 0.48, 0.013], tone(oak, 0.05), {
            w: 0.02,
            h: 0.04,
            up: [0, 0, 1],
            wear: 0.2,
            open: 'ab',
          });
        for (const [x, y, w, h, kind, tilt] of PAPERS[look]!)
          paper(s, x, y, z1 + 0.0014, w, h, kind, tilt, 1, rnd);
        // One on the back, for those who come up the other way.
        paper(s, 0.04, 0.37, z0 - 0.0014, 0.1, 0.13, look, 0.05, -1, rnd);
        // The roof: three laps of board a side under a ridge, a finial at each end.
        s.surface(look === 1 ? SURFACE.slate : SURFACE.terracotta);
        for (const d of [-1, 1])
          for (let i = 0; i < 3; i++) {
            const [t0, t1] = [i / 3, (i + 1.18) / 3];
            const p = (t: number, x: number, up: number): V3 => [
              x,
              0.668 - 0.118 * Math.min(1, t) - 0.012 * t * t + up,
              0.01 + d * 0.128 * t,
            ];
            const c = vary(tone(roof, i === 0 ? 0.08 : 0), rnd, 0.7);
            const L = 0.276;
            const n: V3 = [0, 1, d * 0.95];
            s.quad(p(t0, -L, 0.004), p(t0, L, 0.004), p(t1, L, 0.013), p(t1, -L, 0.013), c, n);
            s.quad(p(t1, -L, 0.013), p(t1, L, 0.013), p(t1, L, 0.001), p(t1, -L, 0.001), tone(c, 0.24), [
              0,
              -0.2,
              d,
            ]);
            for (const e of [-1, 1])
              s.quad(
                p(t0, e * L, 0.004),
                p(t1, e * L, 0.013),
                p(t1, e * L, -0.004),
                p(t0, e * L, -0.01),
                tone(oak, 0.1),
                [e, 0, 0],
              );
          }
        s.surface(SURFACE.woodGrain);
        for (const d of [-1, 1])
          s.quad(
            [-0.274, 0.658, 0.01],
            [0.274, 0.658, 0.01],
            [0.274, 0.537, 0.01 + d * 0.126],
            [-0.274, 0.537, 0.01 + d * 0.126],
            tone(oak, -0.2),
            [0, -1, d * 0.4],
          );
        bar(s, [-0.29, 0.678, 0.01], [0.29, 0.678, 0.01], tone(roof, -0.1), {
          w: 0.034,
          h: 0.018,
          wear: 0.34,
        });
        for (const x of [-0.284, 0.284])
          lathe(
            s,
            [
              [0.011, 0.682, oak],
              [0.0155, 0.7, tone(oak, 0.24)],
              [0, 0.722, oak],
            ],
            5,
            { x, z: 0.01 },
          );
      },
      () => {
        for (const x of [-0.212, 0.212]) farBox(s, x - 0.022, 0, -0.015, x + 0.022, 0.57, 0.035, oak);
        farBox(s, -0.19, 0.216, -0.006, 0.19, 0.503, 0.028, 0xb98f5e, '');
        s.surface(SURFACE.plain);
        for (const [x, y, w, h, kind] of PAPERS[look]!)
          s.quad(
            [x - w / 2, y - h / 2, 0.031],
            [x + w / 2, y - h / 2, 0.031],
            [x + w / 2, y + h / 2, 0.031],
            [x - w / 2, y + h / 2, 0.031],
            kind === 1 ? palette.accentRed : 0xf7eed8,
            [0, 0, 1],
          );
        s.surface(look === 1 ? SURFACE.slate : SURFACE.terracotta);
        s.gable(-0.286, -0.118, 0.286, 0.138, 0.545, 0.684, roof, true);
      },
    );
    footing(s, 0.21, rnd);
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The shop sign -----------------------------------------------------------------------------------

type Outline = readonly (readonly [number, number])[];
const mirror = (half: Outline): Outline => [
  ...half,
  ...half
    .slice()
    .reverse()
    .filter(([a]) => a !== 0)
    .map(([a, b]) => [-a, b] as const),
];

/** What a sign says, in one shape anybody can read: a loaf, a boot, a fish, a teapot, a key. */
const EMBLEMS: readonly { shape: Outline; hex: number; field: number; board: Outline }[] = [
  {
    // A cottage loaf.
    shape: [
      [-0.062, -0.026],
      [0.062, -0.026],
      [0.07, 0],
      [0.056, 0.022],
      [0.036, 0.03],
      [0.032, 0.05],
      [0.012, 0.062],
      [-0.012, 0.062],
      [-0.032, 0.05],
      [-0.036, 0.03],
      [-0.056, 0.022],
      [-0.07, 0],
    ],
    hex: 0xc98f4e,
    field: 0xf8efd8,
    board: mirror([
      [0, -0.118],
      [0.1, -0.118],
      [0.112, -0.1],
      [0.112, 0.07],
      [0.09, 0.094],
      [0.05, 0.1],
      [0, 0.118],
    ]),
  },
  {
    // A boot.
    shape: [
      [-0.048, -0.05],
      [0.05, -0.05],
      [0.058, -0.036],
      [0.052, -0.018],
      [0.026, -0.006],
      [0.006, 0.012],
      [0.004, 0.062],
      [-0.04, 0.062],
      [-0.04, 0.008],
      [-0.05, -0.02],
    ],
    hex: 0x7b4a35,
    field: 0xe9dcb8,
    board: mirror([
      [0, -0.124],
      [0.06, -0.108],
      [0.1, -0.064],
      [0.112, 0],
      [0.1, 0.064],
      [0.06, 0.108],
      [0, 0.12],
    ]),
  },
  {
    // A teapot.
    shape: [
      [-0.036, -0.044],
      [0.034, -0.044],
      [0.05, -0.014],
      [0.07, 0.014],
      [0.084, 0.034],
      [0.07, 0.036],
      [0.046, 0.016],
      [0.034, 0.03],
      [0.012, 0.04],
      [0.006, 0.054],
      [-0.006, 0.054],
      [-0.012, 0.04],
      [-0.036, 0.028],
      [-0.052, 0.036],
      [-0.074, 0.02],
      [-0.07, -0.014],
      [-0.05, -0.03],
    ],
    hex: palette.enamelBlue,
    field: 0xf4ead3,
    board: mirror([
      [0, -0.112],
      [0.112, -0.112],
      [0.112, 0.09],
      [0.076, 0.09],
      [0.054, 0.112],
      [0, 0.112],
    ]),
  },
  {
    // A fish.
    shape: [
      [-0.074, 0.03],
      [-0.058, 0.002],
      [-0.074, -0.028],
      [-0.042, -0.01],
      [-0.012, -0.03],
      [0.034, -0.03],
      [0.072, -0.004],
      [0.036, 0.026],
      [-0.01, 0.032],
      [-0.042, 0.012],
    ],
    hex: 0x6d93a4,
    field: 0xf8efd8,
    board: mirror([
      [0, -0.13],
      [0.052, -0.104],
      [0.104, -0.05],
      [0.112, 0.02],
      [0.112, 0.1],
      [0.05, 0.086],
      [0, 0.1],
    ]),
  },
];
export const SIGN_LOOKS = EMBLEMS.length;

/** A painted board hung from an iron bracket on a post: its shape and what is on it are the look's. */
export const paintedShopSign: Kit = {
  id: 'shop-sign',
  kind: 'decor',
  build: (opts) => {
    const look = lookOf(opts, SIGN_LOOKS);
    const rnd = seeded((opts?.seed ?? 27) + look * 43);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const e = EMBLEMS[look]!;
    const post = [palette.navy, palette2.doors[4], palette.accentRed, palette.teal][look]!;
    const iron = palette.metal;
    const c: V3 = [0.18, 0.415, 0];
    s.levels(
      () => {
        s.surface(SURFACE.stone);
        block(s, [0, 0.024, 0], [0.056, 0.024, 0.056], vary(palette.stone, rnd, 0.8), rnd, {
          soft: 0.012,
          turn: 0.1,
          rough: 0.002,
        });
        s.surface(SURFACE.paintedWood);
        bar(s, [0, 0.04, 0], [0, 0.64, 0], post, {
          w: 0.05,
          h: 0.05,
          up: [0, 0, 1],
          soft: 0.42,
          edges: 'all',
          wear: 0.24,
          open: 'ab',
        });
        lathe(
          s,
          [
            [0.036, 0.636, tone(post, 0.24)],
            [0.036, 0.648, post],
            [0.016, 0.654, post],
            [0.026, 0.676, palette.mustard],
            [0.018, 0.696, tone(palette.mustard, 0.3)],
            [0, 0.704, palette.mustard],
          ],
          7,
        );
        s.surface(SURFACE.wroughtIron);
        rod(
          s,
          [
            [0.016, 0.604, 0],
            [0.16, 0.612, 0],
            [0.286, 0.604, 0],
            [0.306, 0.618, 0],
            [0.298, 0.634, 0],
            [0.286, 0.628, 0],
          ],
          0.0092,
          iron,
          { sides: 4, taper: 0.7 },
        );
        rod(
          s,
          [
            [0.02, 0.47, 0],
            [0.034, 0.54, 0],
            [0.078, 0.59, 0],
            [0.108, 0.586, 0],
            [0.106, 0.566, 0],
            [0.09, 0.568, 0],
          ],
          0.0066,
          iron,
          { sides: 4, taper: 0.7 },
        );
        for (const x of [0.112, 0.248])
          rod(s, curl([x, 0.58, 0], [0, 0, 1], [0, 1, 0], 0.026, 0.026, 0, TAU, 6), 0.0034, tone(iron, 0.2), {
            sides: 3,
          });
        s.surface(SURFACE.paintedWood);
        // Moulding, field, and what it says on both sides of it.
        const [u, v]: [V3, V3] = [
          [1, 0, 0],
          [0, 1, 0],
        ];
        cut(
          s,
          e.board.map(([a, b]) => [a * 1.06, b * 1.06] as const),
          c,
          u,
          v,
          0.02,
          tone(palette.mustard, -0.08),
          { edge: palette.mustard },
        );
        const field = vary(e.field, rnd, 0.4);
        cut(
          s,
          e.board.map(([a, b]) => [a * 0.92, b * 0.92] as const),
          c,
          u,
          v,
          0.0236,
          field,
          { noEdge: true },
        );
        s.surface(SURFACE.plain);
        cut(
          s,
          e.shape.map(([a, b]) => [a, b + 0.014] as const),
          c,
          u,
          v,
          0.03,
          e.hex,
          { edge: tone(e.hex, 0.3), back: e.hex },
        );
        for (const d of [1, -1]) {
          const n: V3 = [0, 0, d];
          writing(s, [c[0] - d * 0.052, c[1] - 0.078, d * 0.0126], [d, 0, 0], v, n, 0.1, 0.015, INK, rnd);
        }
      },
      () => {
        s.surface(SURFACE.stone);
        farBox(s, -0.055, 0, -0.055, 0.055, 0.046, 0.055, palette.stone);
        s.surface(SURFACE.paintedWood);
        farBox(s, -0.025, 0.04, -0.025, 0.025, 0.65, 0.025, post);
        farBox(s, -0.02, 0.65, -0.02, 0.02, 0.7, 0.02, palette.mustard);
        s.surface(SURFACE.wroughtIron);
        farBox(s, 0, 0.6, -0.01, 0.3, 0.62, 0.01, iron, 'b');
        s.surface(SURFACE.paintedWood);
        cut(
          s,
          e.board.map(([a, b]) => [a * 1.06, b * 1.06] as const),
          c,
          [1, 0, 0],
          [0, 1, 0],
          0.024,
          palette.mustard,
          { noEdge: true },
        );
        cut(
          s,
          e.board.map(([a, b]) => [a * 0.88, b * 0.88] as const),
          c,
          [1, 0, 0],
          [0, 1, 0],
          0.03,
          e.field,
          { noEdge: true },
        );
        s.surface(SURFACE.plain);
        cut(
          s,
          e.shape.filter((_, i) => i % 2 === 0).map(([a, b]) => [a, b + 0.014] as const),
          c,
          [1, 0, 0],
          [0, 1, 0],
          0.036,
          e.hex,
          { noEdge: true },
        );
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The vane ------------------------------------------------------------------------------------------

export const VANE_LOOKS = 3;

/** A letter of the compass in a smith's strokes, [u, v] in shares of its height. */
const LETTERS: Readonly<Record<'N' | 'E' | 'S' | 'W', Outline>> = {
  N: [
    [-0.32, 0],
    [-0.32, 1],
    [0.32, 0],
    [0.32, 1],
  ],
  E: [
    [0.3, 0],
    [-0.3, 0],
    [-0.3, 0.5],
    [0.16, 0.5],
    [-0.3, 0.5],
    [-0.3, 1],
    [0.3, 1],
  ],
  S: [
    [-0.3, 0.12],
    [0.1, 0],
    [0.32, 0.26],
    [-0.28, 0.72],
    [-0.06, 1],
    [0.3, 0.88],
  ],
  W: [
    [-0.42, 1],
    [-0.2, 0],
    [0, 0.66],
    [0.2, 0],
    [0.42, 1],
  ],
};

/** What stands in the wind on it: a cock, a fish, a ship under sail. */
const VANES: readonly Outline[] = [
  [],
  [
    [-0.13, 0.05],
    [-0.09, 0.012],
    [-0.125, -0.03],
    [-0.07, -0.01],
    [-0.02, -0.036],
    [0.05, -0.034],
    [0.105, 0],
    [0.06, 0.034],
    [0.02, 0.04],
    [0, 0.066],
    [-0.03, 0.036],
    [-0.07, 0.022],
  ],
  [
    [-0.1, -0.01],
    [-0.07, -0.042],
    [0.066, -0.042],
    [0.112, -0.004],
    [0.012, -0.012],
    [0.012, 0.006],
    [0.082, 0.012],
    [0.04, 0.1],
    [0.006, 0.124],
    [0, 0.006],
    [-0.006, 0.094],
    [-0.074, 0.01],
    [-0.008, 0.002],
    [-0.008, -0.012],
  ],
];

/** A vane on a tall iron rod over a stone plinth: the four letters on their arms, and what turns above them. */
export const weathervane: Kit = {
  id: 'weathervane',
  kind: 'decor',
  build: (opts) => {
    const look = lookOf(opts, VANE_LOOKS);
    const rnd = seeded((opts?.seed ?? 71) + look * 47);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const stone = vary(palette.stone, rnd, 0.6);
    const iron = palette.metal;
    const brass = palette.mustard;
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        block(s, [0, 0.03, 0], [0.108, 0.03, 0.108], tone(stone, -0.06), rnd, { soft: 0.012, rough: 0.002 });
        block(s, [0, 0.092, 0], [0.08, 0.032, 0.08], stone, rnd, { soft: 0.014, rough: 0.002, batter: 0.9 });
        lathe(
          s,
          [
            [0.058, 0.122, stone],
            [0.05, 0.14, tone(stone, 0.16)],
            [0.03, 0.156, stone],
            [0.022, 0.176, tone(stone, 0.1)],
            [0, 0.18, stone],
          ],
          8,
        );
      },
      () => {
        farBox(s, -0.106, 0, -0.106, 0.106, 0.06, 0.106, tone(stone, -0.06));
        farBox(s, -0.074, 0.06, -0.074, 0.074, 0.125, 0.074, stone);
        farCylinder(s, 0, 0, 0.05, 0.02, 0.125, 0.175, stone, 5);
      },
    );
    s.surface(SURFACE.wroughtIron);
    const y = 0.55;
    s.levels(
      () => {
        rod(
          s,
          [
            [0, 0.17, 0],
            [0, 0.86, 0],
          ],
          0.0112,
          iron,
          { sides: 6, taper: 0.6 },
        );
        for (const h of [0.28, 0.44])
          lathe(
            s,
            [
              [0.011, h - 0.012, iron],
              [0.02, h, tone(iron, 0.24)],
              [0.011, h + 0.012, iron],
            ],
            6,
          );
        lathe(
          s,
          [
            [0, y - 0.03, brass],
            [0.026, y - 0.014, brass],
            [0.03, y, tone(brass, 0.2)],
            [0.026, y + 0.014, brass],
            [0, y + 0.03, brass],
          ],
          8,
        );
        for (const [l, a] of [
          ['N', 1.5],
          ['E', 0],
          ['S', 0.5],
          ['W', 1],
        ] as const) {
          const t = a * Math.PI;
          const d: V3 = [Math.cos(t), 0, Math.sin(t)];
          rod(s, [[0, y, 0], off([0, y, 0], d, 0.112)], 0.0052, iron, { sides: 4 });
          // Each letter stands across the end of its arm, to be read from that side.
          const [u, o]: [V3, V3] = [[-d[2], 0, d[0]], off([0, y - 0.024, 0], d, 0.126)];
          rod(
            s,
            LETTERS[l].map(([p, q]) => off(off(o, u, -p * 0.05), [0, 1, 0], q * 0.05)),
            0.0052,
            brass,
            { sides: 3 },
          );
        }
        // The arrow: head, shaft, a feather of sheet, and the figure standing on it.
        const h = 0.79;
        rod(
          s,
          [
            [-0.2, h, 0],
            [0.2, h, 0],
          ],
          0.0068,
          brass,
          { sides: 4 },
        );
        cut(
          s,
          [
            [0.18, 0.034],
            [0.27, 0],
            [0.18, -0.034],
            [0.2, 0],
          ],
          [0, h, 0],
          [1, 0, 0],
          [0, 1, 0],
          0.008,
          brass,
        );
        cut(
          s,
          [
            [-0.17, 0.004],
            [-0.21, 0.044],
            [-0.3, 0.044],
            [-0.25, 0],
            [-0.3, -0.044],
            [-0.21, -0.044],
            [-0.17, -0.004],
          ],
          [0, h, 0],
          [1, 0, 0],
          [0, 1, 0],
          0.007,
          brass,
        );
        if (look === 0) cock(s, [0, h + 0.004, 0], [1, 0, 0], 0.15, brass);
        else
          cut(s, VANES[look]!, [0, h + 0.05, 0], [1, 0, 0], [0, 1, 0], 0.011, look === 1 ? 0x86b8a5 : brass, {
            edge: tone(brass, 0.4),
          });
      },
      () => {
        farCylinder(s, 0, 0, 0.014, 0.009, 0.17, 0.84, iron, 4, CORNER, false);
        s.surface(SURFACE.plain);
        farBox(s, -0.15, y - 0.008, -0.008, 0.15, y + 0.01, 0.008, brass, 'b');
        farBox(s, -0.008, y - 0.008, -0.15, 0.008, y + 0.01, 0.15, brass, 'b');
        const h = 0.79;
        const flat = (o: Outline, up: number, hex: number): void =>
          cut(s, o, [0, h + up, 0], [1, 0, 0], [0, 1, 0], 0.012, hex, { noEdge: true });
        flat(
          [
            [-0.3, 0.036],
            [-0.2, 0.01],
            [0.18, 0.01],
            [0.18, 0.032],
            [0.27, 0],
            [0.18, -0.032],
            [0.18, -0.01],
            [-0.2, -0.01],
            [-0.3, -0.036],
          ],
          0,
          brass,
        );
        if (look === 0)
          flat(
            [
              [-0.02, 0],
              [0.07, 0.06],
              [0.1, 0.13],
              [0.05, 0.14],
              [0.03, 0.08],
              [-0.05, 0.07],
              [-0.1, 0.13],
              [-0.12, 0.07],
              [-0.06, 0.02],
            ],
            0,
            brass,
          );
        else flat(VANES[look]!, 0.05, look === 1 ? 0x86b8a5 : brass);
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

// --- The sundial -----------------------------------------------------------------------------------------

/**
 * A turned stone baluster on a square step carrying a brass dial: the hours cut in it, thicker at the
 * quarters, and the gnomon with a scroll sawn out of it. Lichen on the stone's shaded side.
 */
export const sundial: Kit = {
  id: 'sundial',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 533);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const stone = vary(palette.stone, rnd, 0.3);
    const brass = mixHex(palette.mustard, palette.metal, 0.3);
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        block(s, [0, 0.016, 0], [0.13, 0.016, 0.13], tone(stone, -0.1), rnd, { soft: 0.01, rough: 0.002 });
        block(s, [0, 0.046, 0], [0.094, 0.015, 0.094], tone(stone, -0.03), rnd, {
          soft: 0.01,
          rough: 0.0015,
        });
        lathe(
          s,
          [
            [0.07, 0.06, stone],
            [0.066, 0.074, tone(stone, 0.18)],
            [0.036, 0.09, tone(stone, -0.12)],
            [0.054, 0.128, stone],
            [0.05, 0.158, tone(stone, 0.08)],
            [0.03, 0.212, stone],
            [0.028, 0.244, tone(stone, -0.06)],
            [0.046, 0.262, tone(stone, 0.14)],
            [0.12, 0.282, stone],
            [0.132, 0.29, tone(stone, 0.2)],
            [0.132, 0.306, tone(stone, 0.1)],
            [0.122, 0.312, tone(stone, 0.26)],
            [0.104, 0.312, tone(stone, -0.2)],
          ],
          12,
        );
        s.surface(SURFACE.plain);
        const y = 0.3135;
        lathe(
          s,
          [
            [0.106, y - 0.002, tone(brass, -0.2)],
            [0.102, y + 0.0015, tone(brass, 0.3)],
            [0.086, y + 0.0015, brass],
            [0, y + 0.0015, tone(brass, 0.1)],
          ],
          14,
        );
        for (let i = 0; i < 13; i++) {
          // Six in the morning round by noon (away from the gnomon's foot) to six at night.
          const a = -Math.PI / 2 + (i / 12) * Math.PI;
          const [c, d] = [Math.cos(a), Math.sin(a)];
          const w = i % 3 === 0 ? 0.0042 : 0.0022;
          const [r0, r1] = [i % 3 === 0 ? 0.056 : 0.068, 0.092];
          s.quad(
            [c * r0 - d * w, y + 0.0024, d * r0 + c * w],
            [c * r0 + d * w, y + 0.0024, d * r0 - c * w],
            [c * r1 + d * w, y + 0.0024, d * r1 - c * w],
            [c * r1 - d * w, y + 0.0024, d * r1 + c * w],
            INK,
            [0, 1, 0],
          );
        }
        cut(
          s,
          [
            [-0.074, 0],
            [-0.03, 0],
            [-0.022, 0.018],
            [-0.044, 0.03],
            [-0.03, 0.044],
            [-0.006, 0.026],
            [0.012, 0],
            [0.066, 0],
            [-0.074, 0.106],
          ],
          [0, y, 0],
          [1, 0, 0],
          [0, 1, 0],
          0.0072,
          brass,
          { edge: tone(brass, 0.44) },
        );
        // Lichen, in rounds.
        s.surface(SURFACE.stone);
        for (let i = 0; i < 4; i++)
          s.blob(-0.05 + i * 0.03, 0.29, -0.128, 0.014 + rnd() * 0.01, 0.006, 0.005, 0xc9c27a, 0, PLAIN_BLOB);
      },
      () => {
        farBox(s, -0.13, 0, -0.13, 0.13, 0.034, 0.13, tone(stone, -0.1));
        farCylinder(s, 0, 0, 0.074, 0.04, 0.034, 0.16, stone, 6, 0, false);
        farCylinder(s, 0, 0, 0.034, 0.04, 0.16, 0.262, stone, 6, 0, false);
        farCylinder(s, 0, 0, 0.1, 0.13, 0.272, 0.31, tone(stone, 0.1), 8);
        s.surface(SURFACE.plain);
        farCylinder(s, 0, 0, 0.1, 0.1, 0.31, 0.316, brass, 8);
        for (const d of [-1, 1])
          s.tri([-0.074, 0.314, 0], [0.066, 0.314, 0], [-0.074, 0.42, 0], brass, [0, 0, d]);
      },
    );
    footing(s, 0.15, rnd);
    s.surface(SURFACE.plain);
    footFlowers(s, 0, 0, 0.15, 4, 3, 0.01);
    return s.stand().build();
  },
};
