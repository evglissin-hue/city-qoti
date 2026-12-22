// Placeholder decor: small colored primitives. Centered on the origin; linear pieces run along +x
// and span one tile (-0.5 to 0.5).
import { flowerDrifts, flowerSpire, POSIES, posyOf } from './blooms';
import { farClumpInto, softCrownInto, type CardCrown, type ClumpSpec } from '../crown';
import { brushDabs, type DabBlob } from '../dabs';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { flameBox, lampGlass, lampGlassGlow } from './lamplight';
import { CORE_SHADE, limb, trunkInto } from './trees';
import type { Kit, KitBuildOptions } from './types';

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

export const barrels: Kit = {
  id: 'barrels',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 4);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Bellied barrels: two stacked frustums with darker iron hoops and a lid.
    // Wood grain with wrought iron hoops; the far level is one 6-sided drum per barrel.
    for (const [x, z, r, h] of [
      [-0.06, 0, 0.07, 0.18],
      [0.09, 0.04, 0.07, 0.18],
      [0.01, -0.1, 0.06, 0.15],
    ] as const) {
      const wood = vary(palette.wood, rnd);
      s.surface(SURFACE.woodGrain);
      s.levels(
        () => {
          s.cylinder(x, z, r * 0.88, r, 0, h / 2, wood, 8);
          s.cylinder(x, z, r, r * 0.88, h / 2, h, wood, 8);
          s.surface(SURFACE.wroughtIron);
          s.cylinder(x, z, r * 0.93, r * 0.95, h * 0.18, h * 0.24, palette.metal, 8);
          s.cylinder(x, z, r * 0.95, r * 0.93, h * 0.76, h * 0.82, palette.metal, 8);
          s.surface(SURFACE.woodGrain);
        },
        () => farCylinder(s, x, z, r * 0.92, r * 0.92, 0, h, wood, 6),
      );
    }
    s.surface(SURFACE.plain);
    return s.build();
  },
};

export const bench: Kit = {
  id: 'bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 2);
    const wood = vary(palette.wood, rnd, 0.6);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Side frames: leg panel, back post and arm rest. The back faces +z.
    // All wood grain; the far level is the two side frames, the seat and the back as boxes.
    s.surface(SURFACE.woodGrain);
    const seat2 = vary(wood, rnd, 0.5);
    const back1 = vary(wood, rnd, 0.5);
    s.levels(
      () => {
        for (const x of [-0.165, 0.135]) {
          s.rbox(x, 0, -0.05, x + 0.03, 0.1, 0.065, palette.timber, 0.008);
          s.box(x, 0.1, 0.045, x + 0.03, 0.25, 0.065, palette.timber);
          s.rbox(x - 0.005, 0.16, -0.055, x + 0.035, 0.18, 0.065, palette.timber, 0.008);
        }
        s.rbox(-0.18, 0.1, -0.055, 0.18, 0.12, -0.005, wood, 0.008);
        s.rbox(-0.18, 0.1, 0.0, 0.18, 0.12, 0.045, seat2, 0.008);
        s.rbox(-0.17, 0.14, 0.045, 0.17, 0.18, 0.065, back1, 0.008);
        s.rbox(-0.17, 0.2, 0.045, 0.17, 0.24, 0.065, wood, 0.008);
      },
      () => {
        for (const x of [-0.165, 0.135]) farBox(s, x, 0, -0.055, x + 0.03, 0.25, 0.065, palette.timber);
        farBox(s, -0.18, 0.1, -0.055, 0.18, 0.12, 0.045, wood);
        farBox(s, -0.17, 0.14, 0.045, 0.17, 0.24, 0.065, wood);
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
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

export const crates: Kit = {
  id: 'crates',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 6);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Slatted crates with corner battens; the top one holds a few apples.
    // Wood grain with iron-dark bands; the far level is a plain box per crate.
    const crate = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void => {
      const wood = vary(palette.wood, rnd);
      s.surface(SURFACE.woodGrain);
      s.levels(
        () => {
          s.rbox(x0, y0, z0, x1, y1, z1, wood, 0.01);
          const b = 0.012;
          s.surface(SURFACE.wroughtIron);
          s.box(
            x0 - 0.004,
            y0 + (y1 - y0) * 0.45,
            z0 - b,
            x1 + 0.004,
            y0 + (y1 - y0) * 0.55,
            z1 + b,
            palette.darkWood,
          );
          for (const [x, z] of [
            [x0, z0],
            [x1, z0],
            [x1, z1],
            [x0, z1],
          ] as const) {
            s.box(x - b, y0, z - b, x + b, y1, z + b, palette.darkWood);
          }
        },
        () => farBox(s, x0, y0, z0, x1, y1, z1, wood),
      );
    };
    crate(-0.13, 0, -0.08, 0.03, 0.15, 0.08);
    crate(0.04, 0, -0.06, 0.15, 0.12, 0.07);
    crate(-0.1, 0.15, -0.06, 0.02, 0.25, 0.06);
    s.surface(SURFACE.plain);
    for (const [x, z] of [
      [-0.07, -0.02],
      [-0.03, 0.02],
      [-0.05, 0.03],
    ] as const) {
      s.blob(x, 0.26, z, 0.022, 0.02, 0.022, palette.apple, 0);
    }
    return s.build();
  },
};

export const fence: Kit = {
  id: 'fence',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 14);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A picket fence: two rails, chunky posts with pointed caps and pickets between them.
    // Painted pickets on wood grain rails and posts; the far level is posts, one rail band and
    // one picket band.
    const wood = vary(palette.plasterCream, rnd, 0.5);
    const rail1 = vary(palette.wood, rnd);
    const rail2 = vary(palette.wood, rnd);
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        s.box(-0.5, 0.08, -0.012, 0.5, 0.11, 0.012, rail1);
        s.box(-0.5, 0.19, -0.012, 0.5, 0.22, 0.012, rail2);
        for (const x of [-0.47, 0, 0.47]) {
          s.rbox(x - 0.03, 0, -0.03, x + 0.03, 0.27, 0.03, palette.timber, 0.008);
          s.cylinder(x, 0, 0.035, 0, 0.27, 0.31, palette.timber, 4, Math.PI / 4);
        }
      },
      () => {
        for (const x of [-0.47, 0.47]) farBox(s, x - 0.03, 0, -0.03, x + 0.03, 0.29, 0.03, palette.timber);
        // The rails read as one dark band between the end posts.
        farBox(s, -0.44, 0.08, -0.015, 0.44, 0.22, 0.015, rail1, 'bk');
      },
    );
    s.surface(SURFACE.paintedWood);
    s.levels(
      () => {
        for (let i = 0; i < 8; i++) {
          const x = -0.385 + i * 0.11;
          if (Math.abs(x) < 0.05) continue;
          const h = 0.24 + (rnd() - 0.5) * 0.015;
          s.box(x - 0.017, 0.02, 0.012, x + 0.017, h, 0.024, wood);
          s.tri([x - 0.017, h, 0.024], [x + 0.017, h, 0.024], [x, h + 0.03, 0.024], wood, [0, 0, 1]);
          s.tri([x - 0.017, h, 0.012], [x + 0.017, h, 0.012], [x, h + 0.03, 0.012], wood, [0, 0, -1]);
        }
      },
      () => farBox(s, -0.4, 0.02, 0.012, 0.4, 0.27, 0.024, wood, 'bkrl'),
    );
    s.surface(SURFACE.plain);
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

export const lantern: Kit = {
  id: 'lantern',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Wrought iron post, cap and roof on a stone foot. The far level keeps the pole, the flame
    // (same height, same glow) and the roof.
    s.surface(SURFACE.stone);
    s.levels(
      () => s.cylinder(0, 0, 0.06, 0.05, 0, 0.05, palette.stone, 8),
      () => undefined,
    );
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.025, 0.02, 0.05, 0.5, palette.metal, 6);
        s.box(-0.055, 0.49, -0.055, 0.055, 0.51, 0.055, palette.metal);
      },
      () => farCylinder(s, 0, 0, 0.032, 0.025, 0, 0.5, palette.metal, 4, Math.PI / 4, false),
    );
    s.surface(SURFACE.plain);
    // The glass lit every night (today's), unlit for a client that lights it as the
    // lamplighter reaches it (`flame: 'off'`), or smoked and dark resting unlit.
    lampGlass(s, -0.042, 0.51, -0.042, 0.042, 0.6, 0.042, opts, (b, ...a) => farBox(b, ...a, 'bt'));
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => s.cylinder(0, 0, 0.075, 0, 0.6, 0.67, palette.metal, 4, Math.PI / 4),
      () => farCylinder(s, 0, 0, 0.075, 0, 0.6, 0.67, palette.metal, 4, Math.PI / 4),
    );
    s.surface(SURFACE.plain);
    s.blob(0, 0.68, 0, 0.012, 0.012, 0.012, palette.mustard, 0);
    return s.build();
  },
  anchors: () => ({ lights: [[0, 0.555, 0]], flames: [flameBox(-0.042, 0.51, -0.042, 0.042, 0.6, 0.042)] }),
};

export const lowWall: Kit = {
  id: 'low-wall',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 12);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Two courses of chunky, slightly varied stones under a chamfered coping.
    // Stone throughout; the far level is the wall body and the coping as two boxes.
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        for (const [row, y0, y1] of [
          [0, 0, 0.08],
          [1, 0.08, 0.15],
        ] as const) {
          let x = -0.5;
          let k = row === 0 ? 0 : 0.12;
          while (x < 0.5 - 0.001) {
            const len = Math.min(0.5 - x, (row === 0 && x === -0.5 ? 0.22 : 0.24) + k);
            k = 0;
            s.rbox(x + 0.004, y0, -0.08, x + len - 0.004, y1, 0.08, vary(palette.stone, rnd, 1.5), 0.015);
            x += len;
          }
        }
      },
      () => s.box(-0.5, 0, -0.08, 0.5, 0.15, 0.08, palette.stone),
    );
    s.rbox(-0.5, 0.15, -0.09, 0.5, 0.19, 0.09, vary(palette.foundation, rnd, 0.6), 0.015);
    s.surface(SURFACE.plain);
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

/**
 * A short cast iron post at the curb (or a stone one with `params.stone`): a round foot, a
 * collar and a domed cap, about 0.22 tall. The far level is a drum and a cap.
 */
export const bollard: Kit = {
  id: 'bollard',
  kind: 'decor',
  build: (opts) => {
    const stone = opts?.params?.stone === true;
    const body = stone ? palette.stone : palette.metal;
    const trim = stone ? mixHex(palette.stone, 0xffffff, 0.12) : mixHex(palette.metal, 0x8a8f96, 0.35);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    s.surface(stone ? SURFACE.stone : SURFACE.wroughtIron);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.062, 0.05, 0, 0.03, body, 8);
        s.cylinder(0, 0, 0.042, 0.038, 0.03, 0.17, body, 8);
        s.cylinder(0, 0, 0.056, 0.056, 0.14, 0.16, trim, 8);
        s.cylinder(0, 0, 0.046, 0.046, 0.17, 0.19, body, 8);
        s.blob(0, 0.19, 0, 0.046, 0.034, 0.046, body, 0);
      },
      () => {
        farCylinder(s, 0, 0, 0.055, 0.04, 0, 0.17, body, 5, 0, false);
        farCylinder(s, 0, 0, 0.046, 0.02, 0.17, 0.22, trim, 5);
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

/**
 * A tall cast iron street lamp (about 0.75): a round foot, a slim post and a short cross arm
 * reaching toward -z (the road, when the piece's back is turned to the houses) with a lit lantern
 * hanging at its end. The far level is the post, the arm and the flame.
 */
export const streetLamp: Kit = {
  id: 'street-lamp',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.06, 0.045, 0, 0.1, palette.metal, 8);
        s.cylinder(0, 0, 0.034, 0.034, 0.1, 0.13, palette.metal, 8);
        s.cylinder(0, 0, 0.022, 0.016, 0.13, 0.72, palette.metal, 6);
        s.cylinder(0, 0, 0.03, 0.03, 0.5, 0.53, palette.metal, 6);
        s.box(-0.012, 0.69, -0.17, 0.012, 0.71, 0.012, palette.metal);
        s.box(-0.04, 0.62, -0.21, 0.04, 0.635, -0.13, palette.metal);
      },
      () => {
        farCylinder(s, 0, 0, 0.04, 0.018, 0, 0.72, palette.metal, 4, Math.PI / 4, false);
        farBox(s, -0.012, 0.69, -0.17, 0.012, 0.71, 0.012, palette.metal, 'bf');
      },
    );
    s.surface(SURFACE.plain);
    // Lit every night, in the light the street asks for (`params.light`: a candle, or gas).
    s.glow(lampGlassGlow(opts));
    s.levels(
      () => s.box(-0.032, 0.635, -0.202, 0.032, 0.715, -0.138, palette.lantern),
      () => farBox(s, -0.032, 0.635, -0.202, 0.032, 0.715, -0.138, palette.lantern, 'bt'),
    );
    s.glow(0);
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => s.cylinder(0, -0.17, 0.056, 0, 0.715, 0.775, palette.metal, 4, Math.PI / 4),
      () => farCylinder(s, 0, -0.17, 0.056, 0, 0.715, 0.775, palette.metal, 4, Math.PI / 4),
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
  anchors: () => ({ lights: [[0, 0.675, -0.17]] }),
};

export const signpost: Kit = {
  id: 'signpost',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 9);
    const s = new ShapeBuilder();
    // A post with a cap and two arrow boards pointing different ways, with a tuft at the foot.
    s.rbox(-0.025, 0, -0.025, 0.025, 0.47, 0.025, palette.timber, 0.008);
    s.cylinder(0, 0, 0.035, 0, 0.47, 0.52, palette.darkWood, 4, Math.PI / 4);
    const board = (y: number, dir: number, hex: number): void => {
      const x0 = dir > 0 ? 0.0 : -0.2;
      const x1 = dir > 0 ? 0.2 : 0.0;
      s.rbox(x0, y - 0.035, 0.025, x1, y + 0.035, 0.045, hex, 0.008);
      const tip = dir > 0 ? x1 : x0;
      s.tri([tip, y - 0.035, 0.045], [tip, y + 0.035, 0.045], [tip + dir * 0.04, y, 0.045], hex, [0, 0, 1]);
      s.tri([tip, y - 0.035, 0.025], [tip, y + 0.035, 0.025], [tip + dir * 0.04, y, 0.025], hex, [0, 0, -1]);
    };
    board(0.38, 1, vary(palette.wood, rnd));
    board(0.29, -1, vary(palette.plasterCream, rnd, 0.5));
    s.blob(0, 0.03, 0, 0.06, 0.03, 0.06, palette.leaf, 0);
    return s.build();
  },
};

/** A run of short straight irons through points, for a scrolled side frame. */
function scroll(s: ShapeBuilder, points: readonly V3[], t: number, hex: number): void {
  for (let i = 1; i < points.length; i++) beam(s, points[i - 1]!, points[i]!, t, hex);
}

/**
 * A park bench with cast iron scrolled side frames and timber slats painted park green. The seat
 * and places are the wooden bench's (seat top 0.12, two along x, back toward +z), so residents
 * sit on it the same way. The far level keeps the two iron frames, the seat and the back.
 */
export const ironBench: Kit = {
  id: 'iron-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 41);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = palette.metal;
    const green = vary(palette.parkGreen, rnd, 0.3);
    const green2 = vary(palette.parkGreen, rnd, 0.6);
    const xs = [-0.165, 0.165];
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        for (const x of xs) {
          const p = (y: number, z: number): V3 => [x, y, z];
          // Front leg with a curled foot, up into an arm rest that curls over at the front.
          scroll(s, [p(0.01, -0.083), p(0.01, -0.062), p(0.11, -0.048)], 0.0095, iron);
          scroll(s, [p(0.11, -0.048), p(0.183, -0.045), p(0.18, 0.052)], 0.0095, iron);
          scroll(s, [p(0.183, -0.045), p(0.173, -0.072), p(0.15, -0.064), p(0.158, -0.048)], 0.0075, iron);
          // Back leg with its curled foot, up into the back post with a knob on top.
          scroll(s, [p(0.01, 0.088), p(0.01, 0.066), p(0.115, 0.05), p(0.262, 0.072)], 0.0095, iron);
          s.box(x - 0.014, 0.254, 0.058, x + 0.014, 0.281, 0.086, iron);
          // A brace curling up under the seat.
          scroll(s, [p(0.05, -0.052), p(0.098, 0.004)], 0.007, iron);
        }
        beam(s, [-0.165, 0.05, 0.002], [0.165, 0.05, 0.002], 0.006, iron);
      },
      () => {
        for (const x of xs) {
          farBox(s, x - 0.012, 0, -0.082, x + 0.012, 0.183, -0.042, iron);
          farBox(s, x - 0.012, 0, 0.05, x + 0.012, 0.28, 0.084, iron);
          farBox(s, x - 0.012, 0.172, -0.072, x + 0.012, 0.19, 0.056, iron);
        }
      },
    );
    s.surface(SURFACE.paintedWood);
    s.levels(
      () => {
        for (const [z0, z1, hex] of [
          [-0.058, -0.026, green],
          [-0.018, 0.014, green2],
          [0.022, 0.05, green],
        ] as const)
          s.box(-0.18, 0.106, z0, 0.18, 0.12, z1, hex);
        for (const [y, hex] of [
          [0.142, green2],
          [0.184, green],
          [0.226, green2],
        ] as const)
          s.box(-0.175, y, 0.048 + (y - 0.142) * 0.2, 0.175, y + 0.028, 0.064 + (y - 0.142) * 0.2, hex);
      },
      () => {
        farBox(s, -0.18, 0.106, -0.058, 0.18, 0.12, 0.05, green);
        farBox(s, -0.175, 0.142, 0.052, 0.175, 0.254, 0.072, green);
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

/**
 * Cast iron railings, drawn as segments like the fence (one tile along x, posts at the ends and
 * the middle so runs join): a low stone curb, slim uprights with spear heads, two rails and
 * stouter posts with ball finials, about 0.33 tall. The far level keeps the posts and the rails,
 * with a few broader uprights standing for the rest.
 */
export const ironRailing: Kit = {
  id: 'iron-railing',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 43);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = palette.metal;
    const stone = vary(palette.foundation, rnd, 0.4);
    s.surface(SURFACE.stone);
    s.levels(
      () => s.box(-0.5, 0, -0.03, 0.5, 0.04, 0.03, stone, 'b'),
      () => farBox(s, -0.5, 0, -0.03, 0.5, 0.04, 0.03, stone, 'brl'),
    );
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        s.box(-0.5, 0.085, -0.008, 0.5, 0.102, 0.008, iron);
        s.box(-0.5, 0.245, -0.008, 0.5, 0.262, 0.008, iron);
        for (let i = 0; i < 12; i++) {
          const x = -0.4 + i * (0.8 / 11);
          if (Math.abs(x) < 0.04 || Math.abs(x) > 0.43) continue;
          s.box(x - 0.0065, 0.04, -0.0065, x + 0.0065, 0.29, 0.0065, iron, 'tb');
          s.cylinder(x, 0, 0.017, 0, 0.29, 0.322, iron, 4);
        }
        for (const x of [-0.47, 0, 0.47]) {
          s.box(x - 0.022, 0.04, -0.022, x + 0.022, 0.296, 0.022, iron, 'b');
          s.box(x - 0.029, 0.296, -0.029, x + 0.029, 0.31, 0.029, iron);
          s.blob(x, 0.328, 0, 0.022, 0.022, 0.022, iron, 0);
        }
      },
      () => {
        for (const x of [-0.47, 0, 0.47]) farBox(s, x - 0.022, 0.04, -0.022, x + 0.022, 0.35, 0.022, iron);
        for (const y of [0.085, 0.245]) farBox(s, -0.5, y, -0.008, 0.5, y + 0.017, 0.008, iron, 'bkrl');
        // A few broader uprights stand for the dozen: a solid band would read as a wall.
        for (const x of [-0.355, -0.235, -0.115, 0.115, 0.235, 0.355])
          s.quad(
            [x - 0.01, 0.04, 0],
            [x + 0.01, 0.04, 0],
            [x + 0.01, 0.32, 0],
            [x - 0.01, 0.32, 0],
            iron,
            [0, 0, 1],
          );
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};
