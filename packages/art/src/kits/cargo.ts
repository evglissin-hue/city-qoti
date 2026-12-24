// What a good looks like when there is a load of it: on the cart's bed, tied down for the road. Each good is
// loaded the way it would be (logs chained, sacks laid in two tiers, casks on their sides with a chock, hay
// roped down over the rails), so one can tell from the bridge what is coming into the town.
import { mixHex, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { bar, block, cross, hang, lathe, loft, off, rod, sheet, tone, unit } from './handwork';
import { basket, book } from './laid';
import { cask, crate, sack } from './stores';

const TAU = Math.PI * 2;
const HEMP = 0xcdb27c;
const endGrain = (hex: number): number => mixHex(hex, 0xf2d3a0, 0.5);

/** The bed a load lies on: half its width, its two ends, its top. */
export interface Bed {
  half: number;
  z0: number;
  z1: number;
  y: number;
}

type Loader = (s: ShapeBuilder, b: Bed, rnd: () => number) => void;

/** A rope over a load from rail to rail at z, its crown at `y`. */
function lash(s: ShapeBuilder, b: Bed, z: number, y: number, k = 1): void {
  s.surface(SURFACE.plain);
  const w = b.half + 0.014;
  rod(
    s,
    [
      [-w, b.y + 0.09, z],
      [-w * 0.86 * k, y - 0.03, z],
      [-w * 0.45, y, z + 0.004],
      [w * 0.45, y, z - 0.004],
      [w * 0.86 * k, y - 0.03, z],
      [w, b.y + 0.09, z],
    ],
    0.0052,
    HEMP,
    { sides: 4 },
  );
}

/** Round timber from a to b with its bark on: ringed ends, a hair thinner toward the top of the tree. */
export function roundLog(s: ShapeBuilder, a: V3, b: V3, r: number, bark: number, m = 8): void {
  const f = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const u = unit(cross(f, [0, 1, 0]));
  const v = cross(u, f);
  const dir = (j: number): V3 => off(off([0, 0, 0], u, Math.cos((j / m) * TAU)), v, Math.sin((j / m) * TAU));
  const back: V3 = [-f[0], -f[1], -f[2]];
  for (let j = 0; j < m; j++) {
    const [p, q] = [dir(j), dir(j + 1)];
    s.quad(
      off(a, p, r),
      off(a, q, r),
      off(b, q, r * 0.94),
      off(b, p, r * 0.94),
      j % 3 ? bark : tone(bark, 0.14),
      dir(j + 0.5),
    );
    for (const [c, n, k] of [
      [a, back, r],
      [b, f, r * 0.94],
    ] as const) {
      s.quad(off(c, p, k), off(c, q, k), off(c, q, k * 0.8), off(c, p, k * 0.8), tone(bark, -0.1), n);
      s.tri(off(c, p, k * 0.8), off(c, q, k * 0.8), off(c, n, 0.002), j % 2 ? 0xe2bf8c : 0xd6ad78, n);
    }
  }
}

/** Three logs below and two on top, chained. */
const logs: Loader = (s, b, rnd) => {
  const r = 0.056;
  s.surface(SURFACE.timber);
  const row = (n: number, y: number): void => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * r * 2.02;
      const k = r * (0.9 + rnd() * 0.14);
      const slip = rnd() * 0.05;
      roundLog(
        s,
        [x, y, b.z0 - 0.02 - slip],
        [x, y, b.z1 - 0.02 + rnd() * 0.03],
        k,
        vary(0x7d5a40, rnd, 1.6),
      );
    }
  };
  row(3, b.y + r);
  row(2, b.y + r * 2.72);
  s.surface(SURFACE.wroughtIron);
  for (const z of [b.z0 + 0.14, b.z1 - 0.15]) {
    const w = b.half + 0.012;
    rod(
      s,
      [
        [-w, b.y + 0.1, z],
        [-r * 1.7, b.y + r * 3.4, z],
        [0, b.y + r * 3.86, z],
        [r * 1.7, b.y + r * 3.4, z],
        [w, b.y + 0.1, z],
      ],
      0.0066,
      0x6f7078,
      { sides: 4 },
    );
  }
};

const planks: Loader = (s, b, rnd) => {
  s.surface(SURFACE.woodGrain);
  for (const z of [b.z0 + 0.12, b.z1 - 0.12])
    bar(s, [-b.half + 0.03, b.y + 0.012, z], [b.half - 0.03, b.y + 0.012, z], palette.darkWood, {
      w: 0.03,
      h: 0.024,
      soft: 0,
    });
  for (let row = 0; row < 5; row++)
    for (let i = 0; i < 4; i++) {
      if (row === 4 && i > 1) continue;
      const own = vary(row % 2 ? 0xd2a470 : 0xe0b983, rnd, 1.4);
      const x = (i - 1.5) * 0.09 + (rnd() - 0.5) * 0.008;
      const slip = (rnd() - 0.5) * 0.05;
      const y = b.y + 0.036 + row * 0.0245;
      bar(s, [x, y, b.z0 - 0.03 + slip], [x, y, b.z1 - 0.005 + slip], own, {
        w: 0.084,
        h: 0.022,
        wear: 0.26,
        soft: 0.2,
        end: endGrain(own),
        noBase: true,
        bow: row > 2 ? -0.004 : 0,
      });
    }
  lash(s, b, b.z0 + 0.14, b.y + 0.168, 0.94);
  lash(s, b, b.z1 - 0.16, b.y + 0.15, 0.94);
};

const stone: Loader = (s, b, rnd) => {
  s.surface(SURFACE.plain);
  for (const [x, z, w, h, d, t] of [
    [-0.1, -0.24, 0.088, 0.052, 0.08, 0.06],
    [0.098, -0.23, 0.092, 0.058, 0.085, -0.05],
    [-0.104, -0.05, 0.09, 0.056, 0.082, -0.04],
    [0.096, -0.045, 0.086, 0.05, 0.078, 0.08],
    [-0.02, 0.12, 0.13, 0.054, 0.066, 0.03],
  ] as const)
    block(s, [x, b.y + h, z], [w, h, d], vary(0xc2b8a6, rnd, 1.6), rnd, {
      soft: 0.014,
      rough: 0.006,
      turn: t,
      wear: 0.2,
    });
  for (const [x, z, t] of [
    [-0.03, -0.17, 0.4],
    [0.06, 0.0, -0.3],
  ] as const)
    block(s, [x, b.y + 0.155, z], [0.082, 0.045, 0.07], vary(0xcbc1ae, rnd, 1.6), rnd, {
      soft: 0.014,
      rough: 0.006,
      turn: t,
      wear: 0.2,
    });
};

const bricks: Loader = (s, b, rnd) => {
  s.surface(SURFACE.plain);
  const [L, W, H] = [0.052, 0.024, 0.018];
  for (let row = 0; row < 5; row++) {
    const [nx, nz] = row < 4 ? [4, 9 - row] : [3, 3];
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        // Only what shows: the outside of the stack and its top.
        if (row < 3 && i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
        const x = (i - (nx - 1) / 2) * L * 2.02 + (rnd() - 0.5) * 0.005;
        const z = -0.05 + (j - (nz - 1) / 2) * W * 2.1 + (rnd() - 0.5) * 0.004;
        const c = vary(rnd() < 0.2 ? 0x9a4f3a : 0xc06f52, rnd, 1.8);
        const y0 = b.y + row * H * 2.04;
        s.box(x - L, y0, z - W, x + L, y0 + H * 2, z + W, c, 'b');
      }
  }
};

const sacks =
  (hex: number, open?: number): Loader =>
  (s, b, rnd) => {
    for (const [x, z, t] of [
      [-0.125, -0.26, 0],
      [0.0, -0.27, 0],
      [0.125, -0.25, 0],
      [-0.12, -0.1, 0],
      [0.01, -0.1, 0],
      [0.128, -0.09, 0],
      [-0.115, 0.06, 0],
      [0.03, 0.07, 0],
    ] as const)
      sack(s, x, b.y + t, z, 0.062, 0.155, vary(hex, rnd, 1), rnd);
    // Two thrown on top, and one of them open for anybody to look into.
    s.surface(SURFACE.cloth);
    sack(s, -0.05, b.y + 0.105, -0.18, 0.062, 0.14, vary(hex, rnd, 1), rnd, open);
    sack(s, 0.07, b.y + 0.105, -0.05, 0.06, 0.145, vary(hex, rnd, 1), rnd);
  };

/** A point a fraction `t` of the way round a rectangle with its corners taken off, and the way it faces. */
function rim(t: number, w: number, l: number, r: number): [x: number, z: number, nx: number, nz: number] {
  const [a, b, turn] = [w - r, l - r, (Math.PI / 2) * r];
  let d = (((t % 1) + 1) % 1) * (4 * (a + b) + 4 * turn);
  for (let q = 0; q < 4; q++) {
    const [c, e, long] = [[1, 0, -1, 0][q]!, [0, 1, 0, -1][q]!, q % 2 ? 2 * a : 2 * b];
    if (d <= long) return [c * w - e * (d - long / 2), e * l + c * (d - long / 2), c, e];
    d -= long;
    if (d <= turn) {
      const [nx, nz] = [Math.cos((q * Math.PI) / 2 + d / r), Math.sin((q * Math.PI) / 2 + d / r)];
      return [(q === 0 || q === 3 ? a : -a) + nx * r, (q < 2 ? b : -b) + nz * r, nx, nz];
    }
    d -= turn;
  }
  return [w, 0, 1, 0];
}

/** The courses hay is pitched in: from and to what height over the bed, and how far each bellies past it. */
const COURSES: readonly (readonly [y0: number, y1: number, foot: number, belly: number, top: number])[] = [
  [0.05, 0.142, 0.052, 0.074, 0.05],
  [0.116, 0.216, 0.078, 0.084, 0.026],
  [0.19, 0.282, 0.05, 0.036, -0.055],
];

const hay =
  (hex: number): Loader =>
  (s, b, rnd) => {
    // Pitched up course on course, each forked out past the one below and combed down over it, so the load
    // stands wider at its shoulders than the cart is and its edges are all ends of straw.
    s.surface(SURFACE.plain);
    const [N, zm, L] = [26, (b.z0 + b.z1) / 2 - 0.02, (b.z1 - b.z0) / 2 + 0.012];
    const crown = b.y + 0.318;
    const lump = COURSES.map(() => Array.from({ length: N }, () => (rnd() - 0.5) * 0.034));
    /** On the course `k`, `t` round it, `v` up it (0 its foot, 1 where the next lies on it). */
    const at = (k: number, t: number, v: number): { p: V3; n: V3 } => {
      const [y0, y1, foot, belly, top] = COURSES[k]!;
      const out = v < 0.5 ? foot + (belly - foot) * v * 2 : belly + (top - belly) * (v * 2 - 1);
      const j = ((t % 1) + 1) % 1;
      const [f, g] = [Math.floor(j * N) % N, (j * N) % 1];
      const r = lump[k]![f]! * (1 - g) + lump[k]![(f + 1) % N]! * g;
      const [x, z, nx, nz] = rim(t, b.half + out + r, L + out + r, 0.085);
      return { p: [x, b.y + y0 + (y1 - y0) * v + r * 0.3, zm + z], n: unit([nx, -0.2 + v * 1.1, nz]) };
    };
    const straw = (k: number): number => tone(hex, [-0.07, 0.02, 0.12][k]!);
    COURSES.forEach((_, k) => {
      for (let j = 0; j < N; j++) {
        const c = vary(straw(k), rnd, 0.9);
        // Its upper edge is in the shade of the course that lies on it; the last one runs in to the crown.
        const hue = [tone(c, 0.02), tone(c, 0.12), k < 2 ? tone(c, -0.34) : tone(c, 0.2)];
        for (const i of [0, 1]) {
          const [p, q] = [at(k, j / N, i / 2), at(k, (j + 1) / N, i / 2)];
          const [u, w] = [at(k, (j + 1) / N, (i + 1) / 2), at(k, j / N, (i + 1) / 2)];
          s.triNv(p.p, q.p, u.p, p.n, q.n, u.n, hue[i]!, hue[i]!, hue[i + 1]!);
          s.triNv(p.p, u.p, w.p, p.n, u.n, w.n, hue[i]!, hue[i + 1]!, hue[i + 1]!);
        }
        if (k === 2) {
          const [p, q] = [at(k, j / N, 1), at(k, (j + 1) / N, 1)];
          const m: V3 = [0, crown, zm + Math.max(-L * 0.5, Math.min(L * 0.5, (p.p[2] - zm) * 0.7))];
          const o: V3 = [0, crown, zm + Math.max(-L * 0.5, Math.min(L * 0.5, (q.p[2] - zm) * 0.7))];
          s.triNv(p.p, q.p, o, p.n, q.n, [0, 1, 0], hue[2]!, hue[2]!, tone(c, 0.26));
          s.triNv(p.p, o, m, p.n, [0, 1, 0], [0, 1, 0], hue[2]!, tone(c, 0.26), tone(c, 0.26));
        }
      }
      // The ends of it, hanging over the course below: longest at the tail, where nobody combed it.
      for (let j = 0; j < N * 3; j++) {
        const t = (j + rnd() * 0.7) / (N * 3);
        const [a, e] = [at(k, t, 0.12), at(k, t + (0.6 + rnd() * 0.5) / (N * 3) + 0.004, 0.12)];
        const tail = a.n[2] < -0.6 && k === 0 ? 1.7 : 1;
        const m = (rnd() - 0.5) * 0.02;
        s.tri(
          off(a.p, a.n, 0.002),
          off(e.p, e.n, 0.002),
          [
            (a.p[0] + e.p[0]) / 2 + a.n[0] * 0.007 + m * a.n[2],
            a.p[1] - (0.026 + rnd() * 0.034) * tail,
            (a.p[2] + e.p[2]) / 2 + a.n[2] * 0.007 - m * a.n[0],
          ],
          vary(tone(straw(k), rnd() < 0.3 ? -0.1 : 0.1), rnd, 1.2),
          a.n,
        );
      }
    });
    // The way the rake went: long straws lying down the sides, and across the top.
    const lie = (a: V3, e: V3, n: V3, w: number): void => {
      const side = unit(cross([e[0] - a[0], e[1] - a[1], e[2] - a[2]], n));
      const c = vary(tone(hex, rnd() < 0.42 ? -0.26 : 0.4), rnd, 1.2);
      s.tri(off(a, side, -w), off(a, side, w), e, c, n);
    };
    for (let i = 0; i < 84; i++) {
      const [k, t, v] = [i % 3, rnd(), 0.45 + rnd() * 0.35];
      const [a, e] = [at(k, t, v), at(k, t + (rnd() - 0.5) * 0.02, Math.max(0.03, v - 0.4 - rnd() * 0.2))];
      lie(off(a.p, a.n, 0.0025), off(e.p, e.n, 0.004), a.n, 0.005 + rnd() * 0.004);
    }
    for (let i = 0; i < 30; i++) {
      const [x, z, d] = [(rnd() - 0.5) * 0.16, zm + (rnd() - 0.5) * 1.3 * L, rnd() < 0.5 ? -1 : 1];
      lie(
        [x, crown + 0.003 - Math.abs(x) * 0.18, z],
        [x + d * 0.09, crown + 0.012 - Math.abs(x + d * 0.09) * 0.2, z + (rnd() - 0.5) * 0.07],
        [0, 1, 0],
        0.0065,
      );
    }
    // And what no rake lays flat: straws standing off its shoulders, all round and along the top.
    for (let i = 0; i < 44; i++) {
      const [t, k] = [(i + rnd()) / 44, 1 + (i % 2)];
      const a = at(k, t, k === 2 ? 0.7 : 0.5);
      const [out, up, w] = [0.018 + rnd() * 0.026, 0.004 + rnd() * 0.024, 0.0045 + rnd() * 0.0025];
      const along = (rnd() - 0.5) * 0.04;
      const e: V3 = [
        a.p[0] + a.n[0] * out - a.n[2] * along,
        a.p[1] + up,
        a.p[2] + a.n[2] * out + a.n[0] * along,
      ];
      // Seen against the sky or the hill, so both its sides are lit the same: a dark one reads as a thorn.
      const c = vary(tone(hex, rnd() < 0.3 ? 0.12 : 0.36), rnd, 1.4);
      const [m, o] = [off(a.p, [-a.n[2], 0, a.n[0]], -w), off(a.p, [-a.n[2], 0, a.n[0]], w)];
      const n = unit([a.n[0], 0.9, a.n[2]]);
      s.triNv(m, o, e, n, n, n, c, c, c, [a.n[0], 0.7, a.n[2]]);
      s.triNv(m, o, e, n, n, n, c, c, c, [-a.n[0], -0.7, -a.n[2]]);
    }
    // Two ropes over it, sunk where they cross.
    for (const z of [-0.42, 0.4]) {
      const side = (k: number, y: number): V3 => [b.half + COURSES[k]![3] + 0.004, b.y + y, zm + z * L];
      const right: V3[] = [
        [b.half + 0.012, b.y + 0.02, zm + z * L],
        side(0, 0.09),
        side(1, 0.168),
        [b.half + COURSES[2]![3], b.y + 0.246, zm + z * L],
        [b.half * 0.5, b.y + 0.304, zm + z * L],
      ];
      const left = [...right].reverse().map(([x, y, w]): V3 => [-x, y, w]);
      rod(s, [...right, [0, crown + 0.001, zm + z * L], ...left], 0.0062, HEMP, { sides: 4 });
    }
    // The fork stuck in the top.
    s.surface(SURFACE.woodGrain);
    rod(
      s,
      [
        [0.05, b.y + 0.28, zm - 0.02],
        [0.1, b.y + 0.52, zm - 0.09],
      ],
      0.0072,
      0xd2b182,
      { sides: 5, caps: true },
    );
  };

/** Casks on their sides, nose to tail, a chock under each and one standing at the tail. */
const casks: Loader = (s, b, rnd) => {
  for (const [z, r] of [
    [-0.11, 0.098],
    [0.13, 0.094],
  ] as const) {
    cask(s, [-0.12, b.y + r + 0.012, z], r, 0.24, vary(palette.wood, rnd, 1), rnd, {
      axis: [1, 0, 0],
      staves: 10,
      bung: true,
    });
    s.surface(SURFACE.woodGrain);
    for (const k of [-1, 1])
      bar(
        s,
        [-0.13, b.y + 0.014, z + k * r * 0.72],
        [0.13, b.y + 0.014, z + k * r * 0.72],
        palette.darkWood,
        { w: 0.03, h: 0.028, soft: 0 },
      );
  }
  cask(s, [-0.09, b.y, -0.29], 0.066, 0.17, vary(palette.wood, rnd, 1), rnd, { staves: 8 });
  cask(s, [0.09, b.y, -0.285], 0.062, 0.16, vary(palette.wood, rnd, 1), rnd, { staves: 8 });
  lash(s, b, 0.01, b.y + 0.222, 0.8);
};

/** A fleece rolled up and corded, its end toward you: `r` is half its height, `M` how many sides it has. */
export function rolledFleece(s: ShapeBuilder, [x, y, z]: V3, r: number, rnd: () => number, M = 10): void {
  const was = s.currentSurface;
  const [rx, ry, rz] = [r * 1.03, r * 0.86, r * 1.02];
  s.surface(SURFACE.plain);
  const wool = vary(0xefe8d8, rnd, 0.8);
  // Swelled each side of its cord, lit from above and gray beneath.
  const turns = [
    [-1, 0.5],
    [-0.8, 0.86],
    [-0.42, 1],
    [-0.1, 0.9],
    [0.24, 1.02],
    [0.66, 0.94],
    [0.92, 0.7],
  ] as const;
  const plump = turns
    .filter((_, i) => M >= 10 || (i !== 1 && i !== 4))
    .map(([t, k]) => [t, k * (0.97 + rnd() * 0.06)] as const);
  loft(
    s,
    plump.map(([t, k]) => [[x, y - (1 - k) * ry * 0.12, z + t * rz], k * rx, k * ry]),
    M,
    (_, up) => tone(wool, up > 0 ? 0.42 * up : 0.24 * up),
  );
  for (const [n, [t, k]] of [
    [-1, plump[0]!],
    [1, plump[plump.length - 1]!],
  ] as const) {
    const at = (j: number, q: number, d: number): V3 => {
      const a = (j / M) * TAU;
      return [
        x + Math.cos(a) * k * rx * q,
        y - (1 - k) * ry * 0.12 + Math.sin(a) * k * ry * q,
        z + t * rz + n * d,
      ];
    };
    for (let j = 0; j < M; j++) {
      const g: V3 = unit([at(j + 0.5, 1, 0)[0] - x, at(j + 0.5, 1, 0)[1] - y, n * r * 0.8]);
      s.triNv(
        at(j, 1, 0),
        at(j + 1, 1, 0),
        at(0, 0, r * 0.12),
        g,
        g,
        [0, 0, n],
        tone(wool, -0.02),
        tone(wool, -0.02),
        tone(wool, 0.2),
        [0, 0, n],
      );
    }
  }
  // The turns of the roll, seen on its end, and the cord about its middle.
  const [t1, k1] = plump[plump.length - 1]!;
  const start = rnd() * TAU;
  rod(
    s,
    Array.from({ length: M + 3 }, (_, i): V3 => {
      const [a, q] = [start + (i / (M + 2)) * TAU * 1.6, 0.82 - (i / (M + 2)) * 0.68];
      return [
        x + Math.cos(a) * q * k1 * rx,
        y - (1 - k1) * ry * 0.12 + Math.sin(a) * q * k1 * ry,
        z + t1 * rz + (1 - q) * r * 0.12 + r * 0.012,
      ];
    }),
    r * 0.042,
    tone(wool, -0.26),
    { sides: 3 },
  );
  rod(
    s,
    Array.from({ length: M + 1 }, (_, i): V3 => [
      x + Math.cos((i / M) * TAU) * rx * 0.915,
      y - ry * 0.012 + Math.sin((i / M) * TAU) * ry * 0.915,
      z - rz * 0.1,
    ]),
    r * 0.046,
    0xa9875c,
    { sides: M >= 10 ? 4 : 3 },
  );
  s.surface(was);
}

/** Fleeces rolled and corded, soft as they look. */
const fleeces: Loader = (s, b, rnd) => {
  for (const [x, y, z, r] of [
    [-0.115, 0.079, -0.25, 0.1],
    [0.115, 0.082, -0.24, 0.102],
    [-0.115, 0.08, -0.06, 0.1],
    [0.115, 0.078, -0.05, 0.1],
    [0, 0.076, 0.11, 0.1],
    [0, 0.198, -0.16, 0.1],
  ] as const)
    rolledFleece(s, [x, b.y + y, z], r, rnd);
};

/** Bolts of cloth laid like logs, their ends rolled. */
const bolts: Loader = (s, b, rnd) => {
  const dyes = [0x7f9bb5, 0xc98a7e, 0x8fa37a, 0xe0b45c, 0x9f8fc4, 0xc9604f, 0x5f8f8a];
  let i = 0;
  for (const [n, y] of [
    [4, 0.044],
    [3, 0.118],
    [2, 0.19],
  ] as const)
    for (let k = 0; k < n; k++) {
      const c = vary(dyes[i++ % dyes.length]!, rnd, 0.8);
      const x = (k - (n - 1) / 2) * 0.094;
      const [z0, z1] = [b.z0 + 0.03 + rnd() * 0.04, b.z1 - 0.1 - rnd() * 0.04];
      s.surface(SURFACE.cloth);
      rod(
        s,
        [
          [x, b.y + y, z0],
          [x, b.y + y, z1],
        ],
        0.044,
        c,
        { sides: 8 },
      );
      for (const [z, d] of [
        [z0, -1],
        [z1, 1],
      ] as const) {
        rod(
          s,
          [
            [x, b.y + y, z - d * 0.001],
            [x, b.y + y, z],
          ],
          0.044,
          tone(c, -0.14),
          { sides: 8, caps: true },
        );
        rod(
          s,
          [
            [x, b.y + y, z],
            [x, b.y + y, z + d * 0.002],
          ],
          0.026,
          tone(c, 0.24),
          { sides: 8, caps: true },
        );
        rod(
          s,
          [
            [x, b.y + y, z],
            [x, b.y + y, z + d * 0.012],
          ],
          0.0105,
          0xd2b182,
          { sides: 6, caps: true },
        );
      }
    }
  lash(s, b, b.z0 + 0.15, b.y + 0.238, 0.78);
};

/** A milk churn, `k` of the full size (0.23 tall). */
export function churn(s: ShapeBuilder, x: number, y: number, z: number, tin: number, k = 1): void {
  const was = s.currentSurface;
  s.surface(SURFACE.zinc);
  const t = (r: number, h: number, hex: number): readonly [number, number, number] => [r * k, y + h * k, hex];
  lathe(
    s,
    [
      t(0.068, 0, tone(tin, -0.3)),
      t(0.076, 0.012, tin),
      t(0.074, 0.12, tone(tin, 0.12)),
      t(0.045, 0.17, tone(tin, 0.2)),
      t(0.043, 0.192, tin),
      t(0.056, 0.2, tone(tin, 0.4)),
      t(0.054, 0.216, tin),
      t(0, 0.226, tone(tin, 0.2)),
    ],
    9,
    { x, z },
  );
  lathe(
    s,
    [t(0.0752, 0.05, tone(tin, -0.2)), t(0.0785, 0.055, tone(tin, 0.3)), t(0.0752, 0.062, tone(tin, -0.1))],
    9,
    { x, z },
  );
  s.surface(was);
}

/** A sheaf stood on its foot: straw to the band, ears nodding over it. */
export function sheaf(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  h: number,
  hex: number,
  rnd: () => number,
): void {
  const was = s.currentSurface;
  const lean: readonly [number, number] = [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3];
  const at = { x: x - lean[0] * y, z: z - lean[1] * y, lean, turn: rnd() };
  s.surface(SURFACE.thatch);
  lathe(
    s,
    [
      [h * 0.27, y, tone(hex, -0.2)],
      [h * 0.2, y + h * 0.24, hex],
      [h * 0.115, y + h * 0.5, tone(hex, 0.05)],
      [h * 0.2, y + h * 0.72, hex],
      [h * 0.24, y + h * 0.86, tone(hex, 0.16)],
      [0, y + h * 0.98, tone(hex, 0.1)],
    ],
    8,
    at,
  );
  s.surface(SURFACE.plain);
  lathe(
    s,
    [
      [h * 0.12, y + h * 0.46, 0x9a7a42],
      [h * 0.138, y + h * 0.5, 0xb8954f],
      [h * 0.12, y + h * 0.54, 0x9a7a42],
    ],
    7,
    at,
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rnd() * 0.4;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const p = (r: number, v: number, w: number): V3 => [
      x + lean[0] * v * h + c * r * h - d * w,
      y + v * h,
      z + lean[1] * v * h + d * r * h + c * w,
    ];
    const ear = vary(tone(hex, 0.22), rnd, 1.2);
    s.tri(p(0.2, 0.82, -0.008), p(0.2, 0.82, 0.008), p(0.34 + rnd() * 0.07, 0.94 + rnd() * 0.08, 0), ear, [
      c,
      0.8,
      d,
    ]);
    s.tri(p(0.2, 0.82, -0.008), p(0.2, 0.82, 0.008), p(0.34, 0.95, 0), tone(ear, -0.16), [-c, -0.4, -d]);
  }
  s.surface(was);
}

const churns: Loader = (s, b, rnd) => {
  for (const [x, z] of [
    [-0.11, -0.25],
    [0.11, -0.25],
    [-0.11, -0.06],
    [0.11, -0.06],
    [-0.1, 0.12],
    [0.1, 0.12],
  ] as const)
    churn(s, x, b.y, z, vary(0xbcc1c4, rnd, 0.8));
};

/** Crates of `load` in two tiers, and a tilt thrown over the back ones. */
const crates =
  (load: Parameters<typeof crate>[5], second: Parameters<typeof crate>[5] = load): Loader =>
  (s, b, rnd) => {
    const w = (): number => vary(0xb98d5c, rnd, 1.6);
    for (const [x, z, t, l] of [
      [-0.108, -0.26, 0.03, load],
      [0.108, -0.255, -0.04, load],
      [-0.108, -0.055, -0.03, second],
      [0.108, -0.05, 0.03, load],
      [0.0, 0.13, 0.05, load],
    ] as const)
      crate(s, [x, b.y, z], [0.1, 0.105, 0.086], t, w(), l, rnd);
    crate(s, [0.012, b.y + 0.112, -0.16], [0.1, 0.1, 0.084], 0.22, w(), second, rnd);
  };

/** Shut crates under a tilt roped down: whatever has no look of its own, and what must keep dry. */
const tilted =
  (cloth: number): Loader =>
  (s, b, rnd) => {
    for (const [x, z] of [
      [-0.105, 0.12],
      [0.105, 0.125],
    ] as const)
      crate(s, [x, b.y, z], [0.1, 0.12, 0.08], (rnd() - 0.5) * 0.1, vary(0xb98d5c, rnd, 1.4), 'shut', rnd);
    s.surface(SURFACE.cloth);
    const c = vary(cloth, rnd, 0.5);
    const top = (z: number): number => b.y + 0.2 + 0.05 * Math.sin(z * 17 + 1) + (z < -0.05 ? 0.03 : 0);
    sheet(
      s,
      8,
      8,
      (v, u) => {
        const z = b.z0 + 0.01 + v * (b.z1 - b.z0 - 0.19);
        const x = (u * 2 - 1) * 1.5;
        const over = Math.max(0, Math.abs(x) - 1);
        const h = top(z) - 0.025 * x * x * (1 - Math.min(1, over * 3));
        const end = Math.max(0, 0.12 - v) * 0.9 + Math.max(0, v - 0.9) * 0.8;
        return [
          Math.sign(x) * Math.min(1, Math.abs(x)) * (b.half - 0.012 + over * 0.03),
          h - over * 0.24 - end,
          z + Math.sin(u * 9) * 0.004,
        ];
      },
      (v, u) => ((Math.floor(v * 8) + Math.floor(u * 8)) % 3 ? c : tone(c, 0.09)),
      { back: (h) => tone(h, -0.3) },
    );
    s.surface(SURFACE.plain);
    for (const z of [b.z0 + 0.12, b.z0 + 0.34]) {
      const w = b.half + 0.012;
      rod(
        s,
        [
          [-w, b.y + 0.08, z],
          [-w * 0.92, top(z) - 0.03, z],
          [0, top(z) + 0.006, z],
          [w * 0.92, top(z) - 0.03, z],
          [w, b.y + 0.08, z],
        ],
        0.005,
        HEMP,
        { sides: 4 },
      );
    }
  };

/** Withy hampers strapped shut, for what bruises. */
const hampers =
  (fill: number): Loader =>
  (s, b, rnd) => {
    s.surface(SURFACE.thatch);
    for (const [x, z, k] of [
      [-0.11, -0.25, 1],
      [0.11, -0.24, 0.96],
      [-0.11, -0.03, 0.98],
      [0.11, -0.03, 1],
      [0, 0.16, 0.94],
    ] as const)
      basket(s, [x, b.y, z], 0.098 * k, 0.088 * k, 0.13, vary(0xc29a5e, rnd, 1.2), {
        handle: x === 0,
        flare: 0.16,
        fill,
        turn: rnd(),
      });
    s.surface(SURFACE.plain);
    for (const [x, z] of [
      [-0.11, -0.25],
      [0.11, -0.24],
      [-0.11, -0.03],
      [0.11, -0.03],
      [0, 0.16],
    ] as const)
      for (let i = 0; i < 6; i++) {
        const [a, r] = [i * 1.05 + rnd(), 0.018 + rnd() * 0.038];
        const c = vary(fill, rnd, 2);
        s.blob(
          x + Math.cos(a) * r,
          b.y + 0.124 + rnd() * 0.01,
          z + Math.sin(a) * r,
          0.03,
          0.021,
          0.026,
          c,
          0,
          rnd,
          0.1,
          tone(c, 0.3),
        );
      }
  };

const chairs: Loader = (s, b, rnd) => {
  s.surface(SURFACE.woodGrain);
  const wood = (): number => vary(0xb07c4c, rnd, 1.4);
  // A dresser on its back and two chairs roped on it, legs up.
  block(s, [0, b.y + 0.07, -0.14], [0.17, 0.07, 0.19], wood(), rnd, { soft: 0.01, wear: 0.3 });
  for (const x of [-0.08, 0.08])
    block(s, [x, b.y + 0.146, -0.2], [0.066, 0.006, 0.09], tone(0xb07c4c, 0.2), rnd, { soft: 0.004 });
  for (const [x, z] of [
    [-0.075, -0.16],
    [0.095, -0.05],
  ] as const) {
    const c = wood();
    bar(s, [x - 0.06, b.y + 0.165, z], [x + 0.06, b.y + 0.165, z], c, {
      w: 0.12,
      h: 0.014,
      edges: 'all',
      wear: 0.4,
    });
    for (const dx of [-0.05, 0.05])
      for (const dz of [-0.05, 0.05])
        rod(
          s,
          [
            [x + dx, b.y + 0.17, z + dz],
            [x + dx * 1.16, b.y + 0.285, z + dz * 1.16],
          ],
          0.0072,
          c,
          { sides: 5, caps: true },
        );
    rod(
      s,
      [
        [x - 0.054, b.y + 0.232, z - 0.054],
        [x + 0.054, b.y + 0.232, z - 0.054],
      ],
      0.005,
      c,
      { sides: 4 },
    );
  }
  s.surface(SURFACE.cloth);
  rod(
    s,
    [
      [-0.18, b.y + 0.05, 0.12],
      [0.18, b.y + 0.05, 0.12],
    ],
    0.05,
    0xb9604f,
    { sides: 8, caps: true },
  );
  lash(s, b, -0.02, b.y + 0.19, 0.9);
};

const booksAndToys: Loader = (s, b, rnd) => {
  crates('straw')(s, b, rnd);
  for (let i = 0; i < 3; i++)
    book(
      s,
      [0.0, b.y + 0.112 + i * 0.018, 0.12],
      0.08,
      0.06,
      0.017,
      0.3 + rnd() * 0.6,
      [0xb9604f, 0x476f99, 0xd9a83f][i]!,
    );
};

/** Who loads what. Goods with no line of their own travel in shut crates under a tilt. */
export const LOADS: Readonly<Record<string, Loader>> = {
  apples: crates('apples', 'pears'),
  bread: hampers(0xc98a45),
  brick: bricks,
  bricks,
  butter: hampers(0xf2dc92),
  cheese: hampers(0xf0c75a),
  cider: casks,
  clay: sacks(0xc99a78, 0xb5654b),
  cloth: bolts,
  coal: sacks(0x9a8f86, 0x3c3a40),
  coats: bolts,
  firewood: logs,
  fish: crates('straw'),
  flour: sacks(0xece4d2),
  fruit: crates('apples', 'pears'),
  furniture: chairs,
  glass: crates('straw'),
  grain: sacks(0xdcc79a, 0xe0bd5c),
  hay: hay(0xd8bd62),
  herbs: hampers(0x7f9f56),
  honey: crates('bottles'),
  logs,
  mead: casks,
  milk: churns,
  planks,
  stone,
  tea: tilted(0x8fa39a),
  timber: planks,
  toys: booksAndToys,
  vegetables: crates('cabbages'),
  wheat: hay(0xe0bd5c),
  wool: fleeces,
  yarn: fleeces,
};

/** Puts a load of `good` on a bed. */
export function loadOf(s: ShapeBuilder, good: string, bed: Bed, rnd: () => number): void {
  (LOADS[good] ?? tilted(0xd9ccb0))(s, bed, rnd);
  s.surface(SURFACE.plain);
}

/** A rope's end hung over a rail (a cart is never tidy). */
export function ropeEnd(s: ShapeBuilder, a: V3, b: V3): void {
  rod(s, hang(a, b, 0.05, 6), 0.005, HEMP, { sides: 4 });
}
