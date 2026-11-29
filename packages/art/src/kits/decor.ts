// Placeholder decor: small colored primitives. Centered on the origin; linear pieces run along +x
// and span one tile (-0.5 to 0.5).
import type { BufferGeometry } from 'three';
import { ico, lobedShell, type ClumpSpec } from '../crown';
import { brushDabs, dabTint, type DabBlob } from '../dabs';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { flameBox, lampGlass } from './lamplight';
import { CORE_SHADE, limb, trunkInto } from './trees';
import type { Kit, KitBuildOptions } from './types';

/**
 * R3X: the ornamental cherry's look through the year (`params.leaf`): blossom in early spring (the
 * default, so the gallery and old callers are unchanged), in leaf through summer and winter (the
 * orchard has no bare look yet), turned in autumn. The renderer picks it by calendar day.
 */
export type CherryLook = 'blossom' | 'leaf' | 'autumn';

/** P4E: where each fruit tree's crown shell sits in its builder (vertex range), for `buildFruit`. */
const SHELLS = new WeakMap<ShapeBuilder, [number, number]>();

/**
 * P4E: builds a fruit tree and gives its crown shell per-vertex normals pointing out from the
 * crown's heart (the builder's triangles carry one normal each, which showed as facets).
 */
function buildFruit(s: ShapeBuilder): BufferGeometry {
  const range = SHELLS.get(s);
  const g = s.build();
  if (!range) return g;
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  for (let v = range[0]; v < range[1]; v++) {
    const x = (pos.getX(v) - 0) / 0.34;
    const y = (pos.getY(v) - 0.7) / 0.3 + 0.06;
    const z = (pos.getZ(v) - 0) / 0.34;
    const l = Math.hypot(x, y, z) || 1;
    nor.setXYZ(v, x / l, y / l, z / l);
  }
  nor.needsUpdate = true;
  return g;
}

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
  // V1B: the far level is the trunk and one round crown (fruit, petals and the bough drop out).
  const s = new ShapeBuilder(opts?.lod ?? 'high');
  // P3C: near, a trunk that bends and forks into the crown (trees.ts trunkInto and limb) where it
  // was a six-sided post with a box for a bough; far, the post.
  s.levels(
    () => {
      trunkInto(s, 0.06, 0.5, palette.bark, 7, opts?.seed ?? 5);
      limb(s, [0.01, 0.36, 0], [0.16, 0.6, 0.05], 0.035, 0.018, palette.bark, 4);
    },
    () => void s.cylinder(0, 0, 0.07, 0.05, 0, 0.46, palette.bark, 6),
  );
  // P4E: near, one lobed crown shell (crown.ts) in place of the dabs: a single soft surface whose
  // normals lean toward the crown's heart and whose colors take one light (cool and darker below,
  // warm on top); far, the one round crown. Bare (`thin` 0, winter): boughs and twigs, no crown.
  const seed = opts?.seed ?? 5;
  const thin = typeof opts?.params?.thin === 'number' ? opts.params.thin : 1;
  const lobes: ClumpSpec[] = [
    { c: [0, 0.7, 0], r: [0.34, 0.27, 0.34] },
    { c: [0.2, 0.62, 0.1], r: [0.2, 0.17, 0.2] },
    { c: [-0.16, 0.64, -0.12], r: [0.21, 0.18, 0.21] },
    { c: [0.03, 0.88, 0.02], r: [0.2, 0.15, 0.2] },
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
    deep = mixHex(base, 0x5a3a46, 0.35);
  }
  const bare = thin <= 0;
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
      const mesh = ico(1);
      const sh = lobedShell(
        lobes.map((l) => ({ c: l.c, r: [l.r[0] * shrink, l.r[1] * shrink, l.r[2] * shrink] as V3 })),
        [0, 0.7, 0],
        seed,
        1,
        22,
        0.05,
      );
      const heart: V3 = [0, 0.7, 0];
      const shellFrom = s.triangles * 3;
      const colorAt = (i: number): number => {
        const p = sh.pts[i]!;
        const t = Math.min(1, Math.max(0, (p[1] - 0.45) / 0.55));
        return t < 0.5 ? mixHex(deep, base, t * 2) : mixHex(base, top, (t - 0.5) * 2);
      };
      for (const [a, b, c] of mesh.faces) {
        const pa = sh.pts[a]!;
        const pb = sh.pts[b]!;
        const pc = sh.pts[c]!;
        const n: V3 = [0, 0, 0];
        for (const i of [a, b, c]) {
          const nn = sh.normals[i]!;
          const p = sh.pts[i]!;
          const rx = (p[0] - heart[0]) / 0.34;
          const ry = (p[1] - heart[1]) / 0.3;
          const rz = (p[2] - heart[2]) / 0.34;
          const rl = Math.hypot(rx, ry, rz) || 1;
          n[0] += nn[0] * 0.2 + (rx / rl) * 0.8;
          n[1] += nn[1] * 0.2 + (ry / rl) * 0.8;
          n[2] += nn[2] * 0.2 + (rz / rl) * 0.8;
        }
        s.triN(pa, pb, pc, n, colorAt(a), colorAt(b), colorAt(c), n);
      }
      SHELLS.set(s, [shellFrom, s.triangles * 3]);
    },
    () =>
      void s.blob(
        0.01,
        0.7,
        -0.005,
        0.4,
        0.32,
        0.4,
        bare ? palette.bark : leaf,
        1,
        undefined,
        0,
        dabTint(leaf, 0.6, 0.35),
      ),
  );
  for (let i = 0; i < (bare ? 0 : 7); i++) {
    const a = (i / 7) * Math.PI * 2 + rnd() * 0.6;
    const y = 0.58 + rnd() * 0.3;
    // On the dabs, a little proud of the crown's blobs.
    const r = (0.34 - Math.abs(y - 0.7) * 0.6) * 1.14;
    s.blob(
      Math.cos(a) * r,
      y,
      Math.sin(a) * r,
      0.032,
      0.032,
      0.032,
      mixHex(vary(dot, rnd, 0.5), leaf, 0.3),
      0,
    );
  }
  // P3C: no fallen petals as pink boxes round the foot all year: the ground paints petals in
  // drifts under the crowns while the blossom is out (ground.ts qGroundSeason).
  return s;
}

export const appleTree: Kit = {
  id: 'apple-tree',
  kind: 'decor',
  build: (opts) =>
    buildFruit(fruitTree(opts, mixHex(palette.oakLeaf, palette.birchLeaf, 0.4), palette.apple, false)),
};

export const barrels: Kit = {
  id: 'barrels',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 4);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Bellied barrels: two stacked frustums with darker iron hoops and a lid.
    // V2C: wood grain with wrought iron hoops; the far level is one 6-sided drum per barrel.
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
    // V2C: all wood grain; the far level is the two side frames, the seat and the back as boxes.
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
  // P3C: a paler blossom than the swatch (toward white), so a street of them is soft, not loud.
  // R3X: `params.leaf` follows the year ('blossom' by default; see `CherryLook`).
  build: (opts) => {
    const look = opts?.params?.leaf;
    if (look === 'leaf')
      return buildFruit(
        fruitTree(
          opts,
          mixHex(mixHex(palette.oakLeaf, palette.birchLeaf, 0.3), 0x9a7a3a, 0.18),
          0x8f2331,
          true,
          'leaf',
        ),
      );
    if (look === 'autumn')
      return buildFruit(fruitTree(opts, mixHex(0xa24a2c, 0xbc6a2e, 0.3), 0xf0c060, true, 'autumn'));
    return buildFruit(fruitTree(opts, mixHex(palette.blossom, 0xf6eeea, 0.3), 0xe6a2b5, true));
  },
};

export const crates: Kit = {
  id: 'crates',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 6);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Slatted crates with corner battens; the top one holds a few apples.
    // V2C: wood grain with iron-dark bands; the far level is a plain box per crate.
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
    // V2C: painted pickets on wood grain rails and posts; the far level is posts, one rail band and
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

export const flowerBed: Kit = {
  id: 'flower-bed',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 3);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A stone edging around a mounded bed of soil with mixed blooms on leafy clumps.
    // V2C: stone edging, dirt soil, leafy clumps and blooms; the far level is the edging and two
    // lumps (green, then a blossom-tinted cap).
    s.surface(SURFACE.stone);
    s.rbox(-0.23, 0, -0.17, 0.23, 0.045, 0.17, vary(palette.stone, rnd), 0.02);
    s.surface(SURFACE.dirt);
    s.levels(
      () => s.blob(0, 0.045, 0, 0.2, 0.04, 0.14, palette.soil, 1),
      () => {
        s.surface(SURFACE.leaf);
        s.blob(0, 0.045, 0, 0.2, 0.1, 0.14, palette.leaf, 0);
        s.surface(SURFACE.flowers);
        s.blob(0, 0.08, 0, 0.15, 0.065, 0.1, mixHex(palette.leaf, palette.flowerB, 0.45), 0);
      },
    );
    const blooms = [palette.flowerA, palette.flowerB, palette.flowerC, palette.flowerD, palette.blossom];
    for (let i = 0; i < 12; i++) {
      const x = -0.15 + (i % 4) * 0.1 + (rnd() - 0.5) * 0.04;
      const z = -0.09 + Math.floor(i / 4) * 0.09 + (rnd() - 0.5) * 0.03;
      const y = 0.06 + 0.03 * (1 - Math.abs(x) / 0.2);
      s.surface(SURFACE.leaf);
      s.blob(x, y, z, 0.04, 0.03, 0.04, vary(palette.leaf, rnd), 0);
      const c = blooms[Math.floor(rnd() * blooms.length)]!;
      s.surface(SURFACE.flowers);
      s.blob(x + (rnd() - 0.5) * 0.02, y + 0.035, z, 0.028, 0.022, 0.028, c, 0);
    }
    s.surface(SURFACE.plain);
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
    // A clipped hedge with softly chamfered edges and a row of lumps along the top. V2B: near, a
    // deeper box under a clipped shell of dabs, shading from below its spine so the top catches
    // the sky; far, as before.
    const tops = [0, 1, 2, 3].map(() => vary(leaf, rnd, 1.2));
    s.levels(
      () => {
        s.rbox(-0.49, 0, -0.1, 0.49, 0.25, 0.1, mixHex(leaf, CORE_SHADE, 0.2), 0.05);
        const blobs: DabBlob[] = tops.map((c, i) => ({
          center: [-0.375 + i * 0.25, 0.15, 0],
          radii: [0.17, 0.14, 0.13],
          normalFrom: [-0.375 + i * 0.25, -0.1, 0],
          color: c,
        }));
        brushDabs(s, blobs, {
          count: 84,
          size: 0.105,
          tintSpread: 0.25,
          skyLighten: 0.55,
          gaps: 0,
          thin: 1,
          seed: (opts?.seed ?? 10) * 3 + 7,
        });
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
    // V2C: wrought iron post, cap and roof on a stone foot. The far level keeps the pole, the flame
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
    // R3F: the glass lit every night (today's), unlit for a client that lights it as the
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
    // V2C: stone throughout; the far level is the wall body and the coping as two boxes.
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
    // V2C: terracotta pot; the far level is a drum and a round mound.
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
      () => s.blob(0, 0.16, 0, 0.1, 0.07, 0.1, mound, 1, rnd, 0.1),
      () => s.blob(0, 0.16, 0, 0.1, 0.07, 0.1, mound, 0),
    );
    const blooms = [palette.flowerA, palette.flowerB, palette.flowerD];
    s.surface(SURFACE.flowers);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rnd();
      s.blob(
        Math.cos(a) * 0.06,
        0.2 + rnd() * 0.02,
        Math.sin(a) * 0.06,
        0.025,
        0.02,
        0.025,
        blooms[i % 3]!,
        0,
      );
    }
    s.surface(SURFACE.plain);
    return s.build();
  },
};

/**
 * V3B: a short cast iron post at the curb (or a stone one with `params.stone`): a round foot, a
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
 * V3B: a tall cast iron street lamp (about 0.75): a round foot, a slim post and a short cross arm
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
    s.glow(2);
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
