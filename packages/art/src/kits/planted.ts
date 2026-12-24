// What people plant: the fruit trees of a front garden, hedges, beds, pots and boxes of flowers, baskets,
// arches and trellises, a cold frame, the pumpkins and the one who guards them. (What people make is in
// decor.ts, garden.ts and their neighbors; the flower brushes are in blooms.ts.) Centered on the origin;
// linear pieces run along +x from -0.5 to 0.5.
import { flowerBank, flowerDrifts, flowerSpire, climber, POSIES, posyOf } from './blooms';
import { bird } from './cozy';
import { farClumpInto, softCrownInto, type CardCrown, type ClumpSpec } from '../crown';
import { brushDabs, type DabBlob } from '../dabs';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { CORE_SHADE, limb, trunkInto } from './trees';
import type { Kit, KitBuildOptions } from './types';

const pick = <T>(list: readonly T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)]!;

/**
 * The ornamental cherry's look through the year (`params.leaf`): blossom in early spring (the
 * default, so the gallery and old callers are unchanged), in leaf through summer and winter (the
 * orchard has no bare look yet), turned in autumn. The renderer picks it by calendar day.
 */
export type CherryLook = 'blossom' | 'leaf' | 'autumn';

/** A small orchard tree: a sturdy trunk, a lumpy layered canopy and dots of fruit or blossom. */
export function fruitTree(
  opts: KitBuildOptions | undefined,
  canopy: number,
  dot: number,
  petals: boolean,
  look: CherryLook = 'blossom',
): ShapeBuilder {
  const rnd = seeded(opts?.seed ?? 5);
  const leaf = vary(canopy, rnd);
  // The far level is the trunk and one round crown (fruit, petals and the bough drop out).
  const s = new ShapeBuilder(opts?.lod ?? 'high');
  // Near, a trunk that bends and forks into the crown (trees.ts trunkInto and limb) where it
  // was a six-sided post with a box for a bough; far, the post.
  s.levels(
    () => {
      trunkInto(s, 0.06, 0.5, palette.bark, 7, opts?.seed ?? 5);
      limb(s, [0.01, 0.36, 0], [0.16, 0.6, 0.05], 0.035, 0.018, palette.bark, 4);
    },
    () => void s.cylinder(0, 0, 0.07, 0.05, 0, 0.46, palette.bark, 6),
  );
  // Near, one lobed crown shell (crown.ts) in place of the dabs: a single soft surface whose
  // normals lean toward the crown's heart and whose colors take one light (cool and darker below,
  // warm on top); far, the one round crown. Bare (`thin` 0, winter): boughs and twigs, no crown.
  const seed = opts?.seed ?? 5;
  const thin = typeof opts?.params?.thin === 'number' ? opts.params.thin : 1;
  const lobes: ClumpSpec[] = [
    { c: [0, 0.7, 0], r: [0.34, 0.27, 0.34] },
    { c: [0.27, 0.62, 0.12], r: [0.22, 0.18, 0.22] },
    { c: [-0.22, 0.64, -0.14], r: [0.23, 0.19, 0.23] },
    { c: [0.03, 0.9, 0.02], r: [0.21, 0.16, 0.21] },
  ];
  let base = leaf;
  let top = mixHex(leaf, 0x9ad468, 0.2);
  let deep = mixHex(leaf, CORE_SHADE, 0.28);
  if (petals && look === 'leaf') {
    base = mixHex(leaf, 0x7da446, 0.7);
    top = mixHex(base, 0xa6bd55, 0.4);
    deep = mixHex(base, CORE_SHADE, 0.28);
  } else if (petals && look === 'autumn') {
    base = mixHex(leaf, 0xc47a34, 0.5);
    top = mixHex(leaf, 0xdcaa40, 0.55);
    deep = mixHex(base, 0x5a2a22, 0.4);
  } else if (petals && look === 'blossom') {
    base = mixHex(leaf, 0xe9b3c4, 0.7);
    top = mixHex(0xf7efea, 0xf0c4d0, 0.3);
    // The shade side stays blossom: a deeper rose, not a grey mauve (spring's best moment).
    deep = mixHex(base, 0xc4588a, 0.68);
  }
  const bare = thin <= 0;
  let shellPts: V3[] = [];
  s.levels(
    () => {
      if (bare) {
        // Boughs and twigs filling the crown's volume.
        const brnd = seeded(seed * 5 + 1);
        for (const l of lobes.slice(0, 3)) {
          const tip: V3 = [l.c[0] * 0.9, l.c[1] + 0.04, l.c[2] * 0.9];
          limb(s, [0, 0.46, 0], tip, 0.03, 0.014, palette.bark, 4);
          for (let j = 0; j < 3; j++) {
            const a = brnd() * Math.PI * 2;
            const to: V3 = [
              tip[0] + Math.cos(a) * 0.14,
              tip[1] + 0.1 + brnd() * 0.06,
              tip[2] + Math.sin(a) * 0.14,
            ];
            limb(s, tip, to, 0.012, 0.006, palette.bark, 3);
          }
        }
        return;
      }
      const shrink = 0.7 + 0.3 * thin;
      shellPts = softCrownInto(s, {
        lobes: lobes.map((l) => ({ c: l.c, r: [l.r[0] * shrink, l.r[1] * shrink, l.r[2] * shrink] as V3 })),
        heart: [0, 0.7, 0],
        radii: [0.34, 0.3, 0.34],
        deep,
        base,
        top,
        seed,
        cards: true,
      });
    },
    () => {
      if (bare) {
        for (const l of lobes.slice(1))
          limb(s, [0, 0.42, 0], [l.c[0] * 1.05, l.c[1] + 0.08, l.c[2] * 1.05], 0.03, 0.01, palette.bark, 3);
        return;
      }
      // The near crown's own lobes, each a gem in the crown's light (crown.ts), so a tree keeps its
      // shape and its three values from across the valley. (One round puff was a ball on a stick.)
      // Full whatever the season thins the near one to: the layer keeps one far level a look.
      const crown: CardCrown = {
        clumps: lobes,
        colors: lobes.map(() => base),
        heart: [0, 0.7, 0],
        radii: [0.34, 0.3, 0.34],
        seed,
        perClump: 0,
        sizeK: 0,
        ramp: (_i, m) => {
          const u = Math.min(1, Math.max(0, m * 1.35 - 0.22));
          return u < 0.5 ? mixHex(deep, base, u * 2) : mixHex(base, top, u * 2 - 1);
        },
      };
      lobes.forEach((_, i) => farClumpInto(s, crown, i, 1.16, seed + i * 1.3, true));
    },
  );
  // Fruit or blossom as small beads sitting on the crown's own points (the kit material draws no cells).
  // The cards carry the blossom now, so a tree in blossom has no beads at all (close up they
  // read as gems on the crown); the fruit is rounder and a touch smaller, tucked into the leaves rather than proud of them.
  const blossom = petals && look === 'blossom';
  const nBeads = bare || blossom ? 0 : s.low ? 8 : 5;
  for (let i = 0; i < nBeads; i++) {
    const p = shellPts[Math.floor(rnd() * shellPts.length)];
    if (!p) break;
    const bead = mixHex(vary(dot, rnd, 0.5), leaf, 0.2);
    const r = 0.028;
    s.blob(p[0] * 0.98, (p[1] - 0.7) * 0.98 + 0.7, p[2] * 0.98, r, r, r, bead, s.low ? 0 : 1);
  }
  // No fallen petals as pink boxes round the foot all year: the ground paints petals in
  // drifts under the crowns while the blossom is out (ground.ts qGroundSeason).
  return s;
}

export const appleTree: Kit = {
  id: 'apple-tree',
  kind: 'decor',
  build: (opts) =>
    fruitTree(opts, mixHex(palette.oakLeaf, palette.birchLeaf, 0.4), palette.apple, false).build(),
};

export const cherryTree: Kit = {
  id: 'cherry-tree',
  kind: 'decor',
  // A paler blossom than the swatch (toward white), so a street of them is soft, not loud.
  // `params.leaf` follows the year ('blossom' by default; see `CherryLook`).
  build: (opts) => {
    const look = opts?.params?.leaf;
    if (look === 'leaf')
      return fruitTree(
        opts,
        mixHex(mixHex(palette.oakLeaf, palette.birchLeaf, 0.3), 0x9a7a3a, 0.18),
        0x8f2331,
        true,
        'leaf',
      ).build();
    if (look === 'autumn')
      return fruitTree(opts, mixHex(0xa24a2c, 0xbc6a2e, 0.3), 0xf0c060, true, 'autumn').build();
    return fruitTree(opts, mixHex(palette.blossom, 0xf6eeea, 0.3), 0xe6a2b5, true).build();
  },
};

export const pearTree: Kit = {
  id: 'pear-tree',
  kind: 'decor',
  build: (opts) => {
    const s = fruitTree(opts, mixHex(palette.oakLeaf, palette.birchLeaf, 0.6), 0xc9c25a, false);
    return s.build();
  },
};

export const hedge: Kit = {
  id: 'hedge',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 10);
    const leaf = vary(palette.oakLeaf, rnd, 0.6);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A clipped hedge, soft at its corners and never quite level: near, a deep heart under a coat of
    // leaves laid over a row of rounds, shading from below its spine so the top catches the sky, with a
    // scatter of small white blossom; far, a box and a row of lumps.
    const tops = [0, 1, 2, 3].map(() => vary(leaf, rnd, 1.2));
    s.levels(
      () => {
        s.surface(SURFACE.leaf);
        s.rbox(-0.47, 0, -0.07, 0.47, 0.2, 0.07, mixHex(leaf, CORE_SHADE, 0.45), 0.04);
        const roll = seeded((opts?.seed ?? 10) * 31 + 3);
        const blobs: DabBlob[] = Array.from({ length: 6 }, (_, i) => {
          const x = -0.41 + i * 0.164;
          return {
            center: [x, 0.125 + (roll() - 0.5) * 0.02, (roll() - 0.5) * 0.012] as V3,
            radii: [0.115, 0.135 + roll() * 0.012, 0.108] as V3,
            normalFrom: [x, -0.1, 0] as V3,
            color: tops[Math.min(3, Math.floor((i * 4) / 6))]!,
          };
        });
        brushDabs(s, blobs, {
          count: 168,
          size: 0.078,
          tintSpread: 0.3,
          skyLighten: 0.6,
          gaps: 0,
          thin: 1,
          seed: (opts?.seed ?? 10) * 3 + 7,
        });
        s.surface(SURFACE.flowers);
        for (let i = 0; i < 5; i++) {
          const side = roll() < 0.5 ? -1 : 1;
          s.bloom(
            -0.4 + 0.8 * roll(),
            0.2 + 0.05 * roll(),
            side * (0.05 + 0.05 * roll()),
            0.02,
            0.014,
            0xf6efe2,
          );
        }
        s.surface(SURFACE.plain);
      },
      () => {
        s.rbox(-0.5, 0, -0.11, 0.5, 0.26, 0.11, leaf, 0.05);
        tops.forEach((c, i) => s.blob(-0.375 + i * 0.25, 0.25, 0, 0.15, 0.06, 0.1, c, 1));
      },
    );
    return s.build();
  },
};

/** How many looks a flower bed has (`params.variant`; the client picks one from the bed's place). */
export const FLOWER_BED_VARIANTS = 3;

function bedVariant(v: unknown): number {
  return typeof v === 'number' ? Math.max(0, Math.min(FLOWER_BED_VARIANTS - 1, Math.floor(v))) : 0;
}

/**
 * How each look of the bed is planted, as [x, z, radius, height, which color of its posy]: a drift
 * across it from tall to low (0), a ring round a standing heart (1), two staggered rows (2).
 */
const BED_PLANS: readonly (readonly (readonly [number, number, number, number, number])[])[] = [
  [
    [-0.13, 0.05, 0.09, 0.17, 0],
    [0.03, 0.06, 0.09, 0.2, 2],
    [0.15, 0.02, 0.075, 0.14, 1],
    [-0.08, -0.08, 0.075, 0.11, 1],
    [0.07, -0.08, 0.08, 0.1, 3],
  ],
  [
    [0, 0, 0.09, 0.21, 0],
    [-0.15, 0.02, 0.07, 0.11, 1],
    [0.15, -0.02, 0.07, 0.11, 1],
    [-0.06, -0.1, 0.07, 0.1, 2],
    [0.07, 0.1, 0.07, 0.11, 2],
  ],
  [
    [-0.14, 0.06, 0.08, 0.16, 0],
    [0.01, 0.08, 0.075, 0.17, 1],
    [0.14, 0.06, 0.08, 0.16, 0],
    [-0.07, -0.08, 0.075, 0.1, 2],
    [0.08, -0.08, 0.075, 0.1, 3],
  ],
];

/** The posy each look is planted in: cottage pinks, cool blues, hot reds. */
const BED_POSY = [0, 2, 3] as const;

/**
 * A ring of field stones set on edge round a bed (an oval squared off a little), each its own size and
 * shade, with the soil inside.
 */
function stoneRing(s: ShapeBuilder, rx: number, rz: number, h: number, seed: number): void {
  const rnd = seeded(seed * 61 + 5);
  const n = 13;
  const square = (c: number): number => Math.sign(c) * Math.pow(Math.abs(c), 0.72);
  const at = (i: number, k: number, y: number): V3 => {
    const a = (i / n) * Math.PI * 2 + 0.2;
    return [square(Math.cos(a)) * rx * k, y, square(Math.sin(a)) * rz * k];
  };
  s.surface(SURFACE.stone);
  for (let i = 0; i < n; i++) {
    const top = h * (0.8 + 0.45 * rnd());
    const out = 0.97 + 0.06 * rnd();
    const hex = vary(palette.stone, rnd, 1.8);
    const mid = ((i + 0.5) / n) * Math.PI * 2 + 0.2;
    const [j0, j1] = [i + 0.05, i + 0.95];
    s.quad(at(j0, out, 0), at(j1, out, 0), at(j1, out * 0.985, top), at(j0, out * 0.985, top), hex, [
      Math.cos(mid),
      0.2,
      Math.sin(mid),
    ]);
    s.quad(
      at(j0, out * 0.985, top),
      at(j1, out * 0.985, top),
      at(j1, out * 0.8, top * 0.92),
      at(j0, out * 0.8, top * 0.92),
      mixHex(hex, 0xffffff, 0.08),
      [0, 1, 0],
    );
  }
  s.surface(SURFACE.dirt);
  const heart: V3 = [0, h * 0.85, 0];
  for (let i = 0; i < n; i++)
    s.tri(heart, at(i, 0.84, h * 0.7), at(i + 1, 0.84, h * 0.7), palette.soil, [0, 1, 0]);
  s.surface(SURFACE.plain);
}

export const flowerBed: Kit = {
  id: 'flower-bed',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 3;
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // `params.variant` (0 to 2) picks how it is planted and in which colors, so a row of beds is
    // not one bed stamped; the ring of stones stays the same (it is the formal piece).
    const variant = bedVariant(opts?.params?.variant);
    const posy = POSIES[BED_POSY[variant]!]!;
    s.levels(
      () => stoneRing(s, 0.23, 0.17, 0.04, seed),
      () => {
        s.surface(SURFACE.stone);
        s.box(-0.22, 0, -0.16, 0.22, 0.04, 0.16, palette.stone);
        s.surface(SURFACE.plain);
        // The spires, as one slip of their color.
        if (variant !== 2) {
          const [x, z] = BED_PLANS[variant]![variant === 1 ? 0 : 1]!;
          const top = mixHex(posy[3]!, palette.leaf, 0.25);
          s.tri([x - 0.05, 0.1, z], [x + 0.06, 0.1, z], [x - 0.01, 0.36, z], top, [0, 0.3, 1]);
          s.tri([x - 0.05, 0.1, z], [x + 0.06, 0.1, z], [x - 0.01, 0.36, z], top, [0, 0.3, -1]);
        }
      },
    );
    const plan = BED_PLANS[variant]!;
    flowerDrifts(
      s,
      plan.map(([x, z, r, h, k]) => ({ x, z, r: r * 1.24, h: h - 0.02, hex: posy[k % posy.length]! })),
      seed + variant * 11,
      { y: 0.025, leaves: 19, petals: 18, blooms: 1 },
    );
    if (variant !== 2) {
      const [x, z] = plan[variant === 1 ? 0 : 1]!;
      flowerSpire(s, x - 0.02, 0.05, z + 0.02, 0.32, posy[3]!, seed, false);
      flowerSpire(s, x + 0.05, 0.05, z - 0.01, 0.27, posy[variant === 1 ? 1 : 0]!, seed + 3, false);
    }
    return s.build();
  },
};

export const planter: Kit = {
  id: 'planter',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 8);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A terracotta pot with a rim, a leafy mound and a few blooms.
    // Terracotta pot; the far level is a drum and a round mound.
    const pot = vary(palette.roofTerracotta, rnd, 0.6);
    const rim = vary(palette.brick, rnd, 0.5);
    const mound = vary(palette.birchLeaf, rnd);
    s.surface(SURFACE.terracotta);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.08, 0.1, 0, 0.12, pot, 8, Math.PI / 8);
        s.cylinder(0, 0, 0.11, 0.11, 0.11, 0.14, rim, 8, Math.PI / 8);
      },
      () => farCylinder(s, 0, 0, 0.09, 0.11, 0, 0.14, pot, 6, Math.PI / 8, false),
    );
    s.surface(SURFACE.leaf);
    s.levels(
      () => s.blob(0, 0.145, 0, 0.09, 0.05, 0.09, mixHex(mound, CORE_SHADE, 0.3), 0),
      () => s.blob(0, 0.16, 0, 0.1, 0.07, 0.1, mound, 0),
    );
    // One posy to a pot, massed over the leaves.
    const posy = posyOf(opts?.seed ?? 8);
    flowerDrifts(
      s,
      [
        { x: -0.035, z: 0.025, r: 0.078, h: 0.12, hex: posy[0]! },
        { x: 0.045, z: -0.025, r: 0.07, h: 0.1, hex: posy[1]! },
      ],
      opts?.seed ?? 8,
      { y: 0.115, leaves: 24, petals: 20, blooms: 2, leaf: mound, far: false },
    );
    s.levels(
      () => undefined,
      () => s.blob(0, 0.2, 0, 0.085, 0.05, 0.085, posy[0]!, 0),
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

export const herbPlanter: Kit = {
  id: 'herb-planter',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 34);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A wooden box (wood grain), dirt, leafy herbs and a lavender spike (flowers). The far level
    // is the box, two lumps of herbs and the spike.
    const wood = vary(palette.wood, rnd, 0.6);
    const rosemary = vary(0x6f8f5a, rnd, 0.6);
    const sage = vary(0x9cae8a, rnd, 0.6);
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        s.rbox(-0.17, 0, -0.1, 0.17, 0.12, 0.1, wood, 0.012);
        s.surface(SURFACE.dirt);
        s.box(-0.15, 0.1, -0.08, 0.15, 0.125, 0.08, palette.soil);
        s.surface(SURFACE.woodGrain);
        for (const x of [-0.17, 0.17]) s.box(x - 0.012, 0, -0.105, x + 0.012, 0.13, 0.105, palette.timber);
      },
      () => farBox(s, -0.17, 0, -0.105, 0.17, 0.125, 0.105, wood),
    );
    // Rosemary, sage, chives and a spike of lavender.
    s.surface(SURFACE.leaf);
    s.levels(
      () => {
        s.blob(-0.1, 0.16, 0, 0.05, 0.05, 0.05, rosemary, 1);
        s.blob(0.0, 0.15, 0.02, 0.05, 0.035, 0.05, sage, 0);
      },
      () => {
        s.blob(-0.07, 0.125, 0, 0.1, 0.075, 0.07, rosemary, 0);
        s.blob(0.05, 0.125, 0.02, 0.08, 0.06, 0.07, sage, 0);
      },
    );
    for (let i = 0; i < 4; i++)
      beam(
        s,
        [0.08 + i * 0.015, 0.12, -0.03 + i * 0.015],
        [0.08 + i * 0.02, 0.24, -0.04 + i * 0.02],
        0.006,
        0x6aa04a,
      );
    for (let i = 0; i < 3; i++) {
      const x = -0.03 + i * 0.05;
      beam(s, [x, 0.12, -0.05], [x, 0.22, -0.06], 0.005, 0x7d9a64);
      s.surface(SURFACE.flowers);
      s.cylinder(x, -0.06, 0.012, 0.004, 0.2, 0.25, 0x9a82c8, 4);
      s.surface(SURFACE.leaf);
    }
    s.levels(
      () => {},
      () => {
        s.surface(SURFACE.flowers);
        farCylinder(s, 0.02, -0.06, 0.03, 0.01, 0.15, 0.25, 0x9a82c8, 4);
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

const BLOOMS = [palette.flowerA, palette.flowerB, palette.flowerC, palette.flowerD, palette.blossom];

export const planterWall: Kit = {
  id: 'planter-wall',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 36);
    const s = new ShapeBuilder();
    // A low wall of stones with a trough of flowers on top, trailing a little over the edge.
    let x = -0.5;
    let row = 0;
    while (x < 0.5 - 0.001) {
      const len = Math.min(0.5 - x, 0.2 + (row++ % 2) * 0.05);
      s.rbox(x + 0.004, 0, -0.1, x + len - 0.004, 0.12, 0.1, vary(palette.stone, rnd, 1.4), 0.015);
      x += len;
    }
    s.box(-0.5, 0.12, -0.1, 0.5, 0.17, 0.1, vary(palette.foundation, rnd, 0.6));
    s.box(-0.48, 0.17, -0.07, 0.48, 0.185, 0.07, palette.soil);
    for (let i = 0; i < 7; i++) {
      const px = -0.42 + i * 0.14 + (rnd() - 0.5) * 0.03;
      s.blob(px, 0.21, 0, 0.07, 0.045, 0.07, vary(palette.leaf, rnd, 0.8), 0);
      s.blob(
        px + 0.02,
        0.25,
        (rnd() - 0.5) * 0.06,
        0.03,
        0.025,
        0.03,
        BLOOMS[Math.floor(rnd() * BLOOMS.length)]!,
        0,
      );
      if (i % 2 === 0) s.blob(px, 0.14, 0.1, 0.03, 0.05, 0.015, vary(palette.birchLeaf, rnd), 0);
    }
    return s.build();
  },
};

export const wildflowerVerge: Kit = {
  id: 'wildflower-verge',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 37);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Long grass in tufts with poppies, cornflowers, daisies and buttercups.
    // Leafy tufts and stems, flowers on the blooms. The far level is ten cones and five dots.
    const tufts: { x: number; z: number; h: number; hex: number }[] = [];
    s.surface(SURFACE.leaf);
    for (let i = 0; i < 10; i++) {
      const x = -0.45 + i * 0.1 + (rnd() - 0.5) * 0.05;
      const z = (rnd() - 0.5) * 0.18;
      const h = 0.1 + rnd() * 0.07;
      const hex = vary(palette.meadow, rnd, 1.2);
      const phase = rnd();
      tufts.push({ x, z, h, hex });
      s.levels(
        () => s.cylinder(x, z, 0.04, 0, 0, h, hex, 4, phase),
        () => farCylinder(s, x, z, 0.05, 0, 0, h, hex, 4, phase),
      );
    }
    const wild = [0xd9473b, 0x5f86d0, palette.white, 0xf0c93a, palette.flowerC];
    for (let i = 0; i < 14; i++) {
      const x = -0.46 + rnd() * 0.92;
      const z = (rnd() - 0.5) * 0.22;
      const h = 0.07 + rnd() * 0.09;
      const hex = wild[Math.floor(rnd() * wild.length)]!;
      s.surface(SURFACE.leaf);
      beam(s, [x, 0, z], [x, h, z], 0.004, 0x6a9a48);
      s.surface(SURFACE.flowers);
      s.levels(
        () => s.blob(x, h, z, 0.022, 0.012, 0.022, hex, 0),
        () => {
          if (i % 3 === 0) farBox(s, x - 0.02, h - 0.02, z - 0.02, x + 0.02, h + 0.02, z + 0.02, hex);
        },
      );
    }
    s.surface(SURFACE.plain);
    return s.build();
  },
};

/** How many looks a wildflower drift has (`params.variant`; the client picks one from the place). */
export const WILDFLOWER_DRIFT_VARIANTS = 4;

/** Each variant's own colors: a meadow mix, blush, violet and sunny. */
const DRIFT_COLORS: readonly (readonly number[])[] = [
  [palette.flowerGeranium, palette.flowerCornflower, palette.flowerD, palette.flowerB],
  [palette.blossom, palette.flowerD, palette.flowerA, palette.flowerB],
  [palette.flowerC, palette.flowerCornflower, palette.flowerD, palette.blossom],
  [palette.flowerB, palette.flowerA, palette.flowerD, palette.flowerGeranium],
];

/**
 * A loose drift of wildflowers, about 0.45 tile across: seven to twelve slender blooms and a
 * few blades of grass, no stone and no soil, in an outline that is never round. `params.variant`
 * (0 to 3) sets the layout and the colors, so no two drifts in a row are the same.
 */
export const wildflowerDrift: Kit = {
  id: 'wildflower-drift',
  kind: 'decor',
  build: (opts) => {
    const raw = opts?.params?.variant;
    const variant =
      typeof raw === 'number' ? Math.max(0, Math.min(WILDFLOWER_DRIFT_VARIANTS - 1, Math.floor(raw))) : 0;
    const rnd = seeded((opts?.seed ?? 41) + variant * 7919);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const colors = DRIFT_COLORS[variant]!;
    // The outline: a radius that swells and pinches round the drift, so it reads as a patch that
    // seeded itself. Each variant leans a different way.
    const lobeA = 1.3 + variant * 0.9;
    const lobeB = 2.1 + variant * 0.7;
    const phase = rnd() * 6;
    const reach = (a: number): number =>
      0.15 + 0.06 * Math.sin(a * lobeA + phase) + 0.03 * Math.sin(a * lobeB);
    const count = 7 + Math.floor(rnd() * 6);
    const blades = 4 + Math.floor(rnd() * 3);
    // Grass first: a few blades leaning out of the drift's middle.
    s.surface(SURFACE.grass);
    for (let i = 0; i < blades; i++) {
      const a = rnd() * Math.PI * 2;
      const r = rnd() * reach(a) * 0.9;
      const hex = vary(palette.leaf, rnd, 1.2);
      s.levels(
        () =>
          s.grassBlade(
            Math.cos(a) * r,
            Math.sin(a) * r,
            0.1 + rnd() * 0.07,
            0.022,
            0.022,
            a,
            mixHex(palette.leaf, 0x000000, 0.2),
            hex,
            2,
          ),
        () => undefined,
      );
    }
    // Clumps: each a small rosette of leaves with its blooms on stems of different heights, so the
    // drift reads as a few plants that seeded where they fell and not as confetti.
    const clumps = 3 + Math.floor(rnd() * 2);
    const spots: { x: number; z: number; cx: number; cz: number; h: number; hex: number }[] = [];
    const centers: [number, number][] = [];
    for (let c = 0; c < clumps; c++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * reach(a) * 0.85;
      centers.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    for (let i = 0; i < count; i++) {
      const [cx, cz] = centers[i % clumps]!;
      const a = rnd() * Math.PI * 2;
      const r = 0.012 + rnd() * 0.05;
      spots.push({
        x: cx + Math.cos(a) * r,
        z: cz + Math.sin(a) * r,
        cx,
        cz,
        h: 0.08 + rnd() * 0.09,
        hex: colors[Math.floor(rnd() * colors.length)]!,
      });
    }
    for (const [cx, cz] of centers) {
      s.levels(
        () => {
          s.surface(SURFACE.leaf);
          for (let k = 0; k < 3; k++) {
            const a = rnd() * Math.PI * 2;
            s.blob(
              cx + Math.cos(a) * 0.025,
              0.016,
              cz + Math.sin(a) * 0.025,
              0.04,
              0.014,
              0.022,
              vary(palette.leaf, rnd, 1.1),
              0,
              undefined,
              0,
            );
          }
        },
        () => undefined,
      );
    }
    for (const p of spots) {
      s.levels(
        () => {
          s.surface(SURFACE.leaf);
          beam(s, [p.cx, 0.01, p.cz], [p.x, p.h, p.z], 0.005, palette.leaf);
          s.surface(SURFACE.flowers);
          s.blob(p.x, p.h, p.z, 0.034, 0.018, 0.034, p.hex, 0);
        },
        () => undefined,
      );
    }
    // Far: one low leafy mound with a cap in the drift's main colors (the blooms alone are too
    // small to draw from afar).
    s.levels(
      () => undefined,
      () => {
        s.surface(SURFACE.leaf);
        s.blob(0, 0.02, 0, 0.15, 0.05, 0.12, palette.leaf, 0);
        s.surface(SURFACE.flowers);
        s.blob(0, 0.05, 0, 0.1, 0.035, 0.085, mixHex(colors[0]!, colors[1]!, 0.5), 0);
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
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

export const hangingBasket: Kit = {
  id: 'hanging-basket',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 43);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A quiet iron post with a scrolled bracket, and one generous wicker basket of geraniums with
    // greens and blooms spilling over the rim. The far level is the post, the basket and its crown.
    const wicker = vary(0xb08a55, rnd, 0.5);
    const rim = vary(0x8a6a40, rnd, 0.5);
    const green = vary(palette.leaf, rnd, 0.8);
    const trail = vary(palette.birchLeaf, rnd, 0.8);
    const blooms = [palette.flowerGeranium, palette.flowerA, palette.blossom];
    const bx = 0.05;
    const iron = palette.metal;
    const post: V3[] = [
      [-0.14, 0.58, 0],
      [-0.06, 0.62, 0],
      [0.02, 0.62, 0],
      [bx, 0.56, 0],
    ];
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        s.cylinder(-0.14, 0, 0.045, 0.035, 0, 0.035, palette.stone, 6);
        beam(s, [-0.14, 0, 0], post[0]!, 0.014, iron);
        for (let i = 0; i < post.length - 1; i++) beam(s, post[i]!, post[i + 1]!, 0.01, iron);
        // The scroll under the arm.
        beam(s, [-0.14, 0.48, 0], [-0.07, 0.55, 0], 0.007, iron);
        beam(s, [-0.07, 0.55, 0], [-0.02, 0.58, 0], 0.007, iron);
      },
      () => {
        farBox(s, -0.155, 0, -0.015, -0.125, 0.6, 0.015, iron);
        farBox(s, -0.14, 0.59, -0.012, bx, 0.62, 0.012, iron, 'b');
      },
    );
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        beam(s, [bx, 0.56, 0], [bx + Math.cos(a) * 0.11, 0.39, Math.sin(a) * 0.11], 0.004, iron);
      }
    });
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        s.cylinder(bx, 0, 0.065, 0.12, 0.28, 0.38, wicker, 8);
        s.cylinder(bx, 0, 0.128, 0.128, 0.37, 0.395, rim, 8);
      },
      () => farCylinder(s, bx, 0, 0.07, 0.125, 0.28, 0.395, wicker, 6, 0, false),
    );
    s.surface(SURFACE.leaf);
    s.levels(
      () => {
        s.blob(bx, 0.41, 0, 0.125, 0.055, 0.125, green, 0);
        // Trails over the rim, each a few leaves on their way down.
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + rnd() * 0.5;
          const len = 0.09 + rnd() * 0.08;
          const x = bx + Math.cos(a) * 0.135;
          const z = Math.sin(a) * 0.135;
          const x1 = bx + Math.cos(a) * 0.145;
          const z1 = Math.sin(a) * 0.145;
          const tx = -Math.sin(a) * 0.008;
          const tz = Math.cos(a) * 0.008;
          for (const face of [1, -1])
            s.quad(
              [x - tx, 0.39, z - tz],
              [x + tx, 0.39, z + tz],
              [x1 + tx, 0.39 - len, z1 + tz],
              [x1 - tx, 0.39 - len, z1 - tz],
              trail,
              [Math.cos(a) * face, 0, Math.sin(a) * face],
            );
          bud(s, x, 0.39 - len * 0.55, z, 0.022, trail);
          if (i % 2 === 0) bud(s, x1, 0.39 - len, z1, 0.02, blooms[1]!);
        }
      },
      () => s.blob(bx, 0.4, 0, 0.14, 0.07, 0.14, trail, 0),
    );
    s.surface(SURFACE.flowers);
    s.levels(
      () => {
        bud(s, bx, 0.48, 0, 0.045, blooms[0]!);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + rnd() * 0.4;
          const r = 0.07 + rnd() * 0.045;
          bud(
            s,
            bx + Math.cos(a) * r,
            0.43 + rnd() * 0.04,
            Math.sin(a) * r,
            0.032 + rnd() * 0.01,
            blooms[i % 3]!,
          );
        }
      },
      () => {
        s.blob(bx, 0.45, 0, 0.09, 0.05, 0.09, blooms[0]!, 0);
        farBox(s, bx - 0.11, 0.42, -0.02, bx - 0.06, 0.47, 0.04, blooms[1]!);
        farBox(s, bx + 0.05, 0.42, -0.06, bx + 0.1, 0.47, 0, blooms[2]!);
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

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

export const roseArch: Kit = {
  id: 'rose-arch',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 32);
    const s = new ShapeBuilder();
    // Two posts and a round-topped frame of slim beams, thick with leaves and roses.
    const w = 0.22;
    const spring = 0.42;
    for (const x of [-w, w]) {
      s.cylinder(x, 0, 0.03, 0.03, 0, spring, palette.timber, 6);
    }
    const n = 7;
    let prev: V3 = [-w, spring, 0];
    for (let i = 1; i <= n; i++) {
      const a = Math.PI - (i / n) * Math.PI;
      const p: V3 = [Math.cos(a) * w, spring + Math.sin(a) * 0.2, 0];
      beam(s, prev, p, 0.014, palette.timber);
      prev = p;
    }
    // Cross slats between the posts, so the climber has something to hold.
    for (const y of [0.14, 0.28]) {
      beam(s, [-w, y, 0], [w, y, 0], 0.008, palette.timber);
    }
    // The rose itself: up both posts and over, one color with a paler sport of it.
    const hoop: V3[] = Array.from({ length: n + 1 }, (_, i) => {
      const a = Math.PI - (i / n) * Math.PI;
      return [Math.cos(a) * w, spring + Math.sin(a) * 0.2, 0];
    });
    const rose = rnd() < 0.5 ? [0xe4728a, 0xf7d6dc] : [0xc9485a, 0xeb9db4];
    climber(s, [[-w, 0.06, 0], ...hoop, [w, 0.06, 0]], 0.066, opts?.seed ?? 32, {
      posy: rose,
      leaves: 74,
      petals: 50,
      blooms: 3,
    });
    s.surface(SURFACE.plain);
    return s.build();
  },
};

export const flowerTrellis: Kit = {
  id: 'flower-trellis',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 26);
    const s = new ShapeBuilder();
    // A lattice of white laths on two posts, a climbing rose over it, a trough at the foot.
    const white = palette.white;
    for (const x of [-0.2, 0.2]) s.rbox(x - 0.02, 0, -0.02, x + 0.02, 0.62, 0.02, white, 0.006);
    s.rbox(-0.22, 0.6, -0.025, 0.22, 0.65, 0.025, white, 0.006);
    for (let i = 0; i < 3; i++) {
      const x = -0.15 + i * 0.13;
      beam(s, [x + (i % 2) * 0.1, 0.1, 0], [x + ((i + 1) % 2) * 0.1, 0.6, 0], 0.008, white);
    }
    s.rbox(-0.25, 0, -0.06, 0.25, 0.1, 0.06, palette.wood, 0.01);
    // A climber fans out of the trough and up the laths, and small things spill over the front of it.
    const seed = opts?.seed ?? 26;
    const posy = rnd() < 0.5 ? [0xeb9db4, 0xfaf1e4] : [0xa58bd0, 0xf6f3ea];
    for (const [x0, x1, top] of [
      [-0.05, -0.15, 0.56],
      [0.02, 0.01, 0.46],
      [0.07, 0.16, 0.6],
    ] as const)
      climber(
        s,
        [
          [x0, 0.1, 0.01],
          [(x0 + x1) / 2, top * 0.55, 0.015],
          [x1, top, 0.015],
        ],
        0.05,
        seed + x1 * 40,
        {
          posy,
          leaves: 56,
          petals: 48,
          blooms: 5,
          flat: 0.6,
          out: [0, 0, 1],
        },
      );
    flowerBank(s, [-0.23, 0.02], [0.23, 0.02], 0.1, seed + 5, {
      y: 0.07,
      tall: 0.09,
      leaves: 7,
      petals: 7,
      blooms: 0,
    });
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
