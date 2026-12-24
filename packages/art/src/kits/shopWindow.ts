// What stands in a shop's window (docs/spec/17-presentation.md, Doors, windows and faces). A shop front is a
// shallow case built out from the wall: two shelves with the trade's goods on them, glazing bars in front and
// the lit shop behind. The goods are the trade's own, laid out by whoever keeps the shop, and there is nothing
// at the far level but the colors they make behind the glass.
import { mixHex, vary, type ShapeBuilder, type V3 } from '../geometry';
import { spotHash } from '../homeCodes';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { brushOn, faceBox, facePoint, faceQuad, facePoly, outwardOf, type Face } from './parts';

/** The shelves a trade's goods stand on: what the case holds, by the good it sells. */
export type Wares = 'bread' | 'cheese' | 'cloth' | 'candles' | 'fruit' | 'tools' | 'jars' | 'hats';

/** The wares of a trade or a good, by its id. */
export function waresOf(trade: string): Wares {
  switch (trade) {
    case 'bread':
    case 'baker':
    case 'pie':
    case 'cake':
    case 'flour':
    case 'grain':
      return 'bread';
    case 'cheese':
    case 'dairy':
    case 'milk':
    case 'butter':
      return 'cheese';
    case 'yarn':
    case 'cloth':
    case 'wool':
    case 'weaver':
    case 'tailor':
    case 'clothes':
      return 'cloth';
    case 'candles':
    case 'chandler':
    case 'honey':
    case 'wax':
      return 'candles';
    case 'apples':
    case 'veg':
    case 'vegetables':
    case 'cider':
    case 'berries':
      return 'fruit';
    case 'tools':
    case 'iron':
    case 'chair':
    case 'planks':
    case 'carpenter':
      return 'tools';
    case 'hat':
    case 'hats':
      return 'hats';
    default:
      return 'jars';
  }
}

const CRUST = [0xc98a45, 0xb87337, 0xd9a65c, 0xa8642f] as const;
const BOLTS = [0xb2564a, 0x45607a, 0xd1a24a, 0x6f8b68, 0x7a5468, 0xe9dcc0, 0x4e7c78] as const;
const WAX = [0xf3ead0, 0xe7c56a, 0xc9706a, 0x9db28a, 0xf3ead0] as const;
const FRUIT = [0xc4452f, 0xd9a23c, 0x8aa84a, 0xc4452f, 0x7a3f58] as const;
const TINS = [0x4e7c78, 0xb5654b, 0xd1a24a, 0x45607a, 0x7a5468, 0xe6dcc4] as const;
const FELT = [0x5a4030, 0x3d4a5c, 0x7a3f3a, 0x4c5a40] as const;

/** Fills a shelf from `a` to `b` at height `y` with a trade's goods, standing `at` out from the wall, up to `room` tall. */
function shelfOf(
  s: ShapeBuilder,
  f: Face,
  a: number,
  b: number,
  y: number,
  at: number,
  room: number,
  wares: Wares,
  row: number,
  seed: number,
): void {
  const roll = (i: number, k: number): number => spotHash(seed * 1.7 + i * 0.83, row * 3.1 + k, a + 5);
  // Only an eye at the glass sees how round a jar is.
  const sides = (n: number): number => (s.close ? n : Math.min(n, 5));
  const round = s.close ? 1 : 0;
  const p = (u: number, yy: number, oo: number): V3 => facePoint(f, u, yy, oo);
  const each = (step: number, fn: (u: number, i: number) => void): void => {
    const n = Math.max(1, Math.floor((b - a) / step));
    for (let i = 0; i < n; i++) fn(a + ((b - a) * (i + 0.5)) / n, i);
  };
  const pot = (u: number, w: number, h: number, hex: number, lid?: number, oo = at): void => {
    const c = p(u, y, oo);
    s.cylinder(c[0], c[2], w, w * 0.92, y, y + h, hex, sides(8));
    if (lid !== undefined) s.cylinder(c[0], c[2], w * 1.06, w * 0.9, y + h, y + h + 0.01, lid, sides(8));
  };
  switch (wares) {
    case 'bread':
      if (row === 0)
        each(0.075, (u, i) => {
          const hex = CRUST[Math.floor(roll(i, 1) * 4)]!;
          if (i % 3 === 2) {
            // A stack of buns.
            for (const [du, dy] of [
              [-0.016, 0.012],
              [0.016, 0.012],
              [0, 0.034],
            ] as const) {
              const c = p(u + du, y + dy, at);
              s.blob(
                c[0],
                c[1],
                c[2],
                0.018,
                0.014,
                0.018,
                hex,
                1,
                undefined,
                0,
                mixHex(hex, 0xffffff, 0.16),
              );
            }
            return;
          }
          const c = p(u, y + 0.018, at);
          s.blob(
            c[0],
            c[1],
            c[2],
            0.033,
            0.024,
            0.028,
            hex,
            round,
            undefined,
            0,
            mixHex(hex, 0xffffff, 0.14),
          );
          for (const d of [-0.01, 0.006]) {
            const q = p(u + d, y + 0.041, at + 0.004);
            s.box(
              q[0] - 0.0025,
              q[1] - 0.004,
              q[2] - 0.012,
              q[0] + 0.0025,
              q[1] + 0.0015,
              q[2] + 0.012,
              0xf0d9a8,
              'b',
            );
          }
        });
      else
        each(0.11, (u, i) => {
          if (i % 2 === 0) {
            // A cake on a stand, iced, with something red on it.
            const c = p(u, y, at);
            s.surface(SURFACE.plain);
            s.cylinder(c[0], c[2], 0.012, 0.008, y, y + 0.022, 0xe9eef0, sides(8));
            s.cylinder(c[0], c[2], 0.036, 0.036, y + 0.022, y + 0.027, 0xe9eef0, sides(10));
            s.cylinder(
              c[0],
              c[2],
              0.028,
              0.028,
              y + 0.027,
              y + 0.058,
              [0xf3dcc8, 0xe7b9b4, 0x7a4c38][Math.floor(roll(i, 2) * 3)]!,
              sides(10),
            );
            s.cylinder(c[0], c[2], 0.029, 0.027, y + 0.058, y + 0.064, 0xfaf3e8, sides(10));
            s.blob(c[0], y + 0.07, c[2], 0.008, 0.008, 0.008, 0xc4452f, 0);
          } else {
            // Long loaves leaning in a basket.
            pot(u, 0.026, 0.04, 0xb68a52);
            for (const d of [-0.012, 0.002, 0.013]) {
              const q0 = p(u + d * 0.6, y + 0.03, at);
              const q1 = p(u + d * 1.7, y + 0.1 + Math.abs(d), at - 0.004);
              beam(s, q0, q1, 0.008, CRUST[Math.floor(roll(i, d) * 4)]!);
            }
          }
        });
      return;
    case 'cheese':
      each(row === 0 ? 0.1 : 0.085, (u, i) => {
        const hex = [0xe2b24c, 0xefd79a, 0xc9553f, 0xe9cf7a][Math.floor(roll(i, 1) * 4)]!;
        const n = row === 0 ? 1 + Math.floor(roll(i, 2) * 2) : 1;
        for (let k = 0; k < n; k++) {
          const c = p(u, y, at);
          const w = 0.036 - k * 0.007;
          s.cylinder(
            c[0],
            c[2],
            w,
            w,
            y + k * 0.028,
            y + k * 0.028 + 0.026,
            k ? mixHex(hex, 0xffffff, 0.2) : hex,
            sides(10),
          );
        }
        if (row === 1 && i % 2) {
          const c = p(u, y + 0.036, at);
          s.blob(c[0], c[1], c[2], 0.014, 0.012, 0.014, 0x6f9a4a, 0);
        }
      });
      return;
    case 'cloth':
      if (row === 0)
        each(0.062, (u, i) => {
          // Bolts standing on end, each with its loose edge.
          const hex = vary(BOLTS[(i + Math.floor(seed * 3)) % BOLTS.length]!, () => roll(i, 1), 1);
          const c = p(u, y, at);
          const h = 0.12 + 0.03 * roll(i, 2);
          s.cylinder(c[0], c[2], 0.021, 0.021, y, y + h, hex, sides(8));
          s.cylinder(c[0], c[2], 0.0065, 0.0065, y + h, y + h + 0.012, 0xb68c64, sides(6));
          faceQuad(s, f, u + 0.006, y, u + 0.024, y + h * 0.96, at + 0.021, mixHex(hex, 0xffffff, 0.14));
        });
      else
        each(0.12, (u, i) => {
          // Lengths folded in a pile.
          for (let k = 0; k < 4; k++) {
            const hex = BOLTS[(i * 2 + k + Math.floor(seed * 5)) % BOLTS.length]!;
            faceBox(
              s,
              f,
              u - 0.046,
              y + k * 0.017,
              at - 0.02,
              u + 0.046 - 0.004 * (k % 2),
              y + k * 0.017 + 0.0155,
              at + 0.02,
              hex,
              true,
            );
          }
        });
      return;
    case 'candles':
      if (row === 1) {
        // Dips hung in pairs from a rail by their wicks.
        const top = y + room - 0.03;
        faceBox(s, f, a, top, at - 0.004, b, top + 0.007, at + 0.004, 0x7a5638);
        each(0.034, (u, i) => {
          const c = p(u, 0, at);
          const h = 0.075 + 0.02 * roll(i, 1);
          s.cylinder(
            c[0],
            c[2],
            0.0065,
            0.0045,
            top - 0.012 - h,
            top - 0.012,
            WAX[Math.floor(roll(Math.floor(i / 3), 2) * WAX.length)]!,
            sides(6),
          );
          faceQuad(s, f, u - 0.0012, top - 0.012, u + 0.0012, top, at, 0xe9e0cc);
        });
        return;
      }
      each(0.055, (u, i) => {
        const h = 0.04 + 0.07 * roll(i, 1);
        const hex = WAX[Math.floor(roll(i, 2) * WAX.length)]!;
        pot(u, 0.016, h, hex);
        faceQuad(s, f, u - 0.0014, y + h, u + 0.0014, y + h + 0.01, at, 0x2f2a33);
        if (i % 3 === 0) {
          const c = p(u, y, at);
          s.cylinder(c[0], c[2], 0.026, 0.026, y, y + 0.005, 0xb08a3e, sides(8));
        }
      });
      return;
    case 'fruit':
      each(0.125, (u, i) => {
        // Boxes tipped toward the street, heaped.
        const hex = FRUIT[(i + row * 2 + Math.floor(seed * 7)) % FRUIT.length]!;
        const [l, r] = [u - 0.053, u + 0.053];
        s.surface(SURFACE.woodGrain);
        faceBox(s, f, l, y, at - 0.02, r, y + 0.026, at + 0.024, 0xb08a5c);
        s.surface(SURFACE.plain);
        for (let k = 0; k < 9; k++) {
          const c = p(
            l + 0.014 + (k % 4) * 0.0265 + (k > 3 ? 0.012 : 0),
            y + 0.03 + (k > 7 ? 0.034 : k > 3 ? 0.018 : 0),
            at + 0.012 - (k > 3 ? 0.012 : 0),
          );
          s.blob(
            c[0],
            c[1],
            c[2],
            0.0145,
            0.014,
            0.0145,
            vary(hex, () => roll(k, i), 1.6),
            0,
          );
        }
      });
      return;
    case 'tools':
      if (row === 1) {
        // Copper pans and a saw on hooks along a rail.
        const top = y + room - 0.03;
        faceBox(s, f, a, top, at - 0.022, b, top + 0.008, at - 0.014, 0x7a5638);
        each(0.085, (u, i) => {
          const hex = [0xb8693c, 0x6d7178, 0xc9824a][i % 3]!;
          const rr = 0.024 + 0.008 * roll(i, 1);
          const cy = top - 0.045 - rr;
          const pts = Array.from(
            { length: 10 },
            (_, k) =>
              [
                u + Math.cos((k / 10) * Math.PI * 2) * rr,
                cy + Math.sin((k / 10) * Math.PI * 2) * rr,
              ] as const,
          );
          facePoly(s, f, pts, at - 0.006, hex);
          facePoly(
            s,
            f,
            pts.map(([x, yy]) => [u + (x - u) * 0.76, cy + (yy - cy) * 0.76] as const),
            at - 0.004,
            mixHex(hex, 0xffffff, 0.22),
          );
          faceQuad(s, f, u - 0.004, cy + rr, u + 0.004, top, at - 0.007, mixHex(hex, 0x2b2430, 0.4));
        });
        return;
      }
      each(0.1, (u, i) => {
        if (i % 2) {
          pot(u, 0.026, 0.05, 0x4b4f55, 0x3b3e44);
          const c = p(u, y + 0.066, at);
          s.blob(c[0], c[1], c[2], 0.006, 0.006, 0.006, 0xb08a3e, 0);
        } else {
          s.surface(SURFACE.woodGrain);
          faceBox(s, f, u - 0.036, y, at - 0.018, u + 0.036, y + 0.034, at + 0.018, 0x957050);
          s.surface(SURFACE.plain);
          for (let k = 0; k < 4; k++) {
            const x = u - 0.025 + k * 0.017;
            faceBox(
              s,
              f,
              x - 0.003,
              y + 0.03,
              at - 0.003,
              x + 0.003,
              y + 0.075 + 0.012 * roll(k, i),
              at + 0.003,
              k % 2 ? 0x8a6442 : 0x6d7178,
            );
          }
        }
      });
      return;
    case 'hats':
      each(0.105, (u, i) => {
        const hex = FELT[Math.floor(roll(i, 1) * 4)]!;
        const c = p(u, 0, at);
        s.cylinder(c[0], c[2], 0.005, 0.005, y, y + 0.05, 0x7a5638, sides(6));
        s.cylinder(c[0], c[2], 0.038, 0.037, y + 0.05, y + 0.055, hex, sides(12));
        s.cylinder(c[0], c[2], 0.022, 0.019, y + 0.055, y + 0.088, hex, sides(10));
        s.cylinder(c[0], c[2], 0.0226, 0.0222, y + 0.056, y + 0.064, BOLTS[i % BOLTS.length]!, sides(10));
      });
      return;
    default:
      each(row === 0 ? 0.06 : 0.052, (u, i) => {
        const r = roll(i, 1);
        const hex = TINS[Math.floor(roll(i, 2) * TINS.length)]!;
        if (r < 0.34) {
          // A tin with a paper band.
          pot(u, 0.0195, 0.052, hex, mixHex(hex, 0x2b2430, 0.25));
          faceQuad(s, f, u - 0.012, y + 0.016, u + 0.012, y + 0.036, at + 0.0205, 0xefe3cc);
        } else if (r < 0.7) {
          // A jar with a cloth over its lid.
          pot(
            u,
            0.017,
            0.042,
            [0xb5512f, 0xd9a23c, 0x7a3f58, 0x8a6a2f][Math.floor(roll(i, 3) * 4)]!,
            0xf3ead8,
          );
        } else {
          // A bottle.
          const c = p(u, 0, at);
          s.cylinder(
            c[0],
            c[2],
            0.0125,
            0.0125,
            y,
            y + 0.05,
            [0x3f6b4a, 0x5a3f2a, 0x4a6f8a][Math.floor(roll(i, 3) * 3)]!,
            sides(8),
          );
          s.cylinder(c[0], c[2], 0.0125, 0.005, y + 0.05, y + 0.062, 0x3f6b4a, sides(8));
          s.cylinder(c[0], c[2], 0.005, 0.005, y + 0.062, y + 0.08, 0xb08a5c, sides(6));
        }
      });
  }
}

/** The two shelves of a case and everything on them, between `a` and `b` and from `y0` up to `y1`. */
export function displayOf(
  s: ShapeBuilder,
  f: Face,
  a: number,
  b: number,
  y0: number,
  y1: number,
  o: number,
  depth: number,
  wares: Wares,
  seed: number,
): void {
  if (s.silent) return;
  const mid = y0 + (y1 - y0) * 0.5;
  const at = o + depth * 0.5;
  // The shop's own lamp hangs over the case: its goods keep some of their color after dark (glow 5).
  const glow = s.glowNow;
  s.glow(5);
  s.surface(SURFACE.woodGrain);
  faceBox(s, f, a, mid - 0.008, o + 0.004, b, mid, o + depth * 0.86, 0x8a6442);
  s.surface(SURFACE.plain);
  shelfOf(s, f, a + 0.012, b - 0.012, y0, at, mid - y0 - 0.01, wares, 0, seed);
  shelfOf(s, f, a + 0.012, b - 0.012, mid, at, y1 - mid, wares, 1, seed);
  s.glow(glow);
}

// --- Lettering ------------------------------------------------------------------------------------------

/** A sign painter's capitals as strokes in a box one wide and one high (a letter's own width in `w`). */
const LETTERS: Record<string, { w: number; s: readonly (readonly (readonly [number, number])[])[] }> = {
  A: {
    w: 0.8,
    s: [
      [
        [0, 0],
        [0.5, 1],
        [1, 0],
      ],
      [
        [0.2, 0.36],
        [0.8, 0.36],
      ],
    ],
  },
  B: {
    w: 0.66,
    s: [
      [
        [0, 0],
        [0, 1],
        [0.7, 0.94],
        [0.8, 0.74],
        [0.6, 0.54],
        [0, 0.52],
      ],
      [
        [0.6, 0.54],
        [0.95, 0.4],
        [0.95, 0.14],
        [0.65, 0],
        [0, 0],
      ],
    ],
  },
  C: {
    w: 0.74,
    s: [
      [
        [0.98, 0.82],
        [0.7, 1],
        [0.3, 0.97],
        [0.02, 0.62],
        [0.05, 0.3],
        [0.35, 0.02],
        [0.75, 0],
        [1, 0.2],
      ],
    ],
  },
  D: {
    w: 0.74,
    s: [
      [
        [0, 0],
        [0, 1],
        [0.6, 0.93],
        [0.98, 0.6],
        [0.92, 0.28],
        [0.55, 0.02],
        [0, 0],
      ],
    ],
  },
  E: {
    w: 0.6,
    s: [
      [
        [0.95, 1],
        [0, 1],
        [0, 0],
        [1, 0],
      ],
      [
        [0, 0.52],
        [0.78, 0.52],
      ],
    ],
  },
  F: {
    w: 0.58,
    s: [
      [
        [1, 1],
        [0, 1],
        [0, 0],
      ],
      [
        [0, 0.52],
        [0.78, 0.52],
      ],
    ],
  },
  G: {
    w: 0.78,
    s: [
      [
        [0.96, 0.84],
        [0.66, 1],
        [0.28, 0.96],
        [0.02, 0.6],
        [0.06, 0.26],
        [0.4, 0],
        [0.96, 0.08],
        [0.96, 0.46],
        [0.6, 0.46],
      ],
    ],
  },
  H: {
    w: 0.74,
    s: [
      [
        [0, 0],
        [0, 1],
      ],
      [
        [1, 0],
        [1, 1],
      ],
      [
        [0, 0.52],
        [1, 0.52],
      ],
    ],
  },
  I: {
    w: 0.16,
    s: [
      [
        [0.5, 0],
        [0.5, 1],
      ],
    ],
  },
  J: {
    w: 0.46,
    s: [
      [
        [0.9, 1],
        [0.9, 0.24],
        [0.6, 0],
        [0.05, 0.12],
      ],
    ],
  },
  K: {
    w: 0.7,
    s: [
      [
        [0, 0],
        [0, 1],
      ],
      [
        [0.95, 1],
        [0.05, 0.46],
      ],
      [
        [0.32, 0.62],
        [1, 0],
      ],
    ],
  },
  L: {
    w: 0.56,
    s: [
      [
        [0, 1],
        [0, 0],
        [1, 0],
      ],
    ],
  },
  M: {
    w: 0.94,
    s: [
      [
        [0, 0],
        [0.08, 1],
        [0.5, 0.3],
        [0.92, 1],
        [1, 0],
      ],
    ],
  },
  N: {
    w: 0.76,
    s: [
      [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
      ],
    ],
  },
  O: {
    w: 0.84,
    s: [
      [
        [0.5, 1],
        [0.12, 0.82],
        [0, 0.5],
        [0.12, 0.18],
        [0.5, 0],
        [0.88, 0.18],
        [1, 0.5],
        [0.88, 0.82],
        [0.5, 1],
      ],
    ],
  },
  P: {
    w: 0.62,
    s: [
      [
        [0, 0],
        [0, 1],
        [0.7, 0.95],
        [0.98, 0.72],
        [0.7, 0.46],
        [0, 0.42],
      ],
    ],
  },
  Q: {
    w: 0.84,
    s: [
      [
        [0.5, 1],
        [0.12, 0.82],
        [0, 0.5],
        [0.12, 0.18],
        [0.5, 0],
        [0.88, 0.18],
        [1, 0.5],
        [0.88, 0.82],
        [0.5, 1],
      ],
      [
        [0.58, 0.28],
        [1, -0.08],
      ],
    ],
  },
  R: {
    w: 0.68,
    s: [
      [
        [0, 0],
        [0, 1],
        [0.68, 0.95],
        [0.92, 0.73],
        [0.65, 0.5],
        [0, 0.46],
      ],
      [
        [0.5, 0.48],
        [1, 0],
      ],
    ],
  },
  S: {
    w: 0.6,
    s: [
      [
        [0.92, 0.86],
        [0.55, 1],
        [0.12, 0.88],
        [0.1, 0.64],
        [0.85, 0.42],
        [0.92, 0.14],
        [0.5, 0],
        [0.04, 0.14],
      ],
    ],
  },
  T: {
    w: 0.66,
    s: [
      [
        [0, 1],
        [1, 1],
      ],
      [
        [0.5, 1],
        [0.5, 0],
      ],
    ],
  },
  U: {
    w: 0.74,
    s: [
      [
        [0, 1],
        [0, 0.28],
        [0.28, 0],
        [0.72, 0],
        [1, 0.28],
        [1, 1],
      ],
    ],
  },
  V: {
    w: 0.76,
    s: [
      [
        [0, 1],
        [0.5, 0],
        [1, 1],
      ],
    ],
  },
  W: {
    w: 1.02,
    s: [
      [
        [0, 1],
        [0.24, 0],
        [0.5, 0.72],
        [0.76, 0],
        [1, 1],
      ],
    ],
  },
  X: {
    w: 0.74,
    s: [
      [
        [0, 0],
        [1, 1],
      ],
      [
        [0, 1],
        [1, 0],
      ],
    ],
  },
  Y: {
    w: 0.72,
    s: [
      [
        [0, 1],
        [0.5, 0.5],
        [1, 1],
      ],
      [
        [0.5, 0.5],
        [0.5, 0],
      ],
    ],
  },
  Z: {
    w: 0.66,
    s: [
      [
        [0, 1],
        [1, 1],
        [0, 0],
        [1, 0],
      ],
    ],
  },
  '&': {
    w: 0.8,
    s: [
      [
        [1, 0],
        [0.24, 0.72],
        [0.3, 0.95],
        [0.56, 0.95],
        [0.6, 0.72],
        [0.06, 0.36],
        [0.1, 0.06],
        [0.5, 0],
        [0.96, 0.42],
      ],
    ],
  },
  "'": {
    w: 0.12,
    s: [
      [
        [0.5, 1],
        [0.4, 0.78],
      ],
    ],
  },
};

/** How wide `text` runs in letters `h` high. */
export function letteredWidth(text: string, h: number): number {
  let w = 0;
  for (const c of text) w += c === ' ' ? 0.42 : (LETTERS[c]?.w ?? 0.5) * 0.86 + 0.24;
  return Math.max(0, w - 0.24) * h;
}

/**
 * Paints `text` (capitals) on a face, its middle at (u, y), letters `h` high, no wider than `room`. With
 * `shade` each stroke throws a painted shadow down and to the right, as a sign painter's do.
 */
export function letterOn(
  s: ShapeBuilder,
  f: Face,
  text: string,
  u: number,
  y: number,
  h: number,
  room: number,
  o: number,
  hex: number,
  shade?: number,
): void {
  if (s.silent) return;
  const fit = Math.min(h, (h * room) / letteredWidth(text, h));
  const k = f.dir === 'z+' || f.dir === 'x-' ? 1 : -1;
  let x = -letteredWidth(text, fit) / 2;
  for (const c of text) {
    if (c === ' ') {
      x += 0.42 * fit;
      continue;
    }
    const l = LETTERS[c];
    if (!l) continue;
    const w = l.w * 0.86 * fit;
    const d = fit * 0.055;
    if (shade !== undefined)
      for (const st of l.s)
        brushOn(
          s,
          f,
          st.map(([a, b]) => [u + k * (x + a * w + d), y - fit / 2 + b * fit - d] as const),
          fit * 0.075,
          o - 0.0008,
          shade,
        );
    for (const st of l.s)
      brushOn(
        s,
        f,
        st.map(([a, b]) => [u + k * (x + a * w), y - fit / 2 + b * fit] as const),
        fit * 0.075,
        o,
        hex,
      );
    x += w + 0.24 * fit;
  }
}

/** The card in a shop's door, on its string. */
export function openCard(s: ShapeBuilder, f: Face, u: number, y: number, o: number): void {
  const card = 0xf1e6cc;
  s.surface(SURFACE.plain);
  for (const k of [-1, 1] as const)
    brushOn(
      s,
      f,
      [
        [u + k * 0.026, y + 0.016],
        [u, y + 0.045],
      ],
      0.0011,
      o,
      0x5a4434,
    );
  faceBox(s, f, u - 0.036, y - 0.017, o, u + 0.036, y + 0.017, o + 0.003, card, true);
  letterOn(s, f, 'OPEN', u, y, 0.021, 0.06, o + 0.0036, 0x9c3f38);
}

/** What a shop's board says, by what it sells. */
export const SHOP_WORDS: Record<Wares, readonly string[]> = {
  bread: ['BREAD & BUNS', 'WARM LOAVES', 'THE EARLY OVEN'],
  cheese: ['GOOD CHEESE', 'CURDS & WHEY', 'THE RIPE ROUND'],
  cloth: ['CLOTH & THREAD', 'FINE BOLTS', 'NEEDLE & PINS'],
  candles: ['CANDLES', 'WAX & WICK', 'LONG EVENINGS'],
  fruit: ['APPLES TODAY', 'FROM THE HILL', 'GREENS & ROOTS'],
  tools: ['POTS & PANS', 'SHARP THINGS', 'NAILS BY WEIGHT'],
  jars: ['SUNDRIES', 'THIS & THAT', 'TEA & TREACLE'],
  hats: ['HATS', 'HEADS & BRIMS', 'FELT & RIBBON'],
};

/** A board that stands on the pavement with today's news chalked on it, facing along the wall's own way. */
export function stepBoard(s: ShapeBuilder, f: Face, u: number, o: number, wares: Wares, seed: number): void {
  const out = outwardOf(f);
  const [w, h, lean] = [0.075, 0.23, 0.045];
  const slate = 0x3d4a48;
  const wood = 0x8a5f3c;
  const line: Face = f;
  s.surface(SURFACE.woodGrain);
  // Two leaves hinged at the top: the front one framed, its slate a little inside the frame.
  const leaf = (k: 1 | -1): void => {
    const p = (uu: number, yy: number, lift: number): V3 =>
      facePoint(line, uu, yy, o + k * (lean * (1 - yy / h) + lift));
    const n: V3 = [out[0] * k, 0.2, out[2] * k];
    s.quad(p(u - w, 0, 0.004), p(u + w, 0, 0.004), p(u + w, h, 0.004), p(u - w, h, 0.004), wood, n);
    s.quad(
      p(u - w + 0.012, 0.045, 0.006),
      p(u + w - 0.012, 0.045, 0.006),
      p(u + w - 0.012, h - 0.012, 0.006),
      p(u - w + 0.012, h - 0.012, 0.006),
      slate,
      n,
    );
    s.quad(
      p(u - w, 0, -0.004),
      p(u + w, 0, -0.004),
      p(u + w, h, -0.004),
      p(u - w, h, -0.004),
      mixHex(wood, 0x2b2430, 0.3),
      [-n[0], 0, -n[2]],
    );
  };
  leaf(1);
  leaf(-1);
  for (const k of [-1, 1] as const) {
    const e = u + k * w;
    const side = facePoint(f, k, 0, 0);
    const zero = facePoint(f, 0, 0, 0);
    const n: V3 = [side[0] - zero[0], 0, side[2] - zero[2]];
    for (const d of [1, -1] as const)
      s.quad(
        facePoint(f, e, 0, o + d * (lean - 0.004)),
        facePoint(f, e, 0, o + d * (lean + 0.004)),
        facePoint(f, e, h, o + d * 0.004),
        facePoint(f, e, h, o - d * 0.002),
        wood,
        n,
      );
  }
  // The chalk: a line of letters, a rule, and strokes that stand for the small print.
  s.surface(SURFACE.plain);
  const tilt: Face = f;
  const chalk = 0xe9e4d6;
  const depthAt = (yy: number): number => o + lean * (1 - yy / h) + 0.0075;
  const word = {
    bread: 'BUNS',
    cheese: 'CURDS',
    cloth: 'OFFCUTS',
    candles: 'WICKS',
    fruit: 'RIPE',
    tools: 'POTS',
    jars: 'JAM',
    hats: 'HATS',
  }[wares];
  if (s.close) letterOn(s, tilt, word, u, 0.178, 0.034, w * 1.5, depthAt(0.16), chalk);
  else faceQuad(s, tilt, u - w * 0.6, 0.168, u + w * 0.6, 0.19, depthAt(0.178), mixHex(chalk, slate, 0.35));
  for (let i = 0; i < 4; i++) {
    const yy = 0.135 - i * 0.02;
    const half = w * (0.42 + 0.3 * spotHash(seed, i, 3));
    faceQuad(
      s,
      tilt,
      u - half,
      yy,
      u + half * 0.7,
      yy + 0.005,
      depthAt(yy) + 0.0005,
      i === 3 ? 0xe7b84f : chalk,
    );
  }
}
