// What stands there from midwinter on, for good or till May: what the river, the wood and the hill leave where
// they have been (docs/spec/23-two-at-the-table.md, 7). Each is a decor kit like any other. (What they leave in
// autumn, to say where they mean to be, is in ./wildsSigns.ts.)
//
// Everything here is weathered, so nothing is a box: a stone is shaved along the planes it split on, a limb is
// round and tapers, and every corner carries its own light and its own tone (moss on a shoulder, damp at a foot).
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { SURFACE } from '../surface';
import type { Kit } from './types';
import { leaf } from './wildsSigns';

const TAU = Math.PI * 2;

/** The colors of the hill's own stone, and what grows on it. */
const HILL_STONE = 0xb0aba2;
const STONE_FOOT = 0x7f7a70;
const LICHEN = 0xd2cd97;
const MOSS = 0x7f9a4d;
const MOSS_LIT = 0xa6bb5e;
const OLD_BARK = 0x7f6751;
const SILVER = 0xb3aa9b;
const HEART = 0xd9bd93;
const EARTH = 0x7d5c43;
const FERN = 0x7fa94f;

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v: V3): V3 => {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

interface Rock {
  /** The middle of its foot, and how far it goes each way: half its width, its height, half its depth. */
  at: V3;
  r: V3;
  hex?: number;
  /** How much of it has greened over, on the side the weather comes from. */
  moss?: number;
  /** Pale rounds of lichen, high up. */
  lichen?: number;
  /** How straight it stands up: a boulder draws in from its waist, a standing stone only near its head. */
  upright?: number;
  /** Leans over by this much of its height, along x. */
  lean?: number;
  /** How hard it was split: 0 is a stone the river has had, 1 one that came down in the night. */
  split?: number;
}

/** One stone. */
function rock(s: ShapeBuilder, rnd: () => number, o: Rock): void {
  const up = o.upright ?? 0;
  const split = o.split ?? 0.35;
  const [rx, ry, rz] = o.r;
  // Big stones have more edges to them than small ones.
  const big = ry > 0.24;
  const sides = big ? 8 : 7;
  const rings: readonly (readonly [wide: number, high: number])[] = big
    ? [
        [1.05, 0],
        [0.98, 0.34],
        [0.8 + up * 0.13, 0.68],
        [0.46 + up * 0.26, 0.93],
      ]
    : [
        [1.05, 0],
        [0.94, 0.44],
        [0.52, 0.9],
      ];
  const turn = rnd() * TAU;
  // The planes it split along: each shaves off whatever stands past it.
  const planes: { n: V3; d: number }[] = [];
  for (let k = 0; k < 5; k++) {
    const a = turn + k * 1.7 + rnd() * 0.8;
    const steep = k === 0 ? 1.5 + rnd() : (0.1 + rnd() * 0.7) * (1 - up * 0.8);
    const d = (k === 0 ? 0.62 : 0.78 + rnd() * 0.16) - split * 0.2;
    planes.push({ n: unit([Math.cos(a), steep, Math.sin(a)]), d });
  }
  const weather = rnd() * TAU;
  const hex = vary(o.hex ?? HILL_STONE, rnd, 1.1);
  const grid = rings.map(([w, y]) =>
    Array.from({ length: sides }, (_, k): V3 => {
      const a = (k / sides) * TAU;
      const rough = 0.93 + 0.14 * rnd();
      const p: V3 = [Math.cos(a) * w * rough, y > 0 ? y + (rnd() - 0.5) * 0.06 : 0, Math.sin(a) * w * rough];
      for (const { n, d } of planes) {
        const over = p[0] * n[0] + (p[1] - 0.35) * n[1] + p[2] * n[2] - d;
        if (over > 0) for (let q = 0; q < 3; q++) p[q as 0 | 1 | 2] -= n[q as 0 | 1 | 2] * over * 0.9;
      }
      return p;
    }),
  );
  const head: V3 = [0.04, 1, -0.03];
  const put = (p: V3): V3 => [
    o.at[0] + p[0] * rx + (o.lean ?? 0) * p[1] * ry,
    Math.max(o.at[1], o.at[1] + p[1] * ry),
    o.at[2] + p[2] * rz,
  ];
  const tone = (p: V3): number => {
    const high = clamp01(p[1]);
    const base = mixHex(
      mixHex(STONE_FOOT, hex, clamp01(high * 2.6)),
      0xfff6e2,
      Math.max(0, high - 0.6) * 0.34,
    );
    const side = 0.5 + 0.5 * Math.cos(Math.atan2(p[2], p[0]) - weather);
    const green = (o.moss ?? 0.35) * side * (1.05 - high * 0.55);
    const pale = (o.lichen ?? 0) * (1 - side) * clamp01(high * 1.6 - 0.3);
    return mixHex(
      mixHex(base, LICHEN, Math.min(0.7, pale)),
      mixHex(MOSS, MOSS_LIT, high),
      Math.min(0.85, green),
    );
  };
  s.surface(SURFACE.stone);
  const face = (a: V3, b: V3, c: V3): void => {
    const [pa, pb, pc] = [put(a), put(b), put(c)];
    let n = cross(sub(pb, pa), sub(pc, pa));
    if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-14) return;
    n = unit(n);
    const mid: V3 = [a[0] + b[0] + c[0], a[1] + b[1] + c[1] - 0.9, a[2] + b[2] + c[2]];
    if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) n = [-n[0], -n[1], -n[2]];
    // Mostly the plane's own light, a little of the round stone's: an edge worn, not cut.
    const w = 0.46 - split * 0.34;
    const at = (p: V3): V3 => unit([n[0] + p[0] * w, n[1] + (p[1] - 0.2) * w, n[2] + p[2] * w]);
    s.triNv(pa, pb, pc, at(a), at(b), at(c), tone(a), tone(b), tone(c), n);
  };
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < sides; k++) {
      const [a, b] = [grid[i]![k]!, grid[i]![(k + 1) % sides]!];
      const [c, d] = [grid[i + 1]![(k + 1) % sides]!, grid[i + 1]![k]!];
      face(a, b, c);
      face(a, c, d);
    }
  const last = grid[rings.length - 1]!;
  for (let k = 0; k < sides; k++) face(last[k]!, last[(k + 1) % sides]!, head);
}

/** A low round heap, smooth to the eye: earth, gravel, one worn stone. Flat underneath. */
function mound(
  s: ShapeBuilder,
  rnd: () => number,
  [x, y, z]: V3,
  [rx, h, rz]: V3,
  hex: number,
  top = mixHex(hex, 0xfff6e2, 0.24),
  sides = 9,
): void {
  const turn = rnd() * TAU;
  const wob = Array.from({ length: sides }, () => 0.93 + rnd() * 0.14);
  const at = (k: number, q: number, up: number): V3 => {
    const a = turn + (k / sides) * TAU;
    const w = q * wob[k % sides]!;
    return [x + Math.cos(a) * rx * w, y + h * up, z + Math.sin(a) * rz * w];
  };
  const nor = (k: number, up: number): V3 => {
    const a = turn + (k / sides) * TAU;
    return unit([Math.cos(a) * (1 - up), 0.35 + up, Math.sin(a) * (1 - up)]);
  };
  const head: V3 = [x, y + h, z];
  const mid = mixHex(hex, top, 0.55);
  for (let k = 0; k < sides; k++) {
    const [a, b, c, d] = [at(k, 1, 0), at(k + 1, 1, 0), at(k + 1, 0.66, 0.72), at(k, 0.66, 0.72)];
    const [na, nb, nc, nd] = [nor(k, 0), nor(k + 1, 0), nor(k + 1, 0.7), nor(k, 0.7)];
    s.triNv(a, b, c, na, nb, nc, hex, hex, mid);
    s.triNv(a, c, d, na, nc, nd, hex, mid, mid);
    s.triNv(d, c, head, nd, nc, [0, 1, 0], mid, mid, top);
  }
}

/** A stone the river has had: a small mound with something of a color of its own. */
function pebble(
  s: ShapeBuilder,
  rnd: () => number,
  x: number,
  y: number,
  z: number,
  r: number,
  hex: number,
): void {
  const own = vary(hex, rnd, 1.2);
  mound(
    s,
    rnd,
    [x, y, z],
    [r * 1.12, r * 1.05, r * 0.88],
    mixHex(own, 0x4c4640, 0.18),
    mixHex(own, 0xffffff, 0.2),
    6,
  );
}

interface Limb {
  sides?: number;
  /** How green its upper side is. */
  moss?: number;
  /** The wood showing at its far end, and at its near one, where it was sawn or torn. */
  end?: number;
  start?: number;
}

/** A round of wood through some points, tapering, with the bark running along it. */
function limb(
  s: ShapeBuilder,
  pts: readonly V3[],
  radii: readonly number[],
  hex: number,
  o: Limb = {},
): void {
  const sides = o.sides ?? 7;
  const ring = pts.map((p, i) => {
    const dir = unit(sub(pts[Math.min(pts.length - 1, i + 1)]!, pts[Math.max(0, i - 1)]!));
    const u = unit(cross(dir, Math.abs(dir[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0]));
    const v = cross(u, dir);
    return Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * TAU;
      const n: V3 = [
        u[0] * Math.cos(a) + v[0] * Math.sin(a),
        u[1] * Math.cos(a) + v[1] * Math.sin(a),
        u[2] * Math.cos(a) + v[2] * Math.sin(a),
      ];
      // Never quite round: a trunk is a bundle of the roots it came from.
      return { n, p: add(p, n, radii[i]! * (1 + 0.06 * Math.sin(a * 3 + i * 0.7))) };
    });
  });
  const tone = (n: V3, k: number, i: number): number => {
    const bark = k % 2 ? hex : mixHex(hex, 0x2c2018, 0.3);
    // Moss in patches along the top, as if somebody had started and been called away.
    const patch = clamp01(0.55 + 0.75 * Math.sin(k * 2.3 + i * 1.9 + radii[0]! * 40));
    return mixHex(bark, n[1] > 0.7 ? MOSS_LIT : MOSS, (o.moss ?? 0) * patch * clamp01((n[1] - 0.1) * 1.6));
  };
  s.surface(SURFACE.timber);
  for (let i = 0; i + 1 < pts.length; i++)
    for (let k = 0; k < sides; k++) {
      const [a, b] = [ring[i]![k]!, ring[i]![(k + 1) % sides]!];
      const [c, d] = [ring[i + 1]![(k + 1) % sides]!, ring[i + 1]![k]!];
      const next = (k + 1) % sides;
      const [ta, tb, tc, td] = [
        tone(a.n, k, i),
        tone(b.n, next, i),
        tone(c.n, next, i + 1),
        tone(d.n, k, i + 1),
      ];
      s.triNv(a.p, b.p, c.p, a.n, b.n, c.n, ta, tb, tc);
      s.triNv(a.p, c.p, d.p, a.n, c.n, d.n, ta, tc, td);
    }
  for (const [i, wood] of [
    [0, o.start],
    [pts.length - 1, o.end],
  ] as const) {
    if (wood === undefined) continue;
    const mid = pts[i]!;
    const out = unit(sub(mid, pts[i === 0 ? 1 : i - 1]!));
    for (let k = 0; k < sides; k++) {
      const [a, b] = [ring[i]![k]!.p, ring[i]![(k + 1) % sides]!.p];
      const [c, d] = [add(mid, sub(a, mid), 0.52), add(mid, sub(b, mid), 0.52)];
      s.quad(a, b, d, c, mixHex(wood, OLD_BARK, 0.3), out);
      s.tri(add(mid, out, 0.006), c, d, k % 2 ? wood : mixHex(wood, 0xffffff, 0.14), out);
    }
  }
}

/** A tuft of fern: fronds out of one foot, each arching over. */
function fern(s: ShapeBuilder, rnd: () => number, x: number, z: number, long: number, y = 0): void {
  s.surface(SURFACE.leaf);
  const n = 5;
  const steps = 2;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + rnd() * 0.5;
    const l = long * (0.8 + rnd() * 0.4);
    const hex = vary(FERN, rnd, 1.2);
    const at = (t: number): V3 => [
      x + Math.cos(a) * l * t,
      y + l * (1.5 * t - 1.05 * t * t),
      z + Math.sin(a) * l * t,
    ];
    for (let i = 0; i < steps; i++) {
      const [p, q] = [at(i / steps), at((i + 1) / steps)];
      const w = l * 0.2 * (1 - i * 0.42);
      for (const side of [-1, 1])
        s.triC(
          p,
          q,
          [q[0] - Math.sin(a) * w * side, q[1] - 0.008, q[2] + Math.cos(a) * w * side],
          hex,
          hex,
          mixHex(hex, 0xf0f0a0, 0.25),
          [0, 1, 0],
        );
    }
  }
}

/** Grass come up round something's foot. */
function tuft(s: ShapeBuilder, rnd: () => number, x: number, z: number, tall: number): void {
  s.surface(SURFACE.grass);
  for (let k = 0; k < 5; k++) {
    const a = rnd() * TAU;
    const h = tall * (0.6 + rnd() * 0.6);
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const hex = vary(0x93ab58, rnd, 1.3);
    s.triC(
      [x - dz * 0.012, 0, z + dx * 0.012],
      [x + dz * 0.012, 0, z - dx * 0.012],
      [x + dx * h * 0.5, h, z + dz * h * 0.5],
      mixHex(hex, 0x3d5a2c, 0.3),
      hex,
      mixHex(hex, 0xf2eeb0, 0.4),
      [0, 1, 0],
    );
  }
}

// --- The wood's ------------------------------------------------------------------------------------

/** The giant's roots, torn out of the ground with the earth still in them, at its low end (-x). */
export const giantRoots: Kit = {
  id: 'giant-roots',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 71);
    const s = new ShapeBuilder(opts?.lod);
    limb(
      s,
      [
        [-0.2, 0.31, 0],
        [-0.02, 0.24, 0.01],
        [0.22, 0.205, 0],
        [0.5, 0.185, 0],
      ],
      [0.3, 0.235, 0.2, 0.19],
      OLD_BARK,
      { sides: 9, moss: 0.55, end: HEART },
    );
    // The hole it came out of, behind; and the plate of its roots on edge over it.
    s.surface(SURFACE.dirt);
    mound(
      s,
      rnd,
      [-0.42, 0, 0],
      [0.13, 0.016, 0.34],
      mixHex(EARTH, 0x1c130d, 0.55),
      mixHex(EARTH, 0x120c08, 0.75),
    );
    s.blob(
      -0.25,
      0.36,
      0,
      0.11,
      0.33,
      0.37,
      vary(EARTH, rnd, 0.5),
      1,
      rnd,
      0.1,
      mixHex(EARTH, 0xd9b48c, 0.22),
    );
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU + rnd() * 0.3;
      const out = 0.36 + rnd() * 0.22;
      const [y, z] = [0.32 + Math.cos(a) * out, Math.sin(a) * out];
      if (y < 0.02) continue;
      const back = -0.3 - rnd() * 0.08;
      limb(
        s,
        [
          [-0.2, 0.32 + Math.cos(a) * 0.14, Math.sin(a) * 0.14],
          [back, 0.32 + Math.cos(a) * out * 0.72, Math.sin(a) * out * 0.72],
          [back - 0.09 - rnd() * 0.07, y, z + (rnd() - 0.5) * 0.12],
        ],
        [0.05, 0.026, 0.005],
        mixHex(OLD_BARK, EARTH, 0.35),
        { sides: 4 },
      );
    }
    s.nearOnly(() => {
      fern(s, rnd, 0.05, 0.3, 0.14);
      for (let k = 0; k < 3; k++) tuft(s, rnd, 0.1 + k * 0.15, (k % 2 ? 1 : -1) * 0.26, 0.1);
    });
    return s.build();
  },
};

/** The giant's trunk: a tile of it, as high as a wall to sit on, moss along the top and a doorway for a beetle. */
export const giantTrunk: Kit = {
  id: 'giant-trunk',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 72);
    const s = new ShapeBuilder(opts?.lod);
    limb(
      s,
      [
        [-0.5, 0.185, 0],
        [-0.25, 0.178, 0.01],
        [0, 0.17, 0.004],
        [0.25, 0.163, -0.008],
        [0.5, 0.155, 0],
      ],
      [0.18, 0.176, 0.168, 0.16, 0.15],
      OLD_BARK,
      { sides: 10, moss: 0.75, start: HEART, end: HEART },
    );
    // Where a bough went, long ago, and one that did not.
    limb(
      s,
      [
        [0.24, 0.24, -0.07],
        [0.3, 0.38, -0.15],
        [0.36, 0.47, -0.2],
      ],
      [0.05, 0.038, 0.03],
      OLD_BARK,
      { sides: 5, moss: 0.3, end: HEART },
    );
    s.nearOnly(() => {
      s.surface(SURFACE.plain);
      s.blob(-0.14, 0.2, 0.17, 0.05, 0.042, 0.016, 0x33251d, 0, rnd, 0.05);
      // Brackets down one side, the way they come.
      for (let k = 0; k < 5; k++)
        s.blob(
          0.03 + k * 0.062 + rnd() * 0.02,
          0.1 + (k % 2) * 0.075 + rnd() * 0.02,
          0.16,
          0.046 + rnd() * 0.014,
          0.014,
          0.036,
          k % 2 ? 0xe9cd9a : 0xd9a566,
          0,
          rnd,
          0.04,
          0xf6e6c4,
        );
      fern(s, rnd, -0.36, 0.26, 0.13);
      for (let k = 0; k < 4; k++)
        tuft(s, rnd, -0.4 + k * 0.27, (k % 2 ? 1 : -1) * (0.21 + rnd() * 0.05), 0.09);
    });
    return s.build();
  },
};

/** The giant's crown, down on its elbows: a fork, and boughs broken off short, silver where the bark has gone. */
export const giantCrown: Kit = {
  id: 'giant-crown',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 73);
    const s = new ShapeBuilder(opts?.lod);
    const pale = mixHex(OLD_BARK, SILVER, 0.55);
    limb(
      s,
      [
        [-0.5, 0.155, 0],
        [-0.26, 0.152, 0],
        [-0.04, 0.17, 0],
      ],
      [0.15, 0.138, 0.112],
      OLD_BARK,
      { sides: 9, moss: 0.55, start: HEART },
    );
    const bough = (pts: readonly V3[], r: number): void =>
      limb(
        s,
        pts,
        pts.map((_, i) => r * (1 - (i / (pts.length - 1)) * 0.72)),
        pale,
        { sides: 5, moss: 0.2, end: HEART },
      );
    bough(
      [
        [-0.08, 0.17, 0.02],
        [0.12, 0.2, 0.17],
        [0.32, 0.12, 0.27],
        [0.5, 0.03, 0.33],
      ],
      0.075,
    );
    bough(
      [
        [-0.08, 0.17, -0.02],
        [0.14, 0.25, -0.12],
        [0.34, 0.24, -0.2],
        [0.54, 0.13, -0.24],
      ],
      0.08,
    );
    bough(
      [
        [-0.12, 0.22, 0],
        [0.0, 0.42, 0.05],
        [0.12, 0.6, 0.04],
        [0.2, 0.78, -0.03],
      ],
      0.062,
    );
    bough(
      [
        [-0.3, 0.2, -0.08],
        [-0.28, 0.32, -0.26],
        [-0.18, 0.42, -0.4],
      ],
      0.045,
    );
    bough(
      [
        [0.14, 0.25, -0.12],
        [0.2, 0.42, -0.1],
        [0.32, 0.54, -0.16],
      ],
      0.036,
    );
    s.nearOnly(() => {
      for (let k = 0; k < 7; k++) {
        const a = rnd() * TAU;
        const from: V3 = [0.14 + rnd() * 0.34, 0.1 + rnd() * 0.18, (rnd() - 0.5) * 0.46];
        const l = 0.15 + rnd() * 0.12;
        const to = add(from, [Math.cos(a) * l * 0.8, l * 0.7, Math.sin(a) * l * 0.8]);
        limb(s, [from, to], [0.011, 0.002], pale, { sides: 3 });
      }
      s.surface(SURFACE.leaf);
      // Last year's leaves, still about it.
      for (let k = 0; k < 13; k++)
        leaf(
          s,
          [-0.1 + rnd() * 0.62, 0.014 + rnd() * 0.02, (rnd() - 0.5) * 0.76],
          rnd() * TAU,
          0.075,
          0.024,
          0.1,
          vary(k % 3 ? 0xbd8b48 : 0xa9683a, rnd, 1.2),
        );
    });
    return s.build();
  },
};

/** Brambles over the place where a path was: arches of them, one through another, thick with fruit. */
export const brambleHeap: Kit = {
  id: 'bramble-heap',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 79);
    const s = new ShapeBuilder(opts?.lod);
    // The dark inside of it, that nothing bigger than a wren goes into.
    s.surface(SURFACE.leaf);
    mound(s, rnd, [0, 0, 0], [0.31, 0.2, 0.29], 0x2c472a, 0x42632f, 8);
    const trefoil = (p: V3, w: number, size: number, up: number, hex: number): void => {
      for (const turn of [-0.85, 0, 0.85]) leaf(s, p, w + turn, size, size * 0.44, up, hex);
    };
    // Leaves all over it, the way they lie: each a little over the one below.
    const coat = 26;
    for (let k = 0; k < coat; k++) {
      const q = Math.sqrt((k + 0.6) / coat);
      const a = k * 2.4 + rnd() * 0.5;
      const p: V3 = [Math.cos(a) * 0.33 * q, 0.03 + 0.2 * (1 - q ** 2.6), Math.sin(a) * 0.31 * q];
      const hex = vary(k % 9 === 4 ? 0xb8703c : k % 3 === 0 ? 0x86ad50 : 0x5b8a40, rnd, 1.3);
      trefoil(p, a + (rnd() - 0.5) * 1.2, 0.115 + rnd() * 0.04, 0.32 - q * 0.5, hex);
    }
    const runs = 7;
    for (let k = 0; k < runs; k++) {
      const a = (k / runs) * TAU + rnd() * 0.4;
      const b = a + 1.2 + rnd() * 1.5;
      const far = 0.4 + rnd() * 0.09;
      const from: V3 = [Math.cos(a) * 0.16, 0.1, Math.sin(a) * 0.16];
      const to: V3 = [Math.cos(b) * far, 0.012, Math.sin(b) * far];
      const high = 0.2 + rnd() * 0.2;
      const at = (t: number): V3 => [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t + high * 3.6 * t * (1 - t),
        from[2] + (to[2] - from[2]) * t,
      ];
      // A cane is a ribbon: nobody sees its underside and goes home without a scratch.
      s.surface(SURFACE.timber);
      const way = unit(sub(to, from));
      const side: V3 = [-way[2], 0, way[0]];
      for (let i = 0; i < 3; i++) {
        const [p, q] = [at(i / 3), at((i + 1) / 3)];
        const [w0, w1] = [0.013 - i * 0.003, 0.01 - i * 0.003];
        s.quad(add(p, side, -w0), add(p, side, w0), add(q, side, w1), add(q, side, -w1), 0x8f5148, [0, 1, 0]);
      }
      s.surface(SURFACE.leaf);
      trefoil(at(0.62), b + 0.7, 0.1 + rnd() * 0.03, 0.2, vary(k % 3 ? 0x7da64c : 0xb8703c, rnd, 1.2));
      s.nearOnly(() => {
        s.surface(SURFACE.plain);
        // Fruit: black, and one in three that is not ready.
        const p = at(0.4);
        berry(s, [p[0], p[1] - 0.02, p[2]], 0.026, k % 3 === 0 ? 0xc24a55 : 0x3f2a4f);
      });
    }
    return s.build();
  },
};

/** A berry, as small as eight faces go. */
function berry(s: ShapeBuilder, [x, y, z]: V3, r: number, hex: number): void {
  const lit = mixHex(hex, 0xffffff, 0.3);
  for (let k = 0; k < 4; k++) {
    const [a0, a1] = [(k / 4) * TAU, ((k + 1) / 4) * TAU];
    const p: V3 = [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r];
    const q: V3 = [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r];
    const [np, nq]: [V3, V3] = [
      [Math.cos(a0), 0.2, Math.sin(a0)],
      [Math.cos(a1), 0.2, Math.sin(a1)],
    ];
    s.triNv(p, q, [x, y + r, z], np, nq, [0, 1, 0], hex, hex, lit);
    s.triNv(p, q, [x, y - r, z], np, nq, [0, -1, 0], hex, hex, hex);
  }
}

// --- The river's and the hill's --------------------------------------------------------------------

/** A heap of river gravel: round stones of every size, and a stranded branch across the top. */
export const gravelHeap: Kit = {
  id: 'gravel-heap',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 74);
    const s = new ShapeBuilder(opts?.lod);
    s.surface(SURFACE.stone);
    mound(s, rnd, [0, 0, 0], [0.43, 0.13, 0.37], 0xbcb09a, 0xe0d5bd, 11);
    for (let k = 0; k < 15; k++) {
      const a = k * 2.4 + rnd() * 0.5;
      const d = 0.4 * Math.sqrt((k + 0.4) / 15);
      const r = (k < 5 ? 0.075 : 0.05) + rnd() * 0.03;
      const y = Math.max(0, 0.125 * (1 - (d / 0.44) ** 2) - r * 0.3);
      const hex = k % 4 === 0 ? 0x9d938b : k % 3 === 0 ? 0xdccfb0 : k % 7 === 0 ? 0xb98f78 : 0xbdb2a1;
      pebble(s, rnd, Math.cos(a) * d, y, Math.sin(a) * d * 0.88, r, hex);
    }
    limb(
      s,
      [
        [-0.42, 0.07, 0.2],
        [-0.16, 0.17, 0.08],
        [0.12, 0.2, -0.06],
        [0.4, 0.13, -0.2],
      ],
      [0.03, 0.028, 0.022, 0.012],
      SILVER,
      { sides: 5, end: HEART, start: HEART },
    );
    s.nearOnly(() =>
      limb(
        s,
        [
          [0.06, 0.19, -0.03],
          [0.14, 0.29, 0.04],
          [0.26, 0.36, 0.06],
        ],
        [0.016, 0.011, 0.004],
        SILVER,
        { sides: 4 },
      ),
    );
    return s.build();
  },
};

/** Stone the hill let go of: blocks with an edge on them, tumbled, and the earth they brought along. */
export const looseStone: Kit = {
  id: 'loose-stone',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 75);
    const s = new ShapeBuilder(opts?.lod);
    s.surface(SURFACE.dirt);
    mound(s, rnd, [0, 0, 0], [0.48, 0.05, 0.43], 0x8f7055, 0xb1926f, 11);
    for (const [x, z, r, h] of [
      [-0.13, -0.08, 0.21, 0.31],
      [0.17, 0.05, 0.18, 0.25],
      [-0.02, 0.21, 0.13, 0.17],
      [0.31, -0.18, 0.1, 0.14],
      [0.05, -0.28, 0.12, 0.18],
      [-0.33, 0.12, 0.1, 0.13],
    ] as const)
      rock(s, rnd, {
        at: [x, 0.012, z],
        r: [r, h, r * (0.74 + rnd() * 0.3)],
        moss: 0.12,
        lichen: 0.35,
        split: 1,
      });
    s.surface(SURFACE.stone);
    for (const [x, z, r] of [
      [0.3, 0.26, 0.055],
      [-0.31, -0.25, 0.06],
      [-0.18, 0.33, 0.042],
      [0.42, 0.03, 0.045],
    ] as const)
      pebble(s, rnd, x, 0.008, z, r, HILL_STONE);
    s.nearOnly(() => {
      for (let k = 0; k < 3; k++) tuft(s, rnd, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7, 0.09);
    });
    return s.build();
  },
};

/** The stone nobody remembers putting there. Three cups are cut in it, which nobody remembers either. */
export const cuppedStone: Kit = {
  id: 'cupped-stone',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 76);
    const s = new ShapeBuilder(opts?.lod);
    rock(s, rnd, {
      at: [0, 0, 0],
      r: [0.23, 1.08, 0.135],
      upright: 1,
      lean: 0.06,
      moss: 0.5,
      lichen: 0.75,
    });
    s.nearOnly(() => {
      s.surface(SURFACE.plain);
      for (const [x, y] of [
        [-0.02, 0.5],
        [0.06, 0.64],
        [-0.01, 0.76],
      ] as const)
        s.blob(x, y, 0.118, 0.027, 0.027, 0.012, 0x6f6a62, 1, rnd, 0.02);
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * TAU + rnd() * 0.4;
        tuft(s, rnd, Math.cos(a) * 0.26, Math.sin(a) * 0.18, 0.13);
      }
    });
    s.surface(SURFACE.stone);
    pebble(s, rnd, 0.24, 0, 0.12, 0.065, HILL_STONE);
    pebble(s, rnd, -0.23, 0, 0.1, 0.05, HILL_STONE);
    return s.build();
  },
};

/** The smaller one that came to keep it company, a good deal further over. */
export const leaningStone: Kit = {
  id: 'leaning-stone',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 77);
    const s = new ShapeBuilder(opts?.lod);
    rock(s, rnd, {
      at: [-0.07, 0, 0],
      r: [0.17, 0.56, 0.115],
      upright: 0.85,
      lean: 0.34,
      moss: 0.55,
      lichen: 0.6,
    });
    s.nearOnly(() => {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * TAU + rnd() * 0.5;
        tuft(s, rnd, -0.05 + Math.cos(a) * 0.2, Math.sin(a) * 0.15, 0.11);
      }
    });
    return s.build();
  },
};

/** The spring: a bowl in the rock with the water standing over its lip, ferns behind it and cress below. */
export const valleySpring: Kit = {
  id: 'valley-spring',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 78);
    const s = new ShapeBuilder(opts?.lod);
    // A back of rock, and a ring of it low enough at the front for the water to come over.
    rock(s, rnd, { at: [-0.23, 0, -0.2], r: [0.2, 0.36, 0.17], moss: 0.75 });
    rock(s, rnd, { at: [0.08, 0, -0.27], r: [0.23, 0.28, 0.16], moss: 0.6 });
    rock(s, rnd, { at: [0.31, 0, -0.1], r: [0.14, 0.2, 0.13], moss: 0.5 });
    s.surface(SURFACE.stone);
    for (let k = 0; k < 8; k++) {
      const a = Math.PI * (-0.04 + (k / 7) * 1.08);
      if (Math.abs(a - Math.PI / 2) < 0.3) continue;
      pebble(
        s,
        rnd,
        Math.cos(a) * 0.31,
        0,
        Math.sin(a) * 0.26 - 0.03,
        0.085 + rnd() * 0.03,
        k % 2 ? 0xbdb7aa : 0xa3a77e,
      );
    }
    // The water: dark where it comes up, light at its rim, and one ring going out over it.
    s.surface(SURFACE.water);
    const rim = 10;
    const at = (a: number, q: number): V3 => [Math.cos(a) * 0.28 * q, 0.082, Math.sin(a) * 0.22 * q - 0.03];
    for (let k = 0; k < rim; k++) {
      const [a0, a1] = [(k / rim) * TAU, ((k + 1) / rim) * TAU];
      s.triC(at(0, 0), at(a0, 0.45), at(a1, 0.45), 0x3f8fa3, 0x5ba9b6, 0x5ba9b6, [0, 1, 0]);
      for (const [q0, q1, h0, h1] of [
        [0.45, 0.53, 0xd8f3f0, 0xd8f3f0],
        [0.53, 1, 0x6fb9c2, 0xa9dbdd],
      ] as const) {
        s.triC(at(a0, q0), at(a0, q1), at(a1, q1), h0, h1, h1, [0, 1, 0]);
        s.triC(at(a0, q0), at(a1, q1), at(a1, q0), h0, h1, h0, [0, 1, 0]);
      }
    }
    // Over the lip and away down the hill, a thread of it, bright where it falls.
    const run: readonly V3[] = [
      [0, 0.083, 0.15],
      [0.01, 0.07, 0.24],
      [-0.01, 0.014, 0.32],
      [0.03, 0.012, 0.42],
      [-0.02, 0.011, 0.52],
    ];
    for (let k = 0; k + 1 < run.length; k++) {
      const [p, q] = [run[k]!, run[k + 1]!];
      const [w0, w1] = [0.055 - k * 0.006, 0.05 - k * 0.006];
      s.quad(
        [p[0] - w0, p[1], p[2]],
        [p[0] + w0, p[1], p[2]],
        [q[0] + w1, q[1], q[2]],
        [q[0] - w1, q[1], q[2]],
        k === 1 ? 0xe9fbf8 : 0x9bd3d8,
        [0, 0.8, 0.5],
      );
    }
    s.nearOnly(() => {
      fern(s, rnd, -0.4, 0.0, 0.16);
      fern(s, rnd, 0.42, 0.06, 0.14);
      s.surface(SURFACE.leaf);
      // Cress, wherever its feet are wet.
      for (let k = 0; k < 14; k++) {
        const z = 0.3 + rnd() * 0.24;
        leaf(
          s,
          [(rnd() < 0.5 ? -1 : 1) * (0.05 + rnd() * 0.07), 0.02 + rnd() * 0.025, z],
          rnd() * TAU,
          0.04,
          0.02,
          0.3,
          vary(0x79b052, rnd, 1.4),
        );
      }
    });
    return s.build();
  },
};

/** A drift's reach along its crest, up to it from the windward side, and down from it on the lee (tiles). */
const DRIFT = { along: 1.3, windward: 0.98, lee: 0.56 } as const;

/**
 * Snow the wind has put in one place. It lies along x and reaches well into the tiles beside it, giving out to a
 * ragged nothing, so that nine of them, all lying the way the wind went, are one long bank; its crest leans over
 * the lee side, as a wave does.
 */
function snowBank(s: ShapeBuilder, rnd: () => number, high: number): void {
  const lump = rnd() * 6;
  /** How far out the edge is, by the way one looks at it: never the same twice, and never a circle. */
  const edge = (a: number): number =>
    0.9 + 0.09 * Math.sin(a * 3 + lump) + 0.055 * Math.sin(a * 7 + lump * 2);
  const top = (x: number, z: number): number => {
    const v = z - 0.12;
    const [p, q] = [x / DRIFT.along, v / (v > 0 ? DRIFT.lee : DRIFT.windward)];
    const d = Math.sqrt(p * p + q * q) / edge(Math.atan2(q, p));
    if (d >= 1) return 0;
    // Old snow: a broad back, scooped here and there, and gone thin long before it is gone.
    const scoop = 0.9 + 0.1 * Math.sin(x * 5.2 + z * 3.4 + lump) + 0.05 * Math.sin(x * 11 - z * 6);
    return high * (1 - d * d) ** 1.5 * scoop;
  };
  const normal = (x: number, z: number): V3 => {
    const e = 0.04;
    return unit([(top(x - e, z) - top(x + e, z)) / (2 * e), 1, (top(x, z - e) - top(x, z + e)) / (2 * e)]);
  };
  const tone = (n: V3, y: number): number => {
    // Blue in its own shadow, a breath of gold where the light comes over the crest, gray where it has been lying.
    const lee = clamp01(n[2] * 1.7);
    const lit = mixHex(mixHex(0xfbfbf8, 0xfff3dd, clamp01(-n[2])), 0xbfd2ec, lee * 0.85);
    return mixHex(0xd9dfe0, lit, clamp01(y / (high * 0.22)));
  };
  s.surface(SURFACE.plain);
  const rings = [0, 0.24, 0.46, 0.66, 0.84, 1];
  const sides = 20;
  const at = (i: number, k: number): V3 => {
    const a = (k / sides) * TAU;
    const q = Math.sin(a);
    const r = rings[i]! * edge(a);
    const [x, z] = [Math.cos(a) * r * DRIFT.along, q * r * (q > 0 ? DRIFT.lee : DRIFT.windward) + 0.12];
    return [x, top(x, z), z];
  };
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < sides; k++) {
      const [a, b, c, d] = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
      const [na, nb, nc, nd] = [a, b, c, d].map((p) => normal(p[0], p[2])) as [V3, V3, V3, V3];
      const [ta, tb, tc, td] = [tone(na, a[1]), tone(nb, b[1]), tone(nc, c[1]), tone(nd, d[1])];
      if (i > 0) s.triNv(a, b, c, na, nb, nc, ta, tb, tc, [0, 1, 0]);
      s.triNv(a, c, d, na, nc, nd, ta, tc, td, [0, 1, 0]);
    }
}

export const snowdrift: Kit = {
  id: 'snowdrift',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod);
    snowBank(s, seeded(opts?.seed ?? 80), 0.4);
    return s.build();
  },
};

export const lowSnowdrift: Kit = {
  id: 'low-snowdrift',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod);
    snowBank(s, seeded(opts?.seed ?? 81), 0.2);
    return s.build();
  },
};
