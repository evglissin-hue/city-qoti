// The kitchen garden: rows of one thing after another on their ridges, as somebody who eats them sows them.
// Cabbages, leeks, carrots and chard, lettuces, beans up their poles, pumpkins let run at the end of the
// plot, a forcing pot over the rhubarb, a heap where it all goes back. What grows is of the plant sheet
// (gardenHerbs.ts); the kit draws the earth, the canes and the strings. By the plot's own seed.
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import type { HerbId } from '../herbs';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { mound, sow } from './blooms';
import type { Sort } from './sorts';

export type Crop =
  | 'beans'
  | 'cabbage'
  | 'carrots'
  | 'chard'
  | 'chives'
  | 'flowers'
  | 'leeks'
  | 'lettuce'
  | 'marigolds'
  | 'pumpkins'
  | 'red-cabbage'
  | 'rhubarb'
  | 'sweet-peas';

const of = (herb: HerbId, shape: number, tall: number): Sort => ({ herb, shape, tall });
/** What is sown for a crop, and how far apart it stands (tiles). */
const CROPS: Readonly<Record<Crop, { sorts: readonly Sort[]; apart: number }>> = {
  beans: {
    sorts: [of('runner-bean', 0, 0.62), of('runner-bean', 1, 0.62), of('runner-bean', 2, 0.62)],
    apart: 0.13,
  },
  cabbage: { sorts: [of('cabbage', 0, 0.16)], apart: 0.135 },
  carrots: { sorts: [of('roots', 1, 0.23)], apart: 0.13 },
  chard: { sorts: [of('roots', 2, 0.23)], apart: 0.16 },
  chives: { sorts: [of('potherbs', 1, 0.17)], apart: 0.12 },
  flowers: { sorts: [of('cornflower', 0, 0.36), of('ox-eye', 1, 0.36)], apart: 0.14 },
  leeks: { sorts: [of('roots', 0, 0.23)], apart: 0.14 },
  lettuce: { sorts: [of('cabbage', 2, 0.16)], apart: 0.12 },
  marigolds: { sorts: [of('marigold', 0, 0.19), of('marigold', 1, 0.19)], apart: 0.13 },
  pumpkins: { sorts: [of('squash', 0, 0.24), of('squash', 0, 0.24), of('squash', 1, 0.24)], apart: 0.24 },
  'red-cabbage': { sorts: [of('cabbage', 1, 0.16)], apart: 0.135 },
  rhubarb: { sorts: [of('rhubarb', 0, 0.27), of('rhubarb', 1, 0.27)], apart: 0.22 },
  'sweet-peas': {
    sorts: [of('sweet-pea', 0, 0.55), of('sweet-pea', 1, 0.55), of('sweet-pea', 2, 0.55)],
    apart: 0.13,
  },
};

/** The order a plot is sown in, more or less: no neighbor alike. */
const ROTATION: readonly Crop[] = [
  'cabbage',
  'carrots',
  'leeks',
  'lettuce',
  'beans',
  'red-cabbage',
  'chard',
  'marigolds',
  'pumpkins',
  'chives',
];
/** The crop of a row `k` in a plot that began its rotation at `from`. */
export const rotation = (from: number, k: number): Crop => ROTATION[(from + k * 3) % ROTATION.length]!;

type P2 = readonly [number, number];

/** One row of a crop from a to b, its earth at `y`. */
export function cropRow(
  s: ShapeBuilder,
  a: P2,
  b: P2,
  y: number,
  crop: Crop,
  rnd: () => number,
  /** How much of a plant's own size it is grown to. */
  size = 1,
): void {
  const { sorts, apart } = CROPS[crop];
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(len / apart));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5 + (rnd() - 0.5) * 0.24) / n;
    const sort = sorts[Math.floor(rnd() * sorts.length)]!;
    const at: V3 = [
      a[0] + dx * t - (dz / len) * (rnd() - 0.5) * 0.02,
      y,
      a[1] + dz * t + (dx / len) * (rnd() - 0.5) * 0.02,
    ];
    sow(s, sort, at, sort.tall * size * (0.86 + 0.26 * rnd()), rnd());
  }
  if (crop === 'beans' || crop === 'sweet-peas') canes(s, a, b, y, crop === 'beans' ? 0.56 : 0.5, rnd);
}

/** A double row of canes tied along the top, for what climbs. */
function canes(s: ShapeBuilder, a: P2, b: P2, y: number, high: number, rnd: () => number): void {
  s.nearOnly(() => {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(dx, dz);
    const [nx, nz] = [-dz / len, dx / len];
    const n = Math.max(2, Math.round(len / 0.3));
    s.surface(SURFACE.woodGrain);
    for (let i = 0; i <= n; i++) {
      const [x, z] = [a[0] + (dx * i) / n, a[1] + (dz * i) / n];
      const over = (rnd() - 0.5) * 0.03;
      for (const d of [-1, 1])
        beam(
          s,
          [x + nx * 0.045 * d, y - 0.02, z + nz * 0.045 * d],
          [x - nx * 0.02 * d + over, y + high * (1.02 + 0.08 * rnd()), z - nz * 0.02 * d],
          0.0045,
          vary(0xb29a6a, rnd, 1),
        );
    }
    beam(s, [a[0], y + high * 0.93, a[1]], [b[0], y + high * 0.93, b[1]], 0.005, 0xb29a6a);
    s.surface(SURFACE.plain);
  });
}

/** Beans or sweet peas up a wigwam of canes tied at the head. */
export function wigwam(
  s: ShapeBuilder,
  x: number,
  z: number,
  y: number,
  high: number,
  rnd: () => number,
  crop: 'beans' | 'sweet-peas' = 'beans',
): void {
  s.surface(SURFACE.woodGrain);
  const from = rnd() * 6.28;
  const sorts = CROPS[crop].sorts;
  for (let i = 0; i < 4; i++) {
    const a = from + (i / 4) * Math.PI * 2;
    const foot: V3 = [x + Math.cos(a) * 0.085, y, z + Math.sin(a) * 0.085];
    beam(
      s,
      foot,
      [x - Math.cos(a) * 0.012, y + high * 1.08, z - Math.sin(a) * 0.012],
      0.005,
      vary(0xb29a6a, rnd, 1),
    );
    if (i < 3)
      sow(
        s,
        sorts[i % sorts.length]!,
        [x + Math.cos(a) * 0.05, y, z + Math.sin(a) * 0.05],
        high * (0.94 + 0.1 * rnd()),
        rnd(),
      );
  }
  s.surface(SURFACE.plain);
}

/** The clay pot stood over a crown of rhubarb to bring it on, its lid to one side of it. */
export function forcingPot(s: ShapeBuilder, x: number, z: number, y: number, rnd: () => number): void {
  s.surface(SURFACE.terracotta);
  const clay = vary(palette.roofTerracotta, rnd, 0.6);
  const lean = (rnd() - 0.5) * 0.01;
  s.cylinder(x, z, 0.075, 0.066, y, y + 0.12, clay, 9);
  s.cylinder(x + lean, z, 0.066, 0.042, y + 0.12, y + 0.165, mixHex(clay, 0xffe0c0, 0.12), 9);
  s.nearOnly(() => {
    s.cylinder(x + lean, z, 0.05, 0.05, y + 0.165, y + 0.18, mixHex(clay, 0x6a3a28, 0.2), 9);
    s.cylinder(x + lean, z, 0.014, 0.02, y + 0.18, y + 0.202, clay, 6);
  });
  s.surface(SURFACE.plain);
}

/** A compost heap between posts and boards: grass, straw, last year's leaves, and a marrow that has seeded itself. */
export function compostHeap(s: ShapeBuilder, x: number, z: number, turn: number, rnd: () => number): void {
  const [c, d] = [Math.cos(turn), Math.sin(turn)];
  const at = (u: number, y: number, v: number): V3 => [x + u * c + v * d, y, z - u * d + v * c];
  s.surface(SURFACE.woodGrain);
  const board = (u0: number, v0: number, u1: number, v1: number, y: number): void => {
    const hex = vary(0x9a7d5a, rnd, 1.4);
    const [n, m] = [v1 - v0, -(u1 - u0)];
    const out: V3 = [n * c + m * d, 0, -n * d + m * c];
    for (const k of [1, -1])
      s.quad(at(u0, y, v0), at(u1, y, v1), at(u1, y + 0.045, v1), at(u0, y + 0.045, v0), hex, [
        out[0] * k,
        0,
        out[2] * k,
      ]);
  };
  for (const y of [0.012, 0.068, 0.124]) {
    board(-0.15, -0.13, 0.15, -0.13, y);
    board(-0.15, -0.13, -0.15, 0.13, y);
    board(0.15, -0.13, 0.15, 0.13, y);
    if (y < 0.05) board(-0.15, 0.13, 0.15, 0.13, y);
  }
  for (const u of [-0.155, 0.155])
    for (const v of [-0.135, 0.135]) {
      const p = at(u, 0, v);
      s.box(p[0] - 0.013, 0, p[2] - 0.013, p[0] + 0.013, 0.2, p[2] + 0.013, palette.timber, 'b');
    }
  s.surface(SURFACE.thatch);
  const heap = (u: number, v: number, r: number, h: number, foot: number, lit: number): void => {
    const p = at(u, 0.004, v);
    mound(s, p[0], p[1], p[2], r, h, foot, lit, 8);
  };
  heap(-0.02, -0.01, 0.13, 0.17, 0x7a6448, 0x9c8a5a);
  s.nearOnly(() => {
    heap(0.06, 0.05, 0.08, 0.11, 0x8a9150, 0xa9b464);
    heap(-0.07, 0.07, 0.06, 0.08, 0xa88c54, 0xcdb678);
  });
  s.surface(SURFACE.plain);
  if (rnd() < 0.5) sow(s, of('squash', 2, 0.24), at(0.06, 0.09, 0.05), 0.2, rnd());
}

/**
 * A plot from (x0, z0) to (x1, z1) dug into rows, a crop to each, `alongX` the way they run. `first` is where
 * its rotation begins; `only` makes it all of one thing (somebody is very fond of beans).
 */
export function vegPlot(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  seed: number,
  o: { alongX?: boolean; only?: Crop; pot?: boolean } = {},
): void {
  const rnd = seeded(Math.floor(seed) * 71 + 23);
  const { alongX = true, only, pot = true } = o;
  const first = Math.floor(rnd() * ROTATION.length);
  s.surface(SURFACE.dirt);
  s.rbox(x0, 0, z0, x1, 0.028, z1, vary(palette.soil, rnd, 0.4), 0.02);
  const [across, len] = alongX ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
  // (Beans want a path between them to pick from.)
  const rows = Math.max(2, Math.round(across / (only === 'beans' ? 0.33 : 0.165)));
  for (let r = 0; r < rows; r++) {
    const c = (alongX ? z0 : x0) + (across * (r + 0.5)) / rows;
    const [from, to] = [(alongX ? x0 : z0) + 0.03, (alongX ? x1 : z1) - 0.03];
    s.surface(SURFACE.dirt);
    s.nearOnly(() => {
      // A ridge, drawn up with a hoe, its sides sloping.
      const hex = vary(mixHex(palette.soil, 0xc09a70, 0.18), rnd, 0.8);
      const p = (k: number, w: number, y: number): V3 => (alongX ? [k, y, c + w] : [c + w, y, k]);
      for (const d of [-1, 1])
        s.quad(p(from, d * 0.055, 0.028), p(to, d * 0.055, 0.028), p(to, 0, 0.05), p(from, 0, 0.05), hex, [
          alongX ? 0 : d,
          1.4,
          alongX ? d : 0,
        ]);
    });
    s.surface(SURFACE.plain);
    // (The tall ones at the back of it, or they shade the rest.)
    let crop = only ?? rotation(first, r);
    if (!only && crop === 'beans' && r > 0 && r < rows - 1) crop = 'chard';
    if (crop === 'pumpkins' && len < 0.5) crop = 'lettuce';
    const [a, b]: [P2, P2] = alongX
      ? [
          [from, c],
          [to, c],
        ]
      : [
          [c, from],
          [c, to],
        ];
    cropRow(s, a, b, 0.045, crop, rnd, 0.94);
  }
  // A rhubarb crown in the corner, and its pot.
  if (pot && len > 0.6 && rnd() < 0.55) {
    const [px, pz] = alongX ? [x1 - 0.1, z1 + 0.02] : [x1 + 0.02, z1 - 0.1];
    if (rnd() < 0.5) forcingPot(s, px, pz, 0.01, rnd);
    else sow(s, of('rhubarb', 0, 0.27), [px, 0.01, pz], 0.25, rnd());
  }
}
