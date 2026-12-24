// What an oak is planted with (docs/spec/23-two-at-the-table.md, 8): the hole, the heap that came out of it, the
// sacking its roots are in, a peeled stake to see it straight against, the spade, and the chalk ring that says
// how wide it means to be. And after: a rail round it, and the plate. Kit-local, the hole at the origin; whoever
// fills it stands toward +z. The oak itself is the valley's own (kits/trees.ts).
import type { BufferGeometry } from 'three';
import { mixHex, seeded, ShapeBuilder, type V3, vary } from '../geometry';
import { palette } from '../palette';
import { ropeRun } from '../rope';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { blade, PLAQUE_FACES, plateBoard } from './duetPlates';
import type { Kit } from './types';

const EARTH = 0x7d5a3f;
const EARTH_DARK = 0x4a3427;
const EARTH_DEEP = 0x2f221b;
const SACKING = 0xc9ac79;
const PEELED = 0xe9d8ae;
const BARK = 0x7a5c42;
const CHALK = 0xf7f2e4;
const ROOT = 0xc7ab84;

/** How wide the hole is, and where the heap is: to the left of whoever fills, within a turn of the shoulders. */
export const OAK_HOLE = 0.165;
export const OAK_HEAP: V3 = [-0.52, 0, 0.12];

const mixed = (a: number, b: number, t: number): number => mixHex(a, b, Math.min(1, Math.max(0, t)));

/** How high loose earth lies, `k` of the way out from the middle of it: round on top, thin at the foot. */
const heaped = (k: number): number => Math.pow(1 - Math.pow(Math.min(1, k), 2.2), 1.15);

/**
 * Earth that was thrown there, `r` across and `h` high: round at the top, running out thin at its foot, with a
 * crumbled outline. It is lit as something round, in two browns that go into each other.
 */
function mound(s: ShapeBuilder, r: number, h: number, seed: number): void {
  const rnd = seeded(seed);
  const n = 32;
  const shares = [1.06, 0.95, 0.85, 0.73, 0.6, 0.46, 0.31, 0.16];
  const [p1, p2, p3] = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3];
  const at = shares.map((k, j) =>
    Array.from({ length: n }, (_, i): V3 => {
      const a = (i / n) * Math.PI * 2 + j * 0.11;
      // Lumps the size of a fist, and crumbs along the edge of it.
      const lumps = 0.075 * Math.sin(a * 3 + p1) + 0.05 * Math.sin(a * 7 + p2 + k * 5);
      const out = r * k * (1 + lumps + (rnd() - 0.5) * (j < 2 ? 0.15 : 0.06));
      const up = heaped(k);
      const y = j === 0 ? 0 : h * up * (1 + 0.1 * Math.sin(a * 5 + p3 + k * 9)) + h * (rnd() - 0.5) * 0.13;
      return [Math.cos(a) * out, y + (j === 1 ? h * 0.05 : 0), Math.sin(a) * out];
    }),
  );
  const crown: V3 = [0.01 * r, h * 0.99, 0];
  const point = (j: number, i: number): V3 => (j < at.length ? at[j]![(i + n) % n]! : crown);
  const way = (j: number, i: number): V3 => {
    if (j >= at.length) return [0, 1, 0];
    const [u, v] = [point(j, i - 1), point(j, i + 1)];
    const [o, c] = [point(Math.max(0, j - 1), i), point(j + 1, i)];
    const [ax, ay, az] = [v[0] - u[0], v[1] - u[1], v[2] - u[2]];
    const [bx, by, bz] = [c[0] - o[0], c[1] - o[1], c[2] - o[2]];
    const w: V3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    return w[1] < 0 ? [-w[0], -w[1], -w[2]] : w;
  };
  // Damp and dark low down and in patches, dry and pale where the sun has had it.
  const hue = at.map((ring, j) =>
    ring.map((p) =>
      vary(
        mixed(EARTH_DARK, EARTH, 0.24 + (p[1] / h) * 0.62 + (rnd() - 0.5) * 0.7 - (j === 0 ? 0.2 : 0)),
        rnd,
        0.5,
      ),
    ),
  );
  const paint = (j: number, i: number): number => (j < at.length ? hue[j]![(i + n) % n]! : EARTH);
  s.surface(SURFACE.dirt);
  const face = (
    a: readonly [number, number],
    b: readonly [number, number],
    c: readonly [number, number],
  ): void => {
    s.triNv(
      point(...a),
      point(...b),
      point(...c),
      way(...a),
      way(...b),
      way(...c),
      paint(...a),
      paint(...b),
      paint(...c),
    );
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < at.length; j++) {
      face([j, i], [j + 1, i], [j, i + 1]);
      if (j + 1 < at.length) face([j + 1, i], [j + 1, i + 1], [j, i + 1]);
    }
}

/** A clod: a lump of earth with corners to it, `k` tiles through, half sunk in what it lies on. */
function clod(s: ShapeBuilder, x: number, y: number, z: number, k: number, rnd: () => number): void {
  s.surface(SURFACE.dirt);
  const hex = vary(mixed(EARTH_DARK, EARTH, 0.2 + rnd() * 0.9), rnd, 0.8);
  s.blob(
    x,
    y,
    z,
    k * (0.9 + rnd() * 0.3),
    k * 0.74,
    k * (0.9 + rnd() * 0.3),
    hex,
    k > 0.013 ? 1 : 0,
    rnd,
    0.24,
    mixHex(hex, 0xb38a62, 0.35),
  );
}

/** A piece of the turf that was over it, thrown on any way up: its grass, its earth, and its roots hanging out. */
function sod(s: ShapeBuilder, at: V3, turn: number, tip: number, k: number, rnd: () => number): void {
  const [c, q] = [Math.cos(turn), Math.sin(turn)];
  const [d, e] = [Math.cos(tip), Math.sin(tip)];
  // Its own frame: u and v along it, w up out of the grass; tipped about v, then turned.
  const p = (u: number, w: number, v: number): V3 => {
    const [x, y] = [u * d - w * e, u * e + w * d];
    return [at[0] + x * c + v * q, at[1] + y, at[2] - x * q + v * c];
  };
  const n = 7;
  const rim = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = k * (0.82 + rnd() * 0.36);
    return [Math.cos(a) * r, Math.sin(a) * r * 0.74] as const;
  });
  const thick = k * 0.42;
  const up = p(0, 1, 0);
  const sky: V3 = [up[0] - at[0], up[1] - at[1], up[2] - at[2]];
  for (let i = 0; i < n; i++) {
    const [a, b] = [rim[i]!, rim[(i + 1) % n]!];
    s.surface(SURFACE.leaf);
    s.tri(p(a[0], 0, a[1]), p(b[0], 0, b[1]), p(0, k * 0.09, 0), vary(palette.leaf, rnd, 0.8), sky);
    s.surface(SURFACE.dirt);
    const mid = p((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
    const out: V3 = [mid[0] - at[0], mid[1] - at[1], mid[2] - at[2]];
    const [ua, ub] = [p(a[0] * 0.8, -thick, a[1] * 0.8), p(b[0] * 0.8, -thick, b[1] * 0.8)];
    const side = vary(i % 2 ? EARTH : EARTH_DARK, rnd, 0.9);
    s.quad(p(a[0], 0, a[1]), p(b[0], 0, b[1]), ub, ua, side, out);
    s.tri(ua, ub, p(0, -thick * 1.12, 0), vary(EARTH_DARK, rnd, 0.6), [-sky[0], -sky[1], -sky[2]]);
  }
  // Grass along the edge of it, and roots out of the side.
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    const r = k * (0.35 + rnd() * 0.6);
    const [u, v] = [Math.cos(a) * r, Math.sin(a) * r * 0.74];
    s.surface(SURFACE.leaf);
    blade(s, p(u, 0, v), p(u * 1.25, k * (0.5 + rnd() * 0.5), v * 1.25), vary(palette.leaf, rnd, 1.3));
    if (i % 3) continue;
    s.surface(SURFACE.plain);
    const [x, y, z] = p(u * 1.1, -thick * 0.7, v * 1.1);
    beam(
      s,
      [x, y, z],
      [x + (rnd() - 0.5) * k * 0.5, Math.max(0.002, y - k * 0.5), z + (rnd() - 0.5) * k * 0.5],
      0.0016,
      ROOT,
    );
  }
}

/** The hole, as deep as it looks: dark in the middle, a paler rim, and the turf that was cut off it in a roll. */
export function oakHole(): BufferGeometry {
  const rnd = seeded(41);
  const s = new ShapeBuilder();
  s.surface(SURFACE.plain);
  const n = 18;
  const edge = Array.from({ length: n }, () => 1 + (rnd() - 0.5) * 0.12);
  const p = (i: number, k: number, y: number): V3 => {
    const a = (i / n) * Math.PI * 2;
    return [Math.cos(a) * OAK_HOLE * k * edge[i % n]!, y, Math.sin(a) * OAK_HOLE * k * edge[i % n]!];
  };
  const bands: readonly (readonly [k: number, y: number, hex: number])[] = [
    [1.22, 0.003, EARTH],
    [1.02, 0.011, EARTH_DARK],
    [0.86, 0.007, EARTH_DEEP],
  ];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j + 1 < bands.length; j++) {
      const [a, ya, ha] = bands[j]!;
      const [b, yb, hb] = bands[j + 1]!;
      s.triC(p(i, a, ya), p(i, b, yb), p(i + 1, b, yb), ha, hb, hb, [0, 1, 0]);
      s.triC(p(i, a, ya), p(i + 1, b, yb), p(i + 1, a, ya), ha, hb, ha, [0, 1, 0]);
    }
    s.tri(p(i, 0.86, 0.007), [0, 0.007, 0], p(i + 1, 0.86, 0.007), EARTH_DEEP, [0, 1, 0]);
  }
  // Crumbs of it round the edge.
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2;
    const r = OAK_HOLE * (1.12 + rnd() * 0.5);
    const k = 0.007 + rnd() * 0.012;
    s.blob(Math.cos(a) * r, k * 0.6, Math.sin(a) * r, k, k * 0.8, k, vary(EARTH, rnd, 1), 0);
  }
  // The turf, rolled up grass inward behind it.
  s.surface(SURFACE.leaf);
  for (let i = 0; i < 3; i++) {
    const x = 0.2 + i * 0.012;
    const z = -0.36 - i * 0.085;
    const r = 0.036;
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const b = ((k + 1) / 9) * Math.PI * 2;
      const hex = k % 3 === 0 ? vary(palette.leaf, rnd, 0.8) : vary(EARTH, rnd, 0.8);
      const q = (t: number, side: number): V3 => [x + side * 0.085, r + Math.sin(t) * r, z + Math.cos(t) * r];
      s.quad(q(a, -1), q(a, 1), q(b, 1), q(b, -1), hex, [0, Math.sin(a), Math.cos(a)]);
    }
    for (const side of [-1, 1])
      s.blob(x + side * 0.083, r, z, 0.006, r * 0.86, r * 0.86, vary(EARTH_DARK, rnd, 0.6), 0);
  }
  return s.build(false);
}

/** What the hole fills up with: a low mound at its fullest, to be made as big as there is of it. */
export function oakFill(): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(43);
  mound(s, OAK_HOLE * 1.18, 0.05, 5);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + rnd();
    const r = OAK_HOLE * (0.5 + rnd() * 0.65);
    clod(s, Math.cos(a) * r, 0.05 * (1 - r / OAK_HOLE / 1.4), Math.sin(a) * r, 0.009 + rnd() * 0.01, rnd);
  }
  return s.build(false);
}

/**
 * The heap that came out of it, as it is before anybody has put any back: earth, the clods that rolled off it,
 * and two or three pieces of the turf.
 */
export function oakHeap(): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(47);
  const [r, h] = [0.25, 0.185];
  mound(s, r, h, 9);
  // On it, half sunk; then at the foot of it, where they rolled to.
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4 + rnd() * 0.9;
    const k = i < 12 ? 0.25 + rnd() * 0.55 : 0.92 + rnd() * 0.42;
    const big = (i % 5 === 0 ? 0.026 : 0.011) + rnd() * 0.009;
    const y = i < 12 ? h * heaped(k) + big * 0.1 : big * 0.5;
    clod(s, Math.cos(a) * r * k, y, Math.sin(a) * r * k, big, rnd);
  }
  sod(s, [0.13, 0.088, 0.13], 0.9, -0.75, 0.056, rnd);
  sod(s, [-0.17, 0.062, 0.12], 2.5, 0.62, 0.05, rnd);
  sod(s, [0.05, 0.02, -0.29], 4.4, 0.16, 0.052, rnd);
  return s.build(false);
}

/** A clod, in the air or on the grass. */
export function oakClod(seed: number): BufferGeometry {
  const s = new ShapeBuilder();
  clod(s, 0, 0, 0, 0.02, seeded(seed * 7 + 3));
  return s.build(false);
}

/** Its roots, in sacking and string: the top of the ball at the ground, and the neck of the sack round the stem. */
export function oakRoots(): BufferGeometry {
  const rnd = seeded(53);
  const s = new ShapeBuilder();
  s.surface(SURFACE.cloth);
  const rows: readonly (readonly [y: number, r: number])[] = [
    [-0.2, 0.05],
    [-0.17, 0.105],
    [-0.09, 0.135],
    [-0.01, 0.118],
    [0.035, 0.06],
    [0.05, 0.034],
    [0.085, 0.05],
  ];
  const n = 13;
  const p = (j: number, i: number): V3 => {
    const [y, r] = rows[j]!;
    const a = (i / n) * Math.PI * 2;
    const k = r * (1 + 0.05 * Math.sin(i * 2.4 + j));
    return [Math.cos(a) * k, y, Math.sin(a) * k];
  };
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i < n; i++) {
      const out: V3 = [
        Math.cos(((i + 0.5) / n) * Math.PI * 2),
        0.25,
        Math.sin(((i + 0.5) / n) * Math.PI * 2),
      ];
      s.quad(p(j, i), p(j, i + 1), p(j + 1, i + 1), p(j + 1, i), vary(SACKING, rnd, 0.6), out);
    }
  const loop = (y: number, r: number): V3[] =>
    Array.from({ length: 13 }, (_, i): V3 => {
      const a = (i / 12) * Math.PI * 2;
      return [Math.cos(a) * r, y + Math.sin(a * 2) * 0.004, Math.sin(a) * r];
    });
  ropeRun(s, loop(0.05, 0.04), 0.0065);
  ropeRun(s, loop(-0.085, 0.141), 0.0055);
  return s.build(false);
}

/** A hazel stake with the bark off, dead upright: what an oak is held true to. `h` tiles of it. */
export function oakStake(h = 0.86): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(59);
  s.surface(SURFACE.plain);
  const n = 6;
  for (let i = 0; i < n; i++)
    s.cylinder(
      0,
      0,
      0.0145 - i * 0.0006,
      0.0139 - i * 0.0006,
      (i / n) * h,
      ((i + 1) / n) * h,
      vary(PEELED, rnd, 0.35),
      7,
    );
  s.cylinder(0, 0, 0.0108, 0.004, h, h + 0.018, PEELED, 7);
  return s.build();
}

/**
 * The spade, along +y from the hand on the end of it: the T of the handle at the origin, the shaft down
 * from there, and the blade at the foot, its face to +z.
 */
export const SPADE_LONG = 0.4;
export function oakSpade(): BufferGeometry {
  const s = new ShapeBuilder();
  s.surface(SURFACE.woodGrain);
  const y = -SPADE_LONG;
  beam(s, [-0.034, 0, 0], [0.034, 0, 0], 0.0095, 0xa8794c);
  beam(s, [0, 0, 0], [0, y + 0.1, 0], 0.0085, 0xb58655);
  s.surface(SURFACE.wroughtIron);
  beam(s, [0, y + 0.13, 0], [0, y + 0.08, 0], 0.0115, 0x5b5f66);
  s.surface(SURFACE.plain);
  const w = 0.047;
  const face: V3[] = [
    [-w, y + 0.09, 0],
    [w, y + 0.09, 0],
    [w * 0.92, y + 0.02, 0.006],
    [0, y - 0.012, 0.009],
    [-w * 0.92, y + 0.02, 0.006],
  ];
  const back = face.map(([x, v, z]): V3 => [x, v, z - 0.007]);
  for (const [list, out, hex] of [
    [face, [0, 0, 1], 0x9aa1a8],
    [back, [0, 0, -1], 0x7d848c],
  ] as const) {
    s.tri(list[0]!, list[1]!, list[2]!, hex, out as unknown as V3);
    s.tri(list[0]!, list[2]!, list[4]!, hex, out as unknown as V3);
    s.tri(list[4]!, list[2]!, list[3]!, hex, out as unknown as V3);
  }
  for (let i = 0; i < 5; i++) {
    const k = (i + 1) % 5;
    const mid: V3 = [face[i]![0] + face[k]![0], face[i]![1] + face[k]![1] - 2 * (y + 0.045), 0];
    s.quad(face[i]!, face[k]!, back[k]!, back[i]!, 0xc3c9cd, mid);
  }
  return s.build(false);
}

/** What a spade has on it on the way over. */
export function oakSpadeful(): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(61);
  for (const [x, y, z, r] of [
    [0, 0, 0.018, 0.036],
    [-0.024, 0.022, 0.016, 0.025],
    [0.021, 0.028, 0.017, 0.023],
    [0.005, -0.03, 0.015, 0.023],
    [-0.012, 0.004, 0.037, 0.018],
  ] as const)
    clod(s, x, -SPADE_LONG + 0.045 + y, z, r, rnd);
  return s.build(false);
}

/** A ring of chalk on the grass, `r` tiles out, drawn by somebody walking backward. */
export function chalkRing(r: number): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(67);
  s.surface(SURFACE.plain);
  const n = 132;
  const line = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { a, r: r * (1 + 0.008 * Math.sin(a * 5) + (rnd() - 0.5) * 0.006), w: 0.017 + rnd() * 0.013 };
  });
  for (let i = 0; i < n; i++) {
    // Worn through in a place or two.
    if (rnd() < 0.09) continue;
    const [p, q] = [line[i]!, line[(i + 1) % n]!];
    const at = (e: typeof p, k: number): V3 => [
      Math.cos(e.a) * (e.r + k * e.w),
      0.012,
      Math.sin(e.a) * (e.r + k * e.w),
    ];
    s.quad(at(p, -1), at(p, 1), at(q, 1), at(q, -1), vary(CHALK, rnd, 0.25), [0, 1, 0]);
  }
  return s.build(false);
}

/** The rail round it after, low enough to sit on and high enough for a goat: eight posts, two rails. */
export function oakRail(r = 0.46): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(71);
  s.surface(SURFACE.woodGrain);
  const n = 8;
  const post = (i: number): [number, number] => {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  for (let i = 0; i < n; i++) {
    const [x, z] = post(i);
    const [u, v] = post(i + 1);
    const h = 0.232 + rnd() * 0.012;
    beam(s, [x, 0, z], [x, h, z], 0.0175, vary(palette.timber, rnd, 0.7));
    s.cylinder(x, z, 0.0165, 0, h, h + 0.016, vary(PEELED, rnd, 0.6), 4);
    for (const y of [0.105, 0.19])
      beam(
        s,
        [x, y + (rnd() - 0.5) * 0.008, z],
        [u, y + (rnd() - 0.5) * 0.008, v],
        0.0105,
        vary(palette.wood, rnd, 0.7),
      );
  }
  return s.build();
}

export const oakRailKit: Kit = { id: 'oak-rail', kind: 'decor', build: () => oakRail() };

/** A plank off an old oak, its bark still on it, let into a stump; and an acorn on the top of it. */
export const plaqueOak: Kit = {
  id: 'plaque-oak',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 89);
    const s = new ShapeBuilder();
    const face = PLAQUE_FACES['plaque-oak']!;
    // The stump, with a root or two to it.
    s.surface(SURFACE.plain);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      const foot = (k: number): number => 0.128 + 0.034 * Math.max(0, Math.cos(k * 5 + 0.6));
      const p = (t: number, r: number, y: number): V3 => [
        Math.cos(t) * r * 1.35,
        y,
        Math.sin(t) * r * 0.82 - 0.012,
      ];
      s.quad(p(a, foot(a), 0), p(b, foot(b), 0), p(b, 0.112, 0.075), p(a, 0.112, 0.075), vary(BARK, rnd, 1), [
        Math.cos(a),
        0.3,
        Math.sin(a),
      ]);
      s.tri(p(a, 0.112, 0.075), p(b, 0.112, 0.075), [0, 0.078, -0.012], vary(0xc99d68, rnd, 0.5), [0, 1, 0]);
    }
    plateBoard(s, face, {
      board: 0xb98b57,
      edge: 0xd3aa73,
      line: 0x6d4a2c,
      thick: 0.026,
      surface: SURFACE.woodGrain,
    });
    // Bark along its two long edges.
    const c = Math.cos(face.lean);
    const k = Math.sin(face.lean);
    const hw = face.w / 2 + 0.032;
    for (const v of [-(face.h / 2 + 0.034), face.h / 2 + 0.034])
      for (let i = 0; i < 9; i++) {
        const x = -hw + ((i + 0.5) / 9) * hw * 2;
        const o = -0.013;
        s.blob(
          x,
          face.at[1] + v * c + o * k,
          face.at[2] - v * k + o * c,
          hw / 7.6,
          0.0125 + rnd() * 0.004,
          0.018,
          vary(BARK, rnd, 1.1),
          0,
        );
      }
    // An acorn, carved out of what was left over.
    const top = face.at[1] + c * (face.h / 2 + 0.045);
    const z = face.at[2] - k * (face.h / 2 + 0.045) - 0.01;
    s.cylinder(0, z, 0.024, 0.026, top, top + 0.012, vary(0x8c6239, rnd, 0.4), 9);
    s.blob(0, top + 0.03, z, 0.0205, 0.026, 0.0205, 0xcf9f5c, 1);
    s.cylinder(0, z, 0.003, 0.001, top + 0.053, top + 0.063, 0x8c6239, 5);
    s.surface(SURFACE.leaf);
    for (let i = 0; i < 9; i++) {
      const x = (rnd() - 0.5) * 0.36;
      const f = 0.12 + rnd() * 0.05;
      blade(
        s,
        [x, 0, f],
        [x + (rnd() - 0.5) * 0.03, 0.03 + rnd() * 0.04, f + 0.01],
        vary(palette.leaf, rnd, 1.2),
      );
    }
    return s.build();
  },
};
