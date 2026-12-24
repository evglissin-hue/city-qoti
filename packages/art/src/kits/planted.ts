// What people plant: the fruit trees of a front garden, hedges, arches and trellises, a cold frame, the
// pumpkins and the one who guards them. (Beds, pots and baskets are in beds.ts, what people make in decor.ts,
// garden.ts and their neighbors.) Centered on the origin; linear pieces run along +x from -0.5 to 0.5.
import { flowerBank, flowerDrifts, POSIES, trail } from './blooms';
import { ARCH, CLIMB } from './climbers';
import { bird } from './cozy';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { farBox } from './decorFar';
import { HEDGE_PART } from './hedges';
import type { Kit } from './types';

const pick = <T>(list: readonly T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)]!;

/** A tree somebody has planted out on its own: what grows is the whole of it (`fruitTrees.ts`). */
const treeAlone = (id: string, plant: string): Kit => ({
  id,
  kind: 'decor',
  build: (opts) => new ShapeBuilder(opts?.lod ?? 'high').plant(plant, [0, 0, 0], opts?.seed ?? 5).build(),
});

export const appleTree: Kit = treeAlone('apple-tree', 'apple');
export const cherryTree: Kit = treeAlone('cherry-tree', 'cherry');
export const pearTree: Kit = treeAlone('pear-tree', 'pear');

/**
 * A tile of hedge along x, a finished one: a length and an end to either side. (Set down in a valley it joins
 * what stands beside it, and which hedge it is goes by the neighborhood: the client's render/hedges.ts.)
 */
export const hedge: Kit = {
  id: 'hedge',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 10;
    return new ShapeBuilder(opts?.lod ?? 'high')
      .plant('hedge-box', [0, 0, 0], seed, 1, 0, HEDGE_PART.length)
      .plant('hedge-box', [-0.5, 0, 0], seed, 1, Math.PI, HEDGE_PART.end)
      .plant('hedge-box', [0.5, 0, 0], seed, 1, 0, HEDGE_PART.end)
      .build();
  },
};

/** An eight-faced bud: a rose or a trailing bloom, cheaper than a blob and never dropped by size. */
function bud(s: ShapeBuilder, x: number, y: number, z: number, r: number, hex: number): void {
  const ring: V3[] = [
    [x + r, y, z],
    [x, y, z + r],
    [x - r, y, z],
    [x, y, z - r],
  ];
  for (let i = 0; i < 4; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % 4]!;
    const out: V3 = [(a[0] + b[0]) / 2 - x, 0, (a[2] + b[2]) / 2 - z];
    s.tri(a, b, [x, y + r * 0.8, z], hex, [out[0], r, out[2]]);
    s.tri(a, b, [x, y - r * 0.8, z], hex, [out[0], -r, out[2]]);
  }
}

export const coldFrame: Kit = {
  id: 'cold-frame',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 45);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A low timber box, taller at the back (-z), with three slanted lights. The middle one is
    // propped open on a stick and shows rows of seedlings; the two shut ones hint at theirs.
    const wood = vary(palette.wood, rnd, 0.6);
    const frame = vary(palette.plasterCream, rnd, 0.4);
    const glass = 0x9fc0cc;
    const sprout = vary(palette.birchLeaf, rnd, 0.6);
    const X = 0.27;
    const Z = 0.2;
    const back = 0.17;
    const front = 0.09;
    // The height of the lights' plane at depth z.
    const top = (z: number): number => back + ((front - back) * (z + Z)) / (2 * Z);
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        s.box(-X, 0, -Z, X, back, -Z + 0.025, wood);
        s.box(-X, 0, Z - 0.025, X, front, Z, wood);
        for (const x of [-X, X - 0.025]) {
          const x1 = x + 0.025;
          const out: V3 = [x < 0 ? -1 : 1, 0, 0];
          for (const u of [x, x1]) {
            const n: V3 = u === x ? [-1, 0, 0] : [1, 0, 0];
            s.quad([u, 0, -Z], [u, 0, Z], [u, front, Z], [u, back, -Z], wood, n);
          }
          s.quad([x, back, -Z], [x1, back, -Z], [x1, front, Z], [x, front, Z], wood, [out[0] * 0.01, 1, 0]);
        }
      },
      () => {
        farBox(s, -X, 0, -Z, X, front, Z, wood);
        farBox(s, -X, front, -Z, X, back, -Z + 0.03, wood);
      },
    );
    s.surface(SURFACE.dirt);
    s.quad(
      [-X + 0.02, 0.07, -Z + 0.02],
      [X - 0.02, 0.07, -Z + 0.02],
      [X - 0.02, 0.07, Z - 0.02],
      [-X + 0.02, 0.07, Z - 0.02],
      palette.soil,
      [0, 1, 0],
    );
    // Lettuces in the open middle bay, three rows of them, some further on than others.
    s.surface(SURFACE.leaf);
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 2; i++)
        s.sow(
          'cabbage',
          (r + i) % 3 === 1 ? 1 : 2,
          [-0.035 + i * 0.07 + (rnd() - 0.5) * 0.01, 0.068, -0.11 + r * 0.105],
          r * 7 + i,
          0.42 + 0.16 * rnd(),
        );
    s.levels(
      () => undefined,
      () => {
        for (const z of [-0.11, 0, 0.1]) farBox(s, -0.075, 0.07, z, 0.075, 0.09, z + 0.035, sprout);
      },
    );
    const bay = (2 * X - 0.03) / 3;
    const lights = [-X + 0.015, -X + 0.015 + bay, -X + 0.015 + 2 * bay];
    // One light on the box's slope, or swung up from its back edge by `lift` at the front.
    const light = (x0: number, lift: number): void => {
      const x1 = x0 + bay - 0.012;
      const z0 = -Z;
      const z1 = Z + 0.01;
      const y = (z: number): number => top(z) + 0.006 + (lift * (z - z0)) / (z1 - z0);
      const q = (a: number, c: number, b: number, d: number, hex: number, up = 0): void => {
        s.quad([a, y(c) + up, c], [b, y(c) + up, c], [b, y(d) + up, d], [a, y(d) + up, d], hex, [0, 1, 0.2]);
      };
      s.surface(SURFACE.glass);
      q(x0, z0, x1, z1, glass);
      if (lift > 0) {
        s.quad(
          [x0, y(z0) - 0.003, z0],
          [x1, y(z0) - 0.003, z0],
          [x1, y(z1) - 0.003, z1],
          [x0, y(z1) - 0.003, z1],
          glass,
          [0, -1, -0.2],
        );
      }
      s.surface(SURFACE.paintedWood);
      s.levels(
        () => {
          const w = 0.02;
          q(x0, z0, x1, z0 + w, frame, 0.004);
          q(x0, z1 - w, x1, z1, frame, 0.004);
          q(x0, z0, x0 + w, z1, frame, 0.004);
          q(x1 - w, z0, x1, z1, frame, 0.004);
          const xm = (x0 + x1) / 2;
          q(xm - 0.005, z0, xm + 0.005, z1, frame, 0.004);
        },
        () => q(x0, z1 - 0.035, x1, z1, frame, 0.004),
      );
    };
    light(lights[0]!, 0);
    light(lights[2]!, 0);
    light(lights[1]!, 0.14);
    // Green shadows under the shut glass, and the stick holding the open one up.
    s.surface(SURFACE.leaf);
    s.nearOnly(() => {
      for (const x0 of [lights[0]!, lights[2]!])
        for (let r = 0; r < 3; r++) {
          const z = -0.11 + r * 0.1;
          for (const dx of [0.045, bay - 0.07]) bud(s, x0 + dx, top(z) + 0.008, z, 0.017, sprout);
        }
    });
    s.surface(SURFACE.woodGrain);
    s.nearOnly(() =>
      beam(s, [0.03, 0.07, Z - 0.04], [0.04, top(Z) + 0.135, Z - 0.005], 0.007, palette.timber),
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

export const reedBed: Kit = {
  id: 'reed-bed',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 163;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A damp hollow, dark water showing in it, crowded with bent reeds, cattails standing up out of
    // them and a few yellow flags along the front.
    s.surface(SURFACE.dirt);
    s.cylinder(0, 0, 0.27, 0.23, 0, 0.012, mixHex(palette.soil, palette.grass, 0.4), 9);
    s.surface(SURFACE.water);
    s.cylinder(0.01, 0.01, 0.17, 0.17, 0.012, 0.014, 0x5f9aa8, 9);
    s.surface(SURFACE.leaf);
    s.levels(
      () => {
        for (let i = 0; i < 26; i++) {
          const a = rnd() * Math.PI * 2;
          const d = 0.05 + 0.17 * Math.sqrt(rnd());
          const [x, z] = [Math.cos(a) * d, Math.sin(a) * d * 0.8];
          const h = 0.16 + rnd() * 0.16;
          // Each leans out from the middle of the bed, the way reeds part.
          const dir = a + (rnd() - 0.5) * 1.6;
          s.grassBlade(x, z, h, 0.018, 0.03 + rnd() * 0.07, dir, 0x4f7f4a, i % 4 ? 0xaec56a : 0xd6cf86, 2);
        }
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + rnd() * 0.6;
          const [x, z] = [Math.cos(a) * 0.11, Math.sin(a) * 0.09];
          const h = 0.3 + rnd() * 0.1;
          s.surface(SURFACE.leaf);
          s.blade(x, z, h + 0.09, 0.009, 0, rnd() * Math.PI, 0x7f9a52);
          s.surface(SURFACE.plain);
          s.cylinder(x, z, 0.014, 0.012, h, h + 0.065, 0x6b4a30, 5);
        }
      },
      () => void s.cylinder(0, 0, 0.2, 0.14, 0, 0.3, 0x7f9a52, 6),
    );
    s.surface(SURFACE.plain);
    // Yellow flags along the front in their weeks, rushes at the sides, forget-me-not at the water's edge.
    for (let i = 0; i < 3; i++)
      s.sow('iris', 1, [(i - 1) * 0.11, 0.008, 0.15 - (i % 2) * 0.03], 60 + i, 0.8 + 0.14 * rnd());
    for (const x of [-0.19, 0.18]) s.sow('rush', x < 0 ? 0 : 2, [x, 0.004, 0.03], 70 + x * 10, 0.86);
    for (const x of [-0.06, 0.09]) s.sow('forget-me-not', 0, [x, 0.008, 0.21], 80 + x * 10, 0.8);
    return s.build();
  },
};

/** How many ways a rose arch and a trellis are planted (`params.planting`). */
export const ARCH_PLANTINGS = 6;
const whole = (v: unknown, n: number): number =>
  typeof v === 'number' ? Math.max(0, Math.min(n - 1, Math.floor(v))) : 0;

/** A rose arch's frame at (x, z), across x: two posts, a round-topped hoop of slim beams and two rungs to hold by. */
export function archFrame(s: ShapeBuilder, x: number, z: number): void {
  const { wide: w, spring, rise } = ARCH;
  s.surface(SURFACE.woodGrain);
  for (const d of [-w, w]) s.cylinder(x + d, z, 0.03, 0.03, 0, spring, palette.timber, 6);
  const n = 7;
  let prev: V3 = [x - w, spring, z];
  for (let i = 1; i <= n; i++) {
    const a = Math.PI - (i / n) * Math.PI;
    const p: V3 = [x + Math.cos(a) * w, spring + Math.sin(a) * rise, z];
    beam(s, prev, p, 0.014, palette.timber);
    prev = p;
  }
  s.surface(SURFACE.plain);
}

export const roseArch: Kit = {
  id: 'rose-arch',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    archFrame(s, 0, 0);
    // The rose itself, up both posts and over, and what somebody has put at the foot of each.
    const planting = whole(opts?.params?.planting, ARCH_PLANTINGS);
    s.plant('climbing-rose', [0, 0, 0], 5 + planting, 1, 0, CLIMB.arch + (planting % 2));
    const posy = POSIES[(planting * 2 + 1) % POSIES.length]!;
    flowerDrifts(
      s,
      [-ARCH.wide - 0.01, ARCH.wide + 0.01].map((x, i) => ({
        x,
        z: 0.045,
        r: 0.06,
        h: 0.085,
        hex: posy[i]!,
      })),
      planting * 7 + 3,
      { far: false },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

export const flowerTrellis: Kit = {
  id: 'flower-trellis',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A lattice of white laths on two posts, something climbing over it, a trough at the foot.
    const white = palette.white;
    for (const x of [-0.2, 0.2]) s.rbox(x - 0.02, 0, -0.02, x + 0.02, 0.62, 0.02, white, 0.006);
    s.rbox(-0.22, 0.6, -0.025, 0.22, 0.65, 0.025, white, 0.006);
    for (let i = 0; i < 3; i++) {
      const x = -0.15 + i * 0.13;
      beam(s, [x + (i % 2) * 0.1, 0.1, 0], [x + ((i + 1) % 2) * 0.1, 0.6, 0], 0.008, white);
    }
    s.rbox(-0.25, 0, -0.06, 0.25, 0.1, 0.06, palette.wood, 0.01);
    // Something fans out of the trough and up the laths, and small things spill over the front of it.
    const planting = whole(opts?.params?.planting, ARCH_PLANTINGS);
    const kind = (
      ['climbing-rose', 'climbing-rose', 'wisteria', 'climbing-rose', 'creeper', 'wisteria'] as const
    )[planting]!;
    s.plant(kind, [0, 0, 0], 11 + planting, 1, 0, CLIMB.fan + (planting % 2));
    const posy = POSIES[(planting * 2) % POSIES.length]!;
    flowerBank(s, [-0.23, 0.02], [0.23, 0.02], 0.1, planting * 13 + 5, { y: 0.09, tall: 0.09, posy });
    for (let i = 0; i < 3; i++)
      trail(s, [-0.16 + i * 0.16, 0.11, 0.07], 0.08, posy[i % posy.length]!, planting * 5 + i);
    return s.build();
  },
};

/** A pumpkin with its ribs, `r` across, sat at (x, y, z), its stem to one side and turned as it grew. */
export function pumpkin(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  hex: number,
  rnd: () => number,
): void {
  const ribs = s.low ? 3 : 5;
  const turn = rnd() * 6.28;
  const flat = 0.66 + 0.16 * rnd();
  // Foot, belly, shoulder, and the dimple the stem comes out of.
  const rings: readonly (readonly [number, number])[] = s.low
    ? [
        [0.5, 0],
        [1, 0.9],
        [0.3, 1.62],
      ]
    : [
        [0.5, 0.02],
        [1, 0.72],
        [0.84, 1.24],
        [0.26, 1.5],
      ];
  const n = ribs * 2;
  const at = (i: number, k: number): V3 => {
    const a = turn + (i / n) * Math.PI * 2;
    const [out, up] = rings[k]!;
    const q = r * out * (i % 2 ? 0.85 : 1.04);
    return [x + Math.cos(a) * q, y + r * flat * up, z + Math.sin(a) * q];
  };
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + 0.5) / n) * Math.PI * 2;
    // (The light catches one side of a rib and leaves the other.)
    const c = mixHex(hex, i % 2 ? 0x8a3a18 : 0xffe0a0, 0.13);
    for (let k = 0; k + 1 < rings.length; k++)
      s.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), c, [
        Math.cos(a),
        k === 0 ? -0.25 : 0.9 * k,
        Math.sin(a),
      ]);
  }
  s.nearOnly(() => {
    const top: V3 = [x, y + r * flat * 1.42, z];
    const lean = turn + 2;
    beam(
      s,
      top,
      [x + Math.cos(lean) * r * 0.22, top[1] + r * 0.46, z + Math.sin(lean) * r * 0.22],
      r * 0.1,
      0x7a8a4a,
    );
  });
}

export const pumpkinPile: Kit = {
  id: 'pumpkin-pile',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 525);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A hay bale with pumpkins and squashes on it and round its foot, one of them a pale one, and
    // a vine that came along with them.
    s.surface(SURFACE.thatch);
    s.rbox(-0.15, 0, -0.09, 0.15, 0.12, 0.09, vary(palette.roofThatch, rnd, 0.2), 0.02);
    s.surface(SURFACE.plain);
    for (const [x, y, z, r, hex] of [
      [-0.06, 0.115, 0, 0.066, 0xe5832c],
      [0.075, 0.115, 0.01, 0.05, 0x7b9a4a],
      [-0.2, 0, 0.09, 0.074, 0xd9692a],
      [0.2, 0, -0.05, 0.06, 0xf1e6cc],
      [0.06, 0, 0.15, 0.055, 0xe89a3a],
    ] as const)
      pumpkin(s, x, y, z, r, vary(hex, rnd, 0.2), rnd);
    s.sow('squash', 0, [0.19, 0, 0.13], 5, 0.7);
    return s.build();
  },
};

export const scarecrow: Kit = {
  id: 'scarecrow',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 529);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Somebody's old coat on a crossed pole, cut for a bigger man: its tails hang to the knee it has not got,
    // the hem has gone, straw stands out of the cuffs. A sacking head with a stitched smile under a hat that
    // was good once, and a crow on one arm, entirely unconcerned.
    s.surface(SURFACE.timber);
    beam(s, [0, 0, 0], [0, 0.62, 0], 0.016, palette.darkWood);
    beam(s, [-0.24, 0.45, 0], [0.24, 0.435, 0], 0.012, palette.darkWood);
    const coat = vary(pick([0x6a7f9a, 0x8a5a3a, 0x5f7a4a], rnd), rnd, 0.2);
    const worn = mixHex(coat, 0xd8cdb4, 0.24);
    const lining = mixHex(coat, 0x2c2430, 0.45);
    const straw = vary(palette.roofThatch, rnd, 0.2);
    s.surface(SURFACE.cloth);
    // The shirt, and the coat hung open over it: a front to either side and a back, flared, the hem ragged.
    s.box(-0.05, 0.2, -0.03, 0.05, 0.47, 0.034, 0xe9dcc0, 'tb');
    const hem = (): number => 0.12 + 0.05 * rnd();
    const both = (a: V3, b: V3, c: V3, d: V3, hex: number, out: V3): void => {
      s.quad(a, b, c, d, hex, out);
      s.quad(a, b, c, d, lining, [-out[0], -out[1], -out[2]]);
    };
    for (const k of [-1, 1]) {
      const [low, mid] = [hem(), hem()];
      both(
        [k * 0.13, low, 0.03],
        [k * 0.045, mid, 0.092],
        [k * 0.02, 0.47, 0.05],
        [k * 0.088, 0.48, 0.01],
        coat,
        [k * 0.5, 0.1, 1],
      );
      both(
        [k * 0.13, low, 0.03],
        [k * 0.12, hem(), -0.075],
        [k * 0.08, 0.48, -0.04],
        [k * 0.088, 0.48, 0.01],
        worn,
        [k, 0.1, -0.2],
      );
      both(
        [k * 0.12, hem(), -0.075],
        [0, hem() + 0.02, -0.1],
        [0, 0.485, -0.05],
        [k * 0.08, 0.48, -0.04],
        coat,
        [k * 0.2, 0.1, -1],
      );
      // A sleeve, wider at the cuff, hanging off the pole a little.
      const at = (u: number): V3 => [k * (0.07 + 0.145 * u), 0.462 - 0.022 * u, 0];
      const girth = (u: number): number => 0.034 + 0.016 * u;
      const [p, q] = [at(0), at(1)];
      for (const [y, z] of [
        [0.5, 0.86],
        [0.5, -0.86],
        [-1, 0.7],
        [-1, -0.7],
      ] as const) {
        const drop = y < 0 ? 1.5 : 0.7;
        const e = (c: V3, u: number, yy: number, zz: number): V3 => [
          c[0],
          c[1] + yy * girth(u) * drop,
          c[2] + zz * girth(u),
        ];
        s.quad(
          e(p, 0, y, z),
          e(q, 1, y, z),
          e(q, 1, y > 0 ? 1 : -1, 0),
          e(p, 0, y > 0 ? 1 : -1, 0),
          y > 0 ? worn : coat,
          [0, y, z],
        );
        s.quad(e(p, 0, y, z), e(q, 1, y, z), e(q, 1, 0, z), e(p, 0, 0, z), coat, [0, 0, z]);
      }
    }
    s.nearOnly(() => {
      // Two buttons left of five, a patch in somebody's good red, the collar still turned up, and a scarf.
      for (const y of [0.3, 0.36])
        s.box(0.036, y, 0.078 - 0.12 * (y - 0.28), 0.048, y + 0.012, 0.088 - 0.12 * (y - 0.28), 0xe8c65a);
      s.quad(
        [-0.1, 0.25, 0.079],
        [-0.052, 0.255, 0.087],
        [-0.054, 0.31, 0.078],
        [-0.096, 0.305, 0.066],
        palette.accentRed,
        [-0.4, 0, 1],
      );
      for (const k of [-1, 1])
        both(
          [k * 0.02, 0.462, 0.056],
          [k * 0.082, 0.475, 0.0],
          [k * 0.076, 0.525, -0.012],
          [k * 0.04, 0.505, 0.05],
          worn,
          [k * 0.6, 0, 0.8],
        );
      s.box(-0.045, 0.478, -0.045, 0.045, 0.503, 0.052, palette.mustard);
      s.box(0.012, 0.36, 0.052, 0.036, 0.485, 0.064, palette.mustard);
    });
    // Straw at the cuffs, the neck and below the coat.
    s.surface(SURFACE.thatch);
    const tuft = (at: V3, way: V3, n: number, l: number): void => {
      for (let i = 0; i < n; i++) {
        const j = (): number => (rnd() - 0.5) * 0.9;
        const end: V3 = [
          at[0] + (way[0] + j() * 0.6) * l,
          at[1] + (way[1] + j() * 0.7) * l,
          at[2] + (way[2] + j() * 0.7) * l,
        ];
        const w = 0.011;
        for (const f of [1, -1])
          s.tri([at[0], at[1] + w, at[2]], [at[0], at[1] - w, at[2] + w], end, i % 2 ? straw : 0xf0d488, [
            0,
            0.3 * f,
            f,
          ]);
      }
    };
    s.nearOnly(() => {
      tuft([-0.215, 0.44, 0], [-1, -0.25, 0], 6, 0.07);
      tuft([0.215, 0.44, 0], [1, -0.25, 0], 6, 0.07);
      tuft([0, 0.17, 0], [0, -1, 0], 6, 0.08);
      tuft([0, 0.5, 0.03], [0, -0.2, 0.7], 4, 0.05);
    });
    s.surface(SURFACE.cloth);
    s.blob(0, 0.55, 0, 0.056, 0.063, 0.053, 0xd8c08a, 1);
    s.nearOnly(() => {
      for (const x of [-0.021, 0.021])
        s.blob(x, 0.565, 0.049, 0.009, 0.009, 0.006, x < 0 ? palette.ink : 0x5a4636, 0);
      for (let i = 0; i < 4; i++) {
        const x = -0.024 + i * 0.016;
        s.box(
          x - 0.0065,
          0.528 + 0.4 * x * x * 20,
          0.05,
          x + 0.0065,
          0.533 + 0.4 * x * x * 20,
          0.056,
          palette.ink,
        );
      }
    });
    // The hat, sat down hard on one side, a poppy in its band.
    s.surface(SURFACE.thatch);
    const brim = (y: number, x: number): V3 => [x, y - x * 0.16, 0];
    const rim = s.low ? 7 : 10;
    for (let i = 0; i < rim; i++) {
      const [a, b] = [(i / rim) * Math.PI * 2, ((i + 1) / rim) * Math.PI * 2];
      const r = (t: number): number => 0.122 * (1 + 0.07 * Math.sin(t * 3 + 1));
      const out = (t: number): V3 => [
        Math.cos(t) * r(t),
        brim(0.588, Math.cos(t) * r(t))[1],
        Math.sin(t) * r(t),
      ];
      const up = (t: number): V3 => [Math.cos(t) * 0.058, 0.604 - Math.cos(t) * 0.009, Math.sin(t) * 0.058];
      const crown = (t: number): V3 => [
        Math.cos(t) * 0.036 + 0.006,
        0.67 - Math.cos(t) * 0.006,
        Math.sin(t) * 0.036,
      ];
      const m = (a + b) / 2;
      s.quad(out(a), out(b), up(b), up(a), vary(straw, rnd, 0.5), [Math.cos(m) * 0.2, 1, Math.sin(m) * 0.2]);
      s.tri(out(a), out(b), [0, 0.584, 0], mixHex(straw, 0x6a4a28, 0.3), [0, -1, 0]);
      s.quad(up(a), up(b), crown(b), crown(a), straw, [Math.cos(m), 0.4, Math.sin(m)]);
      s.tri(crown(a), crown(b), [0.006, 0.676, 0], vary(straw, rnd, 0.4), [0, 1, 0]);
    }
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      turnedBand(s, 0.6, 0.0585, palette.accentRed);
      s.blob(0.048, 0.622, 0.038, 0.016, 0.014, 0.012, 0xe2503f, 0);
      bird(s, 0.165, 0.468, 0, 0x2a2a30, 1.3, 0x4a4a50);
    });
    // What it is there to look after, a little of it: poppies round its foot whatever anybody sowed.
    for (let i = 0; i < 4; i++) {
      const a = 0.5 + i * 1.7;
      s.sow('poppy', i % 3, [Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1], 40 + i, 0.62);
    }
    return s.build();
  },
};

/** A band of ribbon round a hat, tipped with it. */
function turnedBand(s: ShapeBuilder, y: number, r: number, hex: number): void {
  const n = 9;
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const at = (t: number, up: number, k: number): V3 => [
      Math.cos(t) * k,
      y + up - Math.cos(t) * 0.009,
      Math.sin(t) * k,
    ];
    const m = (a + b) / 2;
    s.quad(at(a, 0.004, r), at(b, 0.004, r), at(b, 0.02, r * 0.93), at(a, 0.02, r * 0.93), hex, [
      Math.cos(m),
      0.2,
      Math.sin(m),
    ]);
  }
}
