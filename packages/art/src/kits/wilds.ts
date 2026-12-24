// What the river, the wood and the hill put on the ground: the marks each leaves in autumn where it means to
// do something at midwinter, and what stands there afterward for good. The marks are light, tracks and torn
// turf; they are laid by the client's own layer (render/layers/wilds.ts), each a small geometry about the
// origin. What stands is a decor kit like any other.
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { beam, cylX } from '../shapes';
import { SURFACE } from '../surface';
import type { Kit } from './types';

/** Light, as the river keeps it: nearly white at the heart, the blue of thin ice at the rim. */
const ICE_CORE = [0.93, 0.99, 1] as const;
const ICE_RIM = [0.56, 0.84, 0.97] as const;

/**
 * A stake of ice-pale light standing in the ground: a thin spindle of it, bright at the heart and gone at the
 * tip, in a sheath of its own glow. About `tall` high, its foot at the origin. Colors carry their own alpha
 * (four to a vertex); it is drawn unlit.
 */
export function lightStake(seed: number, tall = 0.6): BufferGeometry {
  const rnd = seeded(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const lean = (rnd() - 0.5) * 0.14;
  const leanZ = (rnd() - 0.5) * 0.14;
  /** Rings of the spindle: height, half width, and how solid the light is there. */
  const shell = (
    rings: readonly (readonly [h: number, r: number, a: number])[],
    rgb: readonly [number, number, number],
    sides: number,
  ): void => {
    const at = (ring: number, k: number): [number, number, number] => {
      const [h, r] = rings[ring]!;
      const t = (k / sides) * Math.PI * 2;
      return [Math.cos(t) * r + lean * h, h * tall, Math.sin(t) * r + leanZ * h];
    };
    const put = (ring: number, k: number): void => {
      pos.push(...at(ring, k));
      col.push(...rgb, rings[ring]![2]);
    };
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        put(i, k);
        put(i + 1, k);
        put(i + 1, k + 1);
        put(i, k);
        put(i + 1, k + 1);
        put(i, k + 1);
      }
  };
  shell(
    [
      [0, 0.05, 0],
      [0.08, 0.062, 0.34],
      [0.5, 0.045, 0.2],
      [1.05, 0.012, 0],
    ],
    ICE_RIM,
    6,
  );
  shell(
    [
      [0, 0.012, 0.5],
      [0.1, 0.021, 0.98],
      [0.55, 0.014, 0.86],
      [1, 0.002, 0.1],
    ],
    ICE_CORE,
    4,
  );
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  g.computeBoundingSphere();
  return g;
}

// --- What stands there afterward -------------------------------------------------------------------

/** The colors of the hill's own stone, and what grows on it. */
const HILL_STONE = 0xa9a59f;
const LICHEN = 0xc9c79a;
const MOSS = 0x7f9a4d;
const OLD_BARK = 0x7d6550;
const EARTH = 0x7a5a42;

/** A stone with corners knocked off: a blob squared up a little, lying as stones lie. */
function boulder(
  s: ShapeBuilder,
  rnd: () => number,
  x: number,
  z: number,
  r: number,
  hex: number,
  high = 0.7,
): void {
  s.blob(
    x,
    r * high * 0.62,
    z,
    r,
    r * high,
    r * (0.72 + rnd() * 0.3),
    vary(hex, rnd, 0.8),
    1,
    rnd,
    0.24,
    mixHex(hex, 0xffffff, 0.16),
  );
}

/**
 * A tapering round of wood along x, in rings: each [x, y, z, radius]. Bark runs along it; `moss` greens the top.
 */
function bole(
  s: ShapeBuilder,
  rings: readonly (readonly [x: number, y: number, z: number, r: number])[],
  hex: number,
  sides: number,
  moss = 0,
): void {
  const at = (ring: number, k: number): V3 => {
    const [x, y, z, r] = rings[ring]!;
    const a = (k / sides) * Math.PI * 2;
    // Never quite round: a trunk is a bundle of the roots it came from.
    const w = 1 + 0.07 * Math.sin(a * 3 + ring);
    return [x, y + Math.cos(a) * r * w, z + Math.sin(a) * r * w];
  };
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < sides; k++) {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      const up = Math.cos(a);
      const tone = up > 0.62 && moss > 0 ? mixHex(hex, MOSS, moss) : k % 2 ? hex : mixHex(hex, 0x000000, 0.1);
      s.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), tone, [0, up, Math.sin(a)]);
    }
}

/** An end of it, sawn or torn: pale wood in rings. */
function endOf(s: ShapeBuilder, x: number, y: number, z: number, r: number, way: 1 | -1, sides = 9): void {
  for (let k = 0; k < sides; k++) {
    const p = (a: number, q: number): V3 => [
      x + way * 0.004,
      y + Math.cos(a) * r * q,
      z + Math.sin(a) * r * q,
    ];
    const a0 = (k / sides) * Math.PI * 2;
    const a1 = ((k + 1) / sides) * Math.PI * 2;
    s.quad(p(a0, 0.55), p(a1, 0.55), p(a1, 1), p(a0, 1), 0xc9a77c, [way, 0, 0]);
    s.tri([x + way * 0.004, y, z], p(a0, 0.55), p(a1, 0.55), 0xdcbf95, [way, 0, 0]);
  }
}

/** The giant's roots, torn out of the ground with the earth still in them, at its low end (-x). */
export const giantRoots: Kit = {
  id: 'giant-roots',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 71);
    const s = new ShapeBuilder(opts?.lod);
    s.surface(SURFACE.timber);
    bole(
      s,
      [
        [-0.16, 0.3, 0, 0.27],
        [0.06, 0.27, 0.01, 0.215],
        [0.3, 0.235, 0, 0.19],
        [0.5, 0.215, 0, 0.18],
      ],
      OLD_BARK,
      10,
      0.3,
    );
    endOf(s, 0.5, 0.215, 0, 0.18, 1);
    // The plate of roots stands on edge, and the hole it came out of is behind it.
    s.surface(SURFACE.dirt);
    s.blob(
      -0.24,
      0.34,
      0,
      0.15,
      0.4,
      0.42,
      vary(EARTH, rnd, 0.6),
      1,
      rnd,
      0.3,
      mixHex(EARTH, 0xffffff, 0.12),
    );
    s.blob(-0.42, 0.0, 0, 0.1, 0.035, 0.3, mixHex(EARTH, 0x000000, 0.35), 1, rnd, 0.2);
    s.surface(SURFACE.timber);
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + rnd() * 0.4;
      const out = 0.36 + rnd() * 0.2;
      const y = 0.34 + Math.cos(a) * out;
      if (y < 0.02) continue;
      const root: V3 = [-0.2 - rnd() * 0.1, 0.34 + Math.cos(a) * 0.16, Math.sin(a) * 0.16];
      const tip: V3 = [-0.36 - rnd() * 0.12, y, Math.sin(a) * out];
      beam(s, root, tip, 0.026 - rnd() * 0.01, mixHex(OLD_BARK, 0x000000, 0.12));
    }
    s.surface(SURFACE.grass);
    for (let k = 0; k < 4; k++)
      s.blob(
        -0.1 + rnd() * 0.5,
        0.03,
        (rnd() < 0.5 ? -1 : 1) * (0.24 + rnd() * 0.1),
        0.07,
        0.05,
        0.06,
        vary(MOSS, rnd, 1),
        0,
        rnd,
      );
    return s.build();
  },
};

/** The giant's trunk: a tile of it, as high as a bench, moss along the top and a doorway for a beetle. */
export const giantTrunk: Kit = {
  id: 'giant-trunk',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 72);
    const s = new ShapeBuilder(opts?.lod);
    s.surface(SURFACE.timber);
    bole(
      s,
      [
        [-0.5, 0.215, 0, 0.18],
        [-0.2, 0.2, 0.012, 0.172],
        [0.14, 0.19, -0.008, 0.16],
        [0.5, 0.175, 0, 0.145],
      ],
      OLD_BARK,
      10,
      0.42,
    );
    endOf(s, -0.5, 0.215, 0, 0.18, -1);
    endOf(s, 0.5, 0.175, 0, 0.145, 1);
    // Where a bough went, long ago, and one that did not.
    s.nearOnly(() => {
      s.blob(-0.1, 0.235, 0.15, 0.06, 0.05, 0.03, 0x3d2f29, 1, rnd, 0.1);
      cylX(s, 0.18, 0.2, 0.3, 0.06, 0.036, OLD_BARK, 6, 0xd3b48a);
    });
    beam(s, [0.2, 0.28, 0.05], [0.34, 0.5, 0.16], 0.03, OLD_BARK);
    s.surface(SURFACE.plain);
    // Brackets down one side, the way they come.
    for (let k = 0; k < 4; k++)
      s.blob(
        -0.34 + k * 0.1 + rnd() * 0.03,
        0.12 + (k % 2) * 0.07,
        0.17,
        0.05,
        0.014,
        0.034,
        k % 2 ? 0xe6c795 : 0xd7a768,
        0,
        rnd,
      );
    s.surface(SURFACE.grass);
    for (let k = 0; k < 6; k++)
      s.blob(
        -0.45 + rnd() * 0.9,
        0.025,
        (rnd() < 0.5 ? -1 : 1) * (0.2 + rnd() * 0.08),
        0.06 + rnd() * 0.03,
        0.045,
        0.05,
        vary(MOSS, rnd, 1.2),
        0,
        rnd,
      );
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
    const silver = 0xa39a8b;
    s.surface(SURFACE.timber);
    bole(
      s,
      [
        [-0.5, 0.175, 0, 0.145],
        [-0.22, 0.17, 0, 0.13],
        [-0.02, 0.18, 0, 0.11],
      ],
      OLD_BARK,
      9,
      0.3,
    );
    endOf(s, -0.5, 0.175, 0, 0.145, -1);
    const limb = (from: V3, mid: V3, to: V3, t: number): void => {
      beam(s, from, mid, t, mixHex(OLD_BARK, silver, 0.3));
      beam(s, mid, to, t * 0.66, silver);
    };
    limb([-0.06, 0.18, 0.02], [0.2, 0.2, 0.2], [0.46, 0.05, 0.3], 0.058);
    limb([-0.06, 0.18, -0.02], [0.22, 0.27, -0.16], [0.5, 0.2, -0.2], 0.062);
    limb([-0.1, 0.24, 0], [0.04, 0.5, 0.04], [0.16, 0.72, 0.0], 0.05);
    limb([-0.3, 0.2, -0.08], [-0.26, 0.32, -0.3], [-0.14, 0.44, -0.42], 0.04);
    s.nearOnly(() => {
      for (let k = 0; k < 12; k++) {
        const a = rnd() * Math.PI * 2;
        const root: V3 = [0.12 + rnd() * 0.3, 0.12 + rnd() * 0.2, (rnd() - 0.5) * 0.4];
        beam(
          s,
          root,
          [root[0] + Math.cos(a) * 0.16, root[1] + 0.06 + rnd() * 0.12, root[2] + Math.sin(a) * 0.16],
          0.01,
          silver,
        );
      }
    });
    s.surface(SURFACE.leaf);
    for (let k = 0; k < 5; k++)
      s.blob(
        -0.1 + rnd() * 0.5,
        0.02,
        (rnd() - 0.5) * 0.66,
        0.08,
        0.02,
        0.07,
        vary(0xb98d4c, rnd, 1),
        0,
        rnd,
      );
    return s.build();
  },
};

/** A heap of river gravel: round stones of every size, a stranded branch across the top. */
export const gravelHeap: Kit = {
  id: 'gravel-heap',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 74);
    const s = new ShapeBuilder(opts?.lod);
    s.surface(SURFACE.stone);
    s.blob(0, 0.02, 0, 0.38, 0.13, 0.32, vary(0xc3b8a2, rnd, 0.4), 1, rnd, 0.16, 0xd8ccb4);
    for (let k = 0; k < 15; k++) {
      const a = k * 2.4 + rnd() * 0.5;
      const d = 0.08 + 0.3 * Math.sqrt(k / 15);
      const r = 0.05 + rnd() * 0.05;
      const y = Math.max(0, 0.12 - d * 0.28);
      s.blob(
        Math.cos(a) * d,
        y + r * 0.4,
        Math.sin(a) * d * 0.86,
        r,
        r * 0.62,
        r * 0.82,
        vary(k % 4 === 0 ? 0x9a8f86 : k % 3 === 0 ? 0xd6c7a6 : 0xb7ab99, rnd, 1),
        1,
        rnd,
        0.12,
      );
    }
    s.surface(SURFACE.woodGrain);
    beam(s, [-0.36, 0.09, 0.2], [0.02, 0.2, 0.02], 0.024, 0xa99c8b);
    beam(s, [0.02, 0.2, 0.02], [0.32, 0.15, -0.2], 0.017, 0xb5a998);
    beam(s, [0.04, 0.2, 0.01], [0.16, 0.34, 0.06], 0.011, 0xb5a998);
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
    s.blob(0, 0, 0, 0.42, 0.09, 0.38, vary(0x9a7a5b, rnd, 0.5), 1, rnd, 0.2, 0xa98a68);
    s.surface(SURFACE.stone);
    const at: readonly (readonly [number, number, number])[] = [
      [-0.12, -0.06, 0.2],
      [0.16, 0.05, 0.17],
      [0.0, 0.2, 0.14],
      [-0.27, 0.14, 0.1],
      [0.3, -0.16, 0.1],
      [0.06, -0.24, 0.12],
      [0.28, 0.25, 0.07],
      [-0.3, -0.22, 0.07],
    ];
    for (const [x, z, r] of at) boulder(s, rnd, x, z, r, HILL_STONE, 0.86);
    s.surface(SURFACE.grass);
    s.blob(-0.18, 0.1, 0.24, 0.09, 0.03, 0.06, MOSS, 0, rnd);
    return s.build();
  },
};

/** One standing stone, `tall` high: a slab that leans, thicker at the foot, with lichen on its weather side. */
function slab(s: ShapeBuilder, rnd: () => number, tall: number, wide: number, lean: number): void {
  const rings: readonly (readonly [h: number, w: number, d: number])[] = [
    [0, 1.06, 1.1],
    [0.22, 1, 1],
    [0.56, 0.94, 0.86],
    [0.84, 0.78, 0.7],
    [1, 0.4, 0.42],
  ];
  const sides = 7;
  const knock = Array.from({ length: sides }, () => 0.86 + rnd() * 0.26);
  const at = (ring: number, k: number): V3 => {
    const [h, w, d] = rings[ring]!;
    const a = (k / sides) * Math.PI * 2;
    const n = knock[k % sides]!;
    return [Math.cos(a) * wide * w * n + lean * h * tall, h * tall, Math.sin(a) * wide * 0.56 * d * n];
  };
  s.surface(SURFACE.stone);
  for (let i = 0; i + 1 < rings.length; i++)
    for (let k = 0; k < sides; k++) {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      const pale = Math.sin(a) < -0.4 && i > 0 ? mixHex(HILL_STONE, LICHEN, 0.45) : HILL_STONE;
      const hex = i === 0 ? mixHex(pale, MOSS, 0.4) : vary(pale, rnd, 0.5);
      s.quad(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), hex, [Math.cos(a), 0.2, Math.sin(a)]);
    }
  for (let k = 0; k < sides; k++)
    s.tri(
      [lean * tall, tall * 1.03, 0],
      at(rings.length - 1, k),
      at(rings.length - 1, k + 1),
      mixHex(HILL_STONE, 0xffffff, 0.14),
      [0, 1, 0],
    );
}

/** The stone nobody remembers putting there. Three cups are cut in it, which nobody remembers either. */
export const standingStone: Kit = {
  id: 'standing-stone',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 76);
    const s = new ShapeBuilder(opts?.lod);
    slab(s, rnd, 1.12, 0.2, 0.07);
    s.nearOnly(() => {
      s.surface(SURFACE.plain);
      for (const [x, y] of [
        [0.02, 0.5],
        [0.07, 0.66],
        [0.0, 0.76],
      ] as const)
        s.blob(x, y, 0.108, 0.026, 0.026, 0.01, 0x7f7a74, 0, rnd);
    });
    s.surface(SURFACE.grass);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + rnd() * 0.4;
      s.blob(
        Math.cos(a) * 0.24,
        0.03,
        Math.sin(a) * 0.17,
        0.05,
        0.06,
        0.05,
        vary(0x93ab58, rnd, 1.2),
        0,
        rnd,
      );
    }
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
    slab(s, rnd, 0.58, 0.17, 0.3);
    s.surface(SURFACE.grass);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + rnd();
      s.blob(
        Math.cos(a) * 0.19,
        0.025,
        Math.sin(a) * 0.14,
        0.045,
        0.05,
        0.045,
        vary(0x93ab58, rnd, 1.2),
        0,
        rnd,
      );
    }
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
    s.surface(SURFACE.stone);
    // A back of rock, and a ring of it low enough at the front for the water to come over.
    boulder(s, rnd, -0.24, -0.2, 0.2, HILL_STONE, 1.2);
    boulder(s, rnd, 0.06, -0.28, 0.22, HILL_STONE, 1.05);
    boulder(s, rnd, 0.29, -0.14, 0.15, HILL_STONE, 0.9);
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.02 + (k / 6) * 0.96);
      if (k === 3) continue;
      boulder(s, rnd, Math.cos(a) * 0.29, Math.sin(a) * 0.24 - 0.02, 0.085, 0xb8b2a6, 0.7);
    }
    s.surface(SURFACE.water);
    const rim = 12;
    for (let k = 0; k < rim; k++) {
      const p = (a: number): V3 => [Math.cos(a) * 0.25, 0.085, Math.sin(a) * 0.2 - 0.01];
      const a0 = (k / rim) * Math.PI * 2;
      const a1 = ((k + 1) / rim) * Math.PI * 2;
      s.tri([0, 0.085, -0.01], p(a0), p(a1), k % 3 ? 0x86c9cf : 0xa9dde0, [0, 1, 0]);
    }
    // Over the lip and away down the hill.
    s.quad(
      [-0.05, 0.086, 0.18],
      [0.05, 0.086, 0.18],
      [0.07, 0.012, 0.32],
      [-0.06, 0.012, 0.32],
      0xc2eaea,
      [0, 0.7, 0.7],
    );
    s.quad(
      [-0.06, 0.014, 0.32],
      [0.07, 0.014, 0.32],
      [0.04, 0.012, 0.5],
      [-0.02, 0.012, 0.5],
      0x9ad4d8,
      [0, 1, 0],
    );
    s.surface(SURFACE.leaf);
    for (const [x, z] of [
      [-0.36, 0.02],
      [0.36, 0.06],
      [-0.12, -0.36],
      [0.2, -0.38],
    ] as const)
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + rnd();
        beam(
          s,
          [x, 0.04, z],
          [x + Math.cos(a) * 0.11, 0.15 + rnd() * 0.08, z + Math.sin(a) * 0.11],
          0.012,
          vary(0x6f9a49, rnd, 1),
        );
      }
    s.surface(SURFACE.grass);
    for (let k = 0; k < 6; k++)
      s.blob(
        (rnd() - 0.5) * 0.2,
        0.02,
        0.36 + rnd() * 0.12,
        0.04,
        0.025,
        0.035,
        vary(0x86b554, rnd, 1),
        0,
        rnd,
      );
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
    s.surface(SURFACE.leaf);
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4;
      const d = k === 0 ? 0 : 0.2 + rnd() * 0.1;
      s.blob(
        Math.cos(a) * d,
        0.14,
        Math.sin(a) * d,
        0.19,
        0.17,
        0.18,
        vary(0x55803f, rnd, 1.1),
        1,
        rnd,
        0.3,
        0x7ba34f,
      );
    }
    s.surface(SURFACE.timber);
    for (let k = 0; k < 6; k++) {
      const a = rnd() * Math.PI * 2;
      const top: V3 = [Math.cos(a) * 0.22, 0.4 + rnd() * 0.1, Math.sin(a) * 0.22];
      beam(s, [Math.cos(a) * 0.04, 0.2, Math.sin(a) * 0.04], top, 0.011, 0x8a5a4a);
      beam(s, top, [Math.cos(a) * 0.46, 0.04, Math.sin(a) * 0.46], 0.009, 0x8a5a4a);
    }
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let k = 0; k < 22; k++) {
        const a = rnd() * Math.PI * 2;
        const d = 0.12 + rnd() * 0.24;
        s.blob(
          Math.cos(a) * d,
          0.2 + rnd() * 0.12,
          Math.sin(a) * d,
          0.021,
          0.021,
          0.021,
          k % 4 === 0 ? 0xb4435a : 0x3f2a4b,
          0,
          rnd,
        );
      }
    });
    return s.build();
  },
};

/** Snow the wind has put in one place: a bank with a lip to it, blown hollow on the lee. */
function snowBank(s: ShapeBuilder, rnd: () => number, high: number): void {
  s.surface(SURFACE.plain);
  const n = 7;
  const at = (i: number, j: number): V3 => {
    const x = (i / n - 0.5) * 1.16;
    const v = j / 4;
    const edge = 1 - Math.pow(Math.abs(x) / 0.6, 3);
    const h =
      high * Math.max(0, edge) * [0, 0.5, 1, 0.72, 0][j]! * (0.9 + 0.12 * Math.sin(i * 1.7 + high * 9));
    // The crest leans over the lee side, as a wave does.
    const z = (v - 0.5) * 1.12 + (j === 2 ? 0.09 : j === 3 ? 0.04 : 0);
    return [x, Math.max(0, h), z];
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 4; j++) {
      const hex = j === 2 ? 0xdfeaf6 : j === 3 ? 0xe8f0f8 : vary(0xf6f9fc, rnd, 0.3);
      s.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), hex, [0, 1, j < 2 ? -0.5 : 0.5]);
    }
}

export const snowdrift: Kit = {
  id: 'snowdrift',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod);
    snowBank(s, seeded(opts?.seed ?? 80), 0.62);
    return s.build();
  },
};

export const lowSnowdrift: Kit = {
  id: 'low-snowdrift',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod);
    snowBank(s, seeded(opts?.seed ?? 81), 0.34);
    return s.build();
  },
};
