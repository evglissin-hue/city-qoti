// What an oak is planted with (docs/spec/23-two-at-the-table.md, 8): the hole, the heap that came out of it, the
// sacking its roots are in, a peeled stake to see it straight against, the spade, and the chalk ring that says
// how wide it means to be. And after: a rail round it, and the plate. Kit-local, the hole at the origin; whoever
// fills it stands toward +z. The oak itself is the valley's own (kits/trees.ts).
import type { BufferGeometry } from 'three';
import { seeded, ShapeBuilder, type V3, vary } from '../geometry';
import { palette } from '../palette';
import { ropeRun } from '../rope';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { PLAQUE_FACES, plateBoard } from './duetPlates';
import type { Kit } from './types';

const EARTH = 0x7d5a3f;
const EARTH_DARK = 0x4a3427;
const EARTH_DEEP = 0x2f221b;
const SACKING = 0xc9ac79;
const PEELED = 0xe9d8ae;
const BARK = 0x7a5c42;
const CHALK = 0xf7f2e4;

/** How wide the hole is, and where the heap is: to the left of whoever fills, within a turn of the shoulders. */
export const OAK_HOLE = 0.165;
export const OAK_HEAP: V3 = [-0.52, 0, 0.12];

/** Something lumpy and low: a ring of lumps round a middle, `h` high at the crown of it. */
function mound(
  s: ShapeBuilder,
  r: number,
  h: number,
  n: number,
  seed: number,
  hex: (k: number) => number,
): void {
  const rnd = seeded(seed);
  const rings: readonly (readonly [r: number, y: number])[] = [
    [1, 0],
    [0.82, 0.34],
    [0.52, 0.78],
    [0.2, 0.98],
  ];
  const at = rings.map(([k, y]) =>
    Array.from({ length: n }, (_, i): V3 => {
      const a = (i / n) * Math.PI * 2 + k * 0.6;
      const j = 1 + (rnd() - 0.5) * 0.2;
      return [Math.cos(a) * r * k * j, y === 0 ? 0 : h * y * (0.88 + rnd() * 0.24), Math.sin(a) * r * k * j];
    }),
  );
  const crown: V3 = [0, h, 0];
  s.surface(SURFACE.plain);
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    for (let j = 0; j + 1 < at.length; j++) {
      s.tri(at[j]![i]!, at[j + 1]![i]!, at[j + 1]![k]!, hex(j), [0, 1, 0]);
      s.tri(at[j]![i]!, at[j + 1]![k]!, at[j]![k]!, hex(j), [0, 1, 0]);
    }
    s.tri(at[at.length - 1]![i]!, crown, at[at.length - 1]![k]!, hex(3), [0, 1, 0]);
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
  mound(s, OAK_HOLE * 1.18, 0.05, 15, 5, () => vary(EARTH, rnd, 0.9));
  return s.build(false);
}

/** The heap that came out of it, as it is before anybody has put any back. */
export function oakHeap(): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(47);
  mound(s, 0.24, 0.19, 13, 9, (k) => vary(k === 0 ? EARTH_DARK : EARTH, rnd, 1));
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.2 + rnd() * 0.12;
    const k = 0.01 + rnd() * 0.016;
    s.blob(Math.cos(a) * r, k * 0.6, Math.sin(a) * r, k, k * 0.8, k, vary(EARTH, rnd, 1), 0);
  }
  return s.build(false);
}

/** A clod, in the air or on the grass. */
export function oakClod(seed: number): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(seed * 7 + 3);
  s.surface(SURFACE.plain);
  s.blob(0, 0, 0, 0.021, 0.016, 0.019, vary(EARTH, rnd, 0.8), 0);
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
  s.surface(SURFACE.plain);
  for (const [x, y, z, r] of [
    [0, 0, 0.02, 0.034],
    [-0.022, 0.02, 0.016, 0.024],
    [0.02, 0.026, 0.017, 0.022],
    [0.004, -0.028, 0.015, 0.022],
  ] as const)
    s.blob(x, -SPADE_LONG + 0.045 + y, z, r, r, r * 0.8, vary(EARTH, rnd, 1), 0);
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
    s.cylinder(x, z, 0.0185, 0.0165, 0, h, vary(palette.timber, rnd, 0.7), 7);
    s.cylinder(x, z, 0.0165, 0.006, h, h + 0.014, vary(PEELED, rnd, 0.6), 7);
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
      beam(
        s,
        [x, 0, f],
        [x + (rnd() - 0.5) * 0.03, 0.03 + rnd() * 0.04, f + 0.01],
        0.004,
        vary(palette.leaf, rnd, 1.2),
      );
    }
    return s.build();
  },
};
