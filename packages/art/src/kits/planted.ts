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
export function bud(s: ShapeBuilder, x: number, y: number, z: number, r: number, hex: number): void {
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
    // Seedlings in the open middle bay: three rows of little leaf pairs.
    s.surface(SURFACE.leaf);
    s.levels(
      () => {
        for (let r = 0; r < 3; r++)
          for (let i = 0; i < 3; i++)
            bud(s, -0.055 + i * 0.055 + (rnd() - 0.5) * 0.008, 0.095, -0.11 + r * 0.105, 0.024, sprout);
      },
      () => {
        for (const z of [-0.11, 0, 0.1]) farBox(s, -0.075, 0.07, z, 0.075, 0.1, z + 0.035, sprout);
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
        s.surface(SURFACE.flowers);
        for (let i = 0; i < 4; i++)
          s.bloom((i - 1.5) * 0.09, 0.17 + rnd() * 0.05, 0.13 + rnd() * 0.04, 0.026, 0.024, 0xf3d35b);
      },
      () => void s.cylinder(0, 0, 0.2, 0.14, 0, 0.3, 0x7f9a52, 6),
    );
    s.surface(SURFACE.plain);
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

export const pumpkinPile: Kit = {
  id: 'pumpkin-pile',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 525);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A hay bale with pumpkins and squashes piled on it and round its foot, one of them a pale one,
    // stems and a curl of vine.
    s.surface(SURFACE.thatch);
    s.rbox(-0.15, 0, -0.09, 0.15, 0.12, 0.09, vary(palette.roofThatch, rnd, 0.2), 0.02);
    s.surface(SURFACE.plain);
    const oranges = [0xe07b2a, 0xd8692a, 0xe89a3a, 0xe07b2a, 0xf1e6cc, 0x7b9a4a, 0xd8692a];
    const pumpkin = (x: number, y: number, z: number, r: number): void => {
      const c = vary(pick(oranges, rnd), rnd, 0.2);
      s.blob(x, y + r * 0.82, z, r, r * 0.72, r, c, 1, rnd, 0.08);
      s.cylinder(x, z, 0.008, 0.006, y + r * 1.35, y + r * 1.35 + 0.03, 0x5a6a3a, 4);
    };
    pumpkin(-0.06, 0.12, 0, 0.065);
    pumpkin(0.07, 0.12, 0.01, 0.05);
    pumpkin(-0.2, 0, 0.08, 0.07);
    pumpkin(0.19, 0, -0.06, 0.06);
    pumpkin(0.06, 0, 0.14, 0.05);
    s.nearOnly(() => {
      for (let i = 0; i < 4; i++)
        s.blob(
          -0.1 + i * 0.07,
          0.125,
          -0.08 + (i % 2) * 0.03,
          0.02,
          0.006,
          0.02,
          vary(palette.leaf, rnd, 0.3),
          0,
        );
    });
    return s.build();
  },
};

export const scarecrow: Kit = {
  id: 'scarecrow',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 529);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A scarecrow on a crossed pole: a patched coat, straw at the cuffs, a sacking head with a
    // stitched smile under a wide straw hat, and a crow on one arm, entirely unconcerned.
    s.surface(SURFACE.timber);
    beam(s, [0, 0, 0], [0, 0.62, 0], 0.016, palette.darkWood);
    beam(s, [-0.22, 0.44, 0], [0.22, 0.44, 0], 0.012, palette.darkWood);
    s.surface(SURFACE.cloth);
    const coat = vary(pick([0x6a7f9a, 0x8a5a3a, 0x5f7a4a], rnd), rnd, 0.2);
    s.rbox(-0.08, 0.24, -0.05, 0.08, 0.47, 0.05, coat, 0.02);
    beam(s, [-0.07, 0.44, 0], [-0.19, 0.43, 0], 0.03, coat);
    beam(s, [0.07, 0.44, 0], [0.19, 0.43, 0], 0.03, coat);
    s.nearOnly(() => {
      s.box(-0.05, 0.3, 0.05, 0.0, 0.35, 0.056, palette.mustard);
      s.box(0.02, 0.38, 0.05, 0.06, 0.42, 0.056, palette.accentRed);
    });
    s.surface(SURFACE.thatch);
    const straw = vary(palette.roofThatch, rnd, 0.2);
    for (const x of [-0.22, 0.22]) s.blob(x, 0.43, 0, 0.025, 0.03, 0.025, straw, 0);
    s.blob(0, 0.23, 0, 0.06, 0.03, 0.04, straw, 0);
    s.surface(SURFACE.cloth);
    s.blob(0, 0.54, 0, 0.06, 0.065, 0.055, 0xd8c08a, 1);
    s.nearOnly(() => {
      for (const x of [-0.022, 0.022]) s.blob(x, 0.56, 0.05, 0.008, 0.008, 0.006, palette.ink, 0);
      s.box(-0.025, 0.52, 0.052, 0.025, 0.526, 0.056, palette.ink);
    });
    s.surface(SURFACE.thatch);
    s.cylinder(0, 0, 0.13, 0.12, 0.585, 0.6, straw, 10);
    s.cylinder(0, 0, 0.06, 0.035, 0.6, 0.67, straw, 8);
    s.surface(SURFACE.plain);
    s.box(-0.062, 0.6, -0.062, 0.062, 0.62, 0.062, palette.accentRed, 'tb');
    s.nearOnly(() => bird(s, 0.17, 0.465, 0, 0x2a2a30, 1.3, 0x4a4a50));
    return s.build();
  },
};
