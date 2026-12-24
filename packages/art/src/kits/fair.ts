// What is wheeled out or set up for a fair day: the flower seller's cart, a stall for whoever has something
// to sell, and the long table everybody ends up at.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import type { HerbId } from '../herbs';
import { cushion, sow } from './blooms';
import { farBox } from './decorFar';
import { FESTIVAL_COLORS, STALL_COUNTER } from './festival';
import { bar, block, cut, lathe, rod, sheet, tone } from './handwork';
import { cup, loaf, pie, plate, posyJar } from './laid';
import { restOf } from './lamplight';
import { awning, counter, stallPost } from './stalls';
import { sort } from './sorts';
import { cask } from './stores';
import type { Kit } from './types';
import { wheel, wheelFar } from './wheels';

const TAU = Math.PI * 2;
/** What a pail on the cart holds, one after another through the year. */
const BUNCHES: readonly (readonly (readonly [HerbId, number])[])[] = [
  [
    ['tulip', 0],
    ['geranium', 0],
    ['aster', 0],
  ],
  [
    ['daffodil', 0],
    ['rose', 0],
    ['dahlia', 0],
  ],
  [
    ['forget-me-not', 0],
    ['peony', 0],
    ['anemone', 0],
    ['snowdrop', 0],
  ],
];
const endGrain = (hex: number): number => mixHex(hex, 0xf2d3a0, 0.45);

/**
 * The flower seller's cart: a painted tray on two spoked wheels, pails of cut flowers standing in it, a
 * striped awning over them and the shafts let down behind.
 */
export const flowerCart: Kit = {
  id: 'flower-cart',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 22);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const teal = vary(palette.teal, rnd, 0.3);
    const wood = vary(palette.wood, rnd, 0.5);
    /** The awning: along z in stripes, down along x to its scalloped edge. */
    const cloth = (u: number, v: number): V3 => [
      0.145 - (1 - v) * 0.385,
      0.592 - v * 0.072 - 0.018 * Math.sin(Math.PI * v),
      0.158 - u * 0.316,
    ];
    s.levels(
      () => {
        s.surface(SURFACE.paintedWood);
        for (const z of [-1, 1])
          for (const y of [0.212, 0.262])
            bar(s, [-0.206, y, z * 0.122], [0.206, y, z * 0.122], vary(teal, rnd, 0.7), {
              w: 0.014,
              h: 0.047,
              wear: 0.4,
              end: tone(teal, 0.4),
            });
        for (const x of [-1, 1])
          for (const y of [0.212, 0.262])
            bar(s, [x * 0.2, y, -0.115], [x * 0.2, y, 0.115], vary(teal, rnd, 0.7), {
              w: 0.014,
              h: 0.047,
              wear: 0.4,
              open: 'ab',
            });
        for (const z of [-0.076, 0, 0.076])
          bar(s, [-0.2, 0.181, z], [0.2, 0.181, z], vary(wood, rnd, 1), { w: 0.074, h: 0.016, wear: 0.3 });
        // A line of cream along the side and three daisies painted on it.
        s.surface(SURFACE.plain);
        for (const k of [-1, 1]) {
          const z = k * 0.1296;
          s.quad([-0.19, 0.2835, z], [0.19, 0.2835, z], [0.19, 0.2795, z], [-0.19, 0.2795, z], 0xf0dcae, [
            0,
            0,
            k,
          ]);
          for (const x of [-0.12, 0, 0.12]) {
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * TAU;
              const p = (b: number, r: number): V3 => [x + Math.cos(b) * r, 0.238 + Math.sin(b) * r, z];
              s.tri(p(a, 0.003), p(a - 0.35, 0.019), p(a + 0.35, 0.019), 0xf7ebd3, [0, 0, k]);
            }
            s.quad(
              [x - 0.0055, 0.238, z + k * 0.0006],
              [x, 0.2325, z + k * 0.0006],
              [x + 0.0055, 0.238, z + k * 0.0006],
              [x, 0.2435, z + k * 0.0006],
              0xe2b151,
              [0, 0, k],
            );
          }
        }
        s.surface(SURFACE.wroughtIron);
        rod(
          s,
          [
            [0, 0.124, -0.15],
            [0, 0.124, 0.15],
          ],
          0.009,
          0x6f7078,
          { sides: 5 },
        );
        for (const k of [-1, 1])
          wheel(s, [0, 0.124, k * 0.158], 0.124, [0, 0, k], 0xc06a4c, { spokes: 8, wide: 0.024 });
        s.surface(SURFACE.woodGrain);
        for (const k of [-1, 1]) {
          rod(
            s,
            [
              [-0.18, 0.166, k * 0.08],
              [0.2, 0.168, k * 0.08],
              [0.34, 0.14, k * 0.07],
              [0.462, 0.094, k * 0.062],
            ],
            0.0112,
            tone(wood, -0.12),
            { sides: 6, caps: true, taper: 0.82 },
          );
          bar(s, [-0.15, 0.17, k * 0.085], [-0.16, 0, k * 0.09], tone(wood, -0.16), {
            w: 0.022,
            h: 0.022,
            soft: 0.3,
          });
        }
        rod(
          s,
          [
            [0.445, 0.099, -0.072],
            [0.445, 0.099, 0.072],
          ],
          0.0085,
          tone(wood, 0.2),
          { sides: 5, caps: true },
        );
        // Six pails, each its own flower and a different green.
        for (let i = 0; i < 6; i++) {
          const [x, z] = [-0.128 + (i % 3) * 0.128, i < 3 ? -0.056 : 0.056];
          const tin = vary([0x9fb4b0, 0xb9bdc0, 0x8fa8b5][i % 3]!, rnd, 0.7);
          s.surface(SURFACE.zinc);
          lathe(
            s,
            [
              [0.034, 0.19, tone(tin, -0.2)],
              [0.045, 0.282, tin],
              [0.047, 0.287, tone(tin, 0.36)],
              [0.04, 0.28, tone(tin, -0.3)],
              [0, 0.28, 0x55704a],
            ],
            8,
            { x, z },
          );
          s.surface(SURFACE.plain);
          // What is out this month, the back row taller than the front, in the low green it was cut with.
          cushion(s, x, 0.274, z, 0.044, 0.05, 0x6f9a52, false);
          for (let j = 0; j < 5; j++) {
            const a = j * 1.26 + rnd();
            const [c, d] = [Math.cos(a), Math.sin(a)];
            const q: V3 = [x + c * 0.062, 0.3 + rnd() * 0.02, z + d * 0.062];
            for (const k of [-1, 1])
              s.tri(
                [x + c * 0.03 - d * 0.013, 0.286, z + d * 0.03 + c * 0.013],
                [x + c * 0.03 + d * 0.013, 0.286, z + d * 0.03 - c * 0.013],
                q,
                k > 0 ? [0x7fa257, 0x6f9a62][i % 2]! : 0x5f8a48,
                [c * 0.3, k, d * 0.3],
              );
          }
        }
        s.surface(SURFACE.woodGrain);
        for (const z of [-0.112, 0.112]) {
          rod(
            s,
            [
              [-0.19, 0.19, z],
              [-0.193, 0.585, z],
            ],
            0.0092,
            wood,
            { sides: 5, caps: true },
          );
          rod(
            s,
            [
              [-0.19, 0.46, z],
              [0.1, 0.528, z],
            ],
            0.0058,
            tone(wood, -0.1),
            { sides: 4 },
          );
        }
        s.surface(SURFACE.cloth);
        const n = 6;
        const stripes = [palette.accentRed, palette.white] as const;
        sheet(s, n, 5, cloth, (u) => stripes[Math.floor(u * n) % 2]!);
        for (let i = 0; i < n; i++) {
          const [p, q] = [cloth(i / n, 1), cloth((i + 1) / n, 1)];
          const hex = stripes[i % 2]!;
          const rim: V3[] = [
            p,
            [p[0] + 0.003, p[1] - 0.026, p[2]],
            [p[0] + 0.007, p[1] - 0.046, p[2] + (q[2] - p[2]) * 0.28],
            [p[0] + 0.007, p[1] - 0.046, p[2] + (q[2] - p[2]) * 0.72],
            [q[0] + 0.003, q[1] - 0.026, q[2]],
            q,
          ];
          for (let k = 1; k + 1 < rim.length; k++) {
            s.tri(rim[0]!, rim[k]!, rim[k + 1]!, hex, [1, 0.1, 0]);
            s.tri(rim[0]!, rim[k]!, rim[k + 1]!, tone(hex, -0.2), [-1, 0, 0]);
          }
        }
      },
      () => {
        s.surface(SURFACE.paintedWood);
        farBox(s, -0.206, 0.174, -0.128, 0.206, 0.288, 0.128, teal, '');
        for (const k of [-1, 1]) wheelFar(s, [0, 0.124, k * 0.158], 0.124, [0, 0, k], 0xc06a4c, 0.024);
        s.surface(SURFACE.woodGrain);
        s.quad(
          [0.2, 0.18, -0.08],
          [0.2, 0.18, 0.08],
          [0.46, 0.105, 0.062],
          [0.46, 0.105, -0.062],
          wood,
          [0, 1, 0],
        );
        for (const z of [-0.112, 0.112])
          farBox(s, -0.199, 0.28, z - 0.008, -0.183, 0.58, z + 0.008, wood, 'b t');
        s.surface(SURFACE.cloth);
        for (let i = 0; i < 3; i++) {
          const hex = i % 2 ? palette.white : palette.accentRed;
          const [a, b] = [i / 3, (i + 1) / 3];
          s.quad(cloth(a, 0), cloth(b, 0), cloth(b, 1), cloth(a, 1), hex, [0.2, 1, 0]);
          const [p, q] = [cloth(a, 1), cloth(b, 1)];
          s.quad(p, q, [q[0], q[1] - 0.038, q[2]], [p[0], p[1] - 0.038, p[2]], hex, [1, 0, 0]);
        }
        s.quad(cloth(0, 0), cloth(1, 0), cloth(1, 1), cloth(0, 1), tone(palette.accentRed, -0.3), [0, -1, 0]);
      },
    );
    // The bunches, one kind to a pail, whatever is out this month.
    for (let i = 0; i < 6; i++) {
      const [x, z] = [-0.128 + (i % 3) * 0.128, i < 3 ? -0.056 : 0.056];
      for (const [herb, shape] of BUNCHES[i % BUNCHES.length]!)
        for (const d of [-1, 1])
          sow(
            s,
            sort(herb, (shape + (i >> 1)) % 3),
            [x + d * 0.02, 0.284, z + (rnd() - 0.5) * 0.03],
            (i < 3 ? 0.17 : 0.13) * (0.9 + 0.2 * rnd()),
            rnd(),
          );
    }
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

/**
 * A fair day's stall: a counter under an awning, two casks behind it and a slate with today's price on it. The
 * festival layer sets the menu's goods out on the counter (`STALL_COUNTER`), so nothing stands there here.
 */
export const festivalStall: Kit = {
  id: 'festival-stall',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 89);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const stripe = FESTIVAL_COLORS[Math.floor(rnd() * 4)]!;
    const oak = vary(palette.timber, rnd, 0.5);
    for (const x of [-0.31, 0.31]) {
      stallPost(s, x, -0.2, 0, 0.625, oak, 0.032);
      stallPost(s, x, 0.17, 0, 0.55, oak, 0.032);
    }
    counter(
      s,
      { x0: -0.3, x1: 0.3, z0: 0, z1: 0.16, y0: 0, y1: STALL_COUNTER.y - 0.003, cloth: stripe },
      rnd,
    );
    awning(s, {
      x0: -0.365,
      x1: 0.365,
      zb: -0.245,
      yb: 0.632,
      zf: 0.265,
      yf: 0.548,
      colors: [stripe, 0xf4ecdd],
      stripes: 8,
      drop: 0.055,
    });
    s.nearOnly(() => {
      cask(s, [-0.17, 0, -0.13], 0.068, 0.17, vary(palette.wood, rnd, 0.6), rnd, { staves: 9, hoops: 2 });
      cask(s, [0.18, 0, -0.13], 0.066, 0.165, vary(palette.wood, rnd, 0.6), rnd, { staves: 9, hoops: 2 });
      // The slate hung from the back rail.
      s.surface(SURFACE.woodGrain);
      cut(
        s,
        [
          [-0.115, -0.05],
          [0.115, -0.05],
          [0.115, 0.05],
          [-0.115, 0.05],
        ],
        [0, 0.53, -0.196],
        [1, 0, 0],
        [0, 1, 0],
        0.012,
        oak,
        { edge: tone(oak, 0.3) },
      );
      s.surface(SURFACE.plain);
      s.quad(
        [-0.1, 0.49, -0.1895],
        [0.1, 0.49, -0.1895],
        [0.1, 0.57, -0.1895],
        [-0.1, 0.57, -0.1895],
        0x3a4440,
        [0, 0, 1],
      );
      for (const [y, x0, x1] of [
        [0.553, -0.07, 0.05],
        [0.532, -0.08, 0.02],
        [0.511, -0.06, 0.06],
      ] as const)
        s.quad(
          [x0, y - 0.0035, -0.1885],
          [x1, y - 0.0035, -0.1885],
          [x1, y + 0.0035, -0.1885],
          [x0, y + 0.0035, -0.1885],
          0xe9e4d8,
          [0, 0, 1],
        );
    });
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};

/**
 * The long table: boards on trestles under a checked cloth, a bench down each side, and what everybody
 * brought. Resting `bare` (no outlet with Treats in reach) the cloth and the spread are cleared away and
 * the boards show: seats only.
 */
export const festivalTable: Kit = {
  id: 'festival-table',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 97);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const wood = vary(palette.wood, rnd, 0.5);
    const bare = restOf(opts) === 'bare';
    const check = vary(0xd9707a, rnd, 0.2);
    s.levels(
      () => {
        s.surface(SURFACE.woodGrain);
        for (let i = 0; i < 3; i++) {
          const c = vary(wood, rnd, 1.1);
          bar(
            s,
            [-0.324 + rnd() * 0.012, 0.191, (i - 1) * 0.0545],
            [0.324 - rnd() * 0.012, 0.191, (i - 1) * 0.0545],
            c,
            { w: 0.052, h: 0.018, wear: 0.38, end: endGrain(c) },
          );
        }
        const leg = palette.timber;
        for (const x of [-0.25, 0.25]) {
          for (const k of [-1, 1])
            bar(s, [x, 0, k * 0.066], [x, 0.18, k * -0.03], leg, {
              w: 0.02,
              h: 0.024,
              up: [1, 0, 0],
              soft: 0.3,
            });
          bar(s, [x, 0.176, -0.07], [x, 0.176, 0.07], leg, { w: 0.024, h: 0.016, soft: 0.2 });
        }
        bar(s, [-0.25, 0.092, 0], [0.25, 0.092, 0], leg, { w: 0.014, h: 0.026, soft: 0, open: 'ab' });
        for (const k of [-1, 1]) {
          const c = vary(wood, rnd, 0.9);
          bar(s, [-0.326, 0.111, k * 0.17], [0.326, 0.111, k * 0.17], c, {
            w: 0.068,
            h: 0.018,
            wear: 0.44,
            edges: 'all',
            end: endGrain(c),
            bow: -0.002,
          });
          for (const x of [-0.24, 0.24]) {
            for (const d of [-1, 1])
              rod(
                s,
                [
                  [x + d * 0.012, 0.104, k * 0.17 + d * 0.016],
                  [x + d * 0.026, 0, k * 0.17 + d * 0.03],
                ],
                0.0088,
                leg,
                { sides: 5 },
              );
          }
        }
        if (bare) return;
        // The cloth: gingham, square to the table, hanging over both long sides and a corner of it kicked up.
        s.surface(SURFACE.cloth);
        const mid = mixHex(check, palette.white, 0.52);
        const [nu, nv] = [20, 10];
        sheet(
          s,
          nv,
          nu,
          (v, u) => {
            const x = (u * 2 - 1) * 0.33;
            const c = (v * 2 - 1) * 0.128;
            const over = Math.max(0, Math.abs(c) - 0.081);
            const ripple = 0.006 * Math.sin(u * 26) * (over / 0.05);
            return [
              x,
              0.2025 - over * 0.96,
              Math.sign(c) * (Math.min(Math.abs(c), 0.081) + over * 0.14 + ripple),
            ];
          },
          (v, u) => {
            const [i, j] = [Math.floor(u * nu) % 2, Math.floor(v * nv) % 2];
            return i && j ? check : i || j ? mid : palette.white;
          },
          { single: true },
        );
        s.surface(SURFACE.plain);
        const y = 0.2035;
        // A place laid for each of six, no two alike, and the middle of the table for everybody.
        for (const x of [-0.2, 0, 0.2])
          for (const k of [-1, 1]) {
            const slip = (rnd() - 0.5) * 0.02;
            plate(
              s,
              x + slip,
              y,
              k * 0.054,
              0.023,
              palette.white,
              [0x8fb0b8, 0xd98f86, 0xe2b151][Math.round(rnd() * 2)]!,
            );
            cup(
              s,
              x + slip + 0.036,
              y,
              k * 0.05,
              [0xc9b48a, palette.white, 0x9fc0d2][Math.round(rnd() * 2)]!,
              rnd() * 6,
              0xd9a24a,
            );
          }
        pie(s, 0.1, y, 0, 0.04, 1, 0x9a3a4a);
        loaf(s, [-0.15, y + 0.018, -0.006], [-0.075, y + 0.018, 0.008], 0.02);
        posyJar(
          s,
          0.0,
          y,
          0.002,
          0x9fb7c9,
          [palette.flowerA, palette.flowerB, palette.white, palette.flowerD],
          rnd,
        );
        // A jug, and a dish with the last of something in it.
        lathe(
          s,
          [
            [0.014, y, 0x9a7a5c],
            [0.021, y + 0.016, 0xc9b48a],
            [0.013, y + 0.042, 0xd8c6a0],
            [0.0165, y + 0.054, 0xe9dcc0],
            [0.012, y + 0.05, 0x8a6a4c],
            [0, y + 0.046, 0x8a6a4c],
          ],
          8,
          { x: 0.23, z: 0.004 },
        );
        rod(
          s,
          [
            [0.243, y + 0.044, 0.004],
            [0.26, y + 0.036, 0.004],
            [0.249, y + 0.014, 0.004],
          ],
          0.003,
          0xc9b48a,
          { sides: 3 },
        );
        block(s, [-0.24, y + 0.007, 0.0], [0.028, 0.007, 0.02], 0xb98d5c, rnd, {
          soft: 0.004,
          wear: 0.4,
          turn: 0.3,
        });
        s.tri(
          [-0.262, y + 0.0145, -0.012],
          [-0.222, y + 0.0145, -0.016],
          [-0.236, y + 0.034, 0.002],
          0xf0c75a,
          [0, 0.6, 1],
        );
        s.tri(
          [-0.262, y + 0.0145, -0.012],
          [-0.226, y + 0.0145, 0.014],
          [-0.236, y + 0.034, 0.002],
          0xe2b04a,
          [-0.4, 0.6, -0.4],
        );
      },
      () => {
        s.surface(SURFACE.woodGrain);
        farBox(s, -0.324, 0.18, -0.081, 0.324, 0.2, 0.081, bare ? wood : palette.white, bare ? 'b' : 'b t');
        for (const x of [-0.25, 0.25])
          farBox(s, x - 0.012, 0, -0.06, x + 0.012, 0.18, 0.06, palette.timber, 'b t');
        for (const k of [-1, 1]) {
          farBox(s, -0.326, 0.1, k * 0.17 - 0.034, 0.326, 0.12, k * 0.17 + 0.034, wood, 'b');
          for (const x of [-0.24, 0.24])
            s.quad(
              [x - 0.03, 0, k * 0.17],
              [x + 0.03, 0, k * 0.17],
              [x + 0.02, 0.1, k * 0.17],
              [x - 0.02, 0.1, k * 0.17],
              palette.timber,
              [0, 0, k],
            );
        }
        if (bare) return;
        s.surface(SURFACE.cloth);
        const mid = mixHex(check, palette.white, 0.4);
        s.quad(
          [-0.33, 0.2025, -0.081],
          [0.33, 0.2025, -0.081],
          [0.33, 0.2025, 0.081],
          [-0.33, 0.2025, 0.081],
          mid,
          [0, 1, 0],
        );
        for (const k of [-1, 1])
          s.quad(
            [-0.33, 0.2025, k * 0.081],
            [0.33, 0.2025, k * 0.081],
            [0.33, 0.158, k * 0.088],
            [-0.33, 0.158, k * 0.088],
            mid,
            [0, 0, k],
          );
        s.surface(SURFACE.plain);
        farBox(s, -0.15, 0.203, -0.018, -0.075, 0.238, 0.018, 0xc98a4b, 'b');
        farBox(s, 0.06, 0.203, -0.036, 0.14, 0.224, 0.036, 0xd9a35c, 'b');
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};
