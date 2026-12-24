// The garden gate, under a hooped arch with a rose up it. It takes the place of a tile of fence or wall,
// so it wears the run it stands in: short wings of the same pales, rails, hurdle, rope or stone close the
// gap between its posts and the pieces beside it (`params.variant`, runLook.ts; alone it has none).
import { seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette, palette2 } from '../palette';
import { SURFACE } from '../surface';
import { climber } from './blooms';
import { farBox } from './decorFar';
import { wing } from './fences';
import { bar, curl, cut, lathe, off, rod, tone, type Turn } from './handwork';
import { readRunLook, RunEnd } from './runLook';
import type { Kit } from './types';

/** Half the way between its posts, where the arch springs from, and how far ajar it stands. */
const R = 0.25;
const SPRING = 0.29;
const AJAR = 0.45;

/** The gate leaf's own axes: along it from the hinge, up, and out of its face. */
const ALONG: V3 = [Math.cos(AJAR), 0, Math.sin(AJAR)];
const FACE: V3 = [-Math.sin(AJAR), 0, Math.cos(AJAR)];
const HINGE: V3 = [-R + 0.036, 0, 0.012];
const LEAF = 0.4;
/** A point of the leaf: `d` along from the hinge, `y` up, `o` out in front of it. */
const leaf = (d: number, y: number, o = 0): V3 => {
  const p = off(off(HINGE, ALONG, d), FACE, o);
  return [p[0], y, p[2]];
};
/** The leaf's top dips in the middle, as a hanging rope would. */
const dip = (d: number): number => 0.262 - 0.05 * (1 - ((d / LEAF) * 2 - 1) ** 2);

const ROSES: readonly (readonly number[])[] = [
  [palette.flowerA, palette.blossom],
  [palette.flowerGeranium, palette.flowerA],
  [0xf6e7c4, palette.blossom],
];

export const gardenGate: Kit = {
  id: 'garden-gate',
  kind: 'decor',
  build: (opts) => {
    const look = readRunLook(opts);
    const rnd = seeded((opts?.seed ?? 44) + look.hand * 19);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const post = vary(palette.darkWood, rnd, 0.5);
    const paint = vary([palette.plasterSage, palette2.shutters[2], 0xf4ead3][look.hand % 3]!, rnd, 0.4);
    const hoop = vary(palette.wood, rnd, 0.4);
    const rose = ROSES[look.hand % ROSES.length]!;
    const at = (a: number, r: number, z: number): V3 => [-Math.cos(a) * r, SPRING + Math.sin(a) * r, z];
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        for (const x of [-R, R]) {
          bar(s, [x, 0, 0], [x, SPRING + 0.006, 0], post, {
            w: 0.056,
            h: 0.09,
            up: [0, 0, 1],
            edges: 'all',
            wear: 0.24,
            open: 'ab',
          });
          const cap: Turn[] = [
            [0.05, SPRING, tone(post, -0.1)],
            [0.054, SPRING + 0.01, tone(post, 0.3)],
            [0.05, SPRING + 0.02, post],
            [0, SPRING + 0.03, post],
          ];
          lathe(s, cap, 4, { x, turn: Math.PI / 4, flat: true });
        }
        // Two hoops of bent ash with rungs between them.
        for (const z of [-0.034, 0.034])
          rod(
            s,
            Array.from({ length: 11 }, (_, i) => at((i / 10) * Math.PI, R, z)),
            0.0105,
            hoop,
            { sides: 4 },
          );
        for (let i = 1; i < 8; i++) {
          const a = (i / 8) * Math.PI;
          rod(s, [at(a, R + 0.006, -0.05), at(a, R + 0.006, 0.05)], 0.0062, tone(hoop, 0.1), { sides: 4 });
        }
      },
      () => {
        for (const x of [-R, R]) farBox(s, x - 0.028, 0, -0.045, x + 0.028, SPRING + 0.02, 0.045, post);
        rod(
          s,
          Array.from({ length: 6 }, (_, i) => at((i / 5) * Math.PI, R, 0)),
          0.026,
          hoop,
          { sides: 3 },
        );
      },
    );
    s.surface(SURFACE.paintedWood);
    s.levels(
      () => {
        // The frame: hanging stile, shutting stile, two rails, and the brace that holds the far corner up.
        const o = { w: 0.017, h: 0.024, up: ALONG, edges: 'all', wear: 0.24, open: 'ab' } as const;
        bar(s, leaf(0.012, 0.03), leaf(0.012, 0.268), paint, o);
        bar(s, leaf(LEAF - 0.012, 0.034), leaf(LEAF - 0.012, 0.268), paint, o);
        for (const y of [0.066, 0.186])
          bar(s, leaf(0.02, y), leaf(LEAF - 0.02, y), paint, { w: 0.015, h: 0.024, wear: 0.24, open: 'ab' });
        bar(s, leaf(0.03, 0.078, -0.001), leaf(LEAF - 0.03, 0.176, -0.001), tone(paint, -0.08), {
          w: 0.013,
          h: 0.02,
          wear: 0.2,
          open: 'ab',
        });
        // Pales on the front of it.
        for (let i = 0; i < 5; i++) {
          const d = 0.052 + i * 0.074;
          const h = dip(d);
          const w = 0.0175;
          const c = vary(paint, rnd, 0.6);
          cut(
            s,
            [
              [-w, 0.042],
              [w, 0.042],
              [w, h - 0.016],
              [0, h],
              [-w, h - 0.016],
            ],
            leaf(d, 0, 0.0135),
            ALONG,
            [0, 1, 0],
            0.009,
            c,
            { edge: tone(c, 0.24), back: tone(c, -0.08) },
          );
        }
        s.surface(SURFACE.wroughtIron);
        const iron = palette.metal;
        // Strap hinges, tapering to a leaf, with a nail in each.
        for (const y of [0.066, 0.186]) {
          cut(
            s,
            [
              [-0.026, -0.008],
              [0.1, -0.005],
              [0.118, -0.01],
              [0.138, 0],
              [0.118, 0.01],
              [0.1, 0.005],
              [-0.026, 0.008],
            ],
            leaf(0, y, 0.0195),
            ALONG,
            [0, 1, 0],
            0.003,
            iron,
            { edge: tone(iron, 0.3) },
          );
          rod(s, [leaf(-0.022, y - 0.014, 0.012), leaf(-0.022, y + 0.014, 0.012)], 0.006, tone(iron, 0.14), {
            sides: 5,
            caps: true,
          });
        }
        // The latch: a bar on the leaf, a ring to lift it by, and the keep it drops into on the post.
        bar(s, leaf(LEAF - 0.074, 0.214, 0.021), leaf(LEAF + 0.016, 0.212, 0.021), iron, {
          w: 0.005,
          h: 0.01,
          wear: 0.4,
        });
        rod(
          s,
          curl(leaf(LEAF - 0.052, 0.199, 0.026), ALONG, [0, 1, 0], 0.012, 0.012, 1.6, 1.6 + Math.PI * 2, 7),
          0.0026,
          tone(iron, 0.3),
          { sides: 3 },
        );
        rod(
          s,
          [
            [R - 0.028, 0.196, 0.02],
            [R - 0.044, 0.196, 0.02],
            [R - 0.046, 0.214, 0.02],
          ],
          0.0036,
          iron,
          { sides: 3 },
        );
      },
      () => {
        for (const k of [-1, 1]) {
          const n: V3 = [FACE[0] * k, 0, FACE[2] * k];
          s.quad(leaf(0, 0.036), leaf(LEAF, 0.036), leaf(LEAF, 0.2), leaf(0, 0.2), paint, n);
          for (const [a, b] of [
            [0, 0.13],
            [LEAF - 0.13, LEAF],
          ] as const)
            s.quad(leaf(a, 0.2), leaf(b, 0.2), leaf(b, dip(b)), leaf(a, dip(a)), paint, n);
        }
      },
    );
    // The run it stands in, up to its posts.
    for (const [end, d] of [
      [look.left, -1],
      [look.right, 1],
    ] as const)
      if (end !== RunEnd.stop) wing(s, look.kind, d * (R + 0.026), d * 0.5, rnd);
    // A rose up one side and over, thinning as it goes; its stem shows at the foot.
    s.surface(SURFACE.woodGrain);
    s.nearOnly(() => {
      rod(
        s,
        [
          [-R - 0.036, 0, 0.03],
          [-R - 0.034, 0.12, 0.05],
          [-R - 0.03, 0.26, 0.036],
        ],
        0.0072,
        palette.bark,
        { sides: 4 },
      );
    });
    const over = (from: number, to: number, n: number): V3[] =>
      Array.from({ length: n + 1 }, (_, i) =>
        at(from + ((to - from) * i) / n, R + 0.016, i % 2 ? 0.02 : -0.012),
      );
    climber(
      s,
      [[-R - 0.03, 0.14, 0.04], [-R - 0.026, 0.27, 0.03], ...over(0.12, 1.75, 5)],
      0.046,
      7 + look.hand,
      {
        posy: rose,
        leaves: 72,
        petals: 46,
        blooms: 11,
      },
    );
    climber(s, over(1.8, 2.6, 3), 0.032, 11 + look.hand, { posy: rose, leaves: 60, petals: 36, blooms: 10 });
    s.levels(
      () => undefined,
      () => {
        s.surface(SURFACE.leaf);
        for (const [a, r] of [
          [0.05, 0.052],
          [0.62, 0.058],
          [1.25, 0.054],
          [1.9, 0.044],
          [2.5, 0.032],
        ] as const) {
          const p = at(a, R + 0.016, 0);
          s.blob(p[0], p[1], p[2], r, r * 0.9, r, palette.leaf, 0, undefined, 0, rose[0]!);
        }
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};
