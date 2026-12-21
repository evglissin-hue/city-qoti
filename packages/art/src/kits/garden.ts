// Garden and street decor added in I1 (Pattern Book pieces and friends): a birdbath, curved and ring
// benches, a hanging lantern on a crook, a herb planter, a mooring post, a planter wall and a
// wildflower verge. Centered on the origin; linear pieces run along +x from -0.5 to 0.5.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { flameBox, lampGlass, restOf } from './lamplight';
import type { Kit } from './types';

const BLOOMS = [palette.flowerA, palette.flowerB, palette.flowerC, palette.flowerD, palette.blossom];

export const birdbath: Kit = {
  id: 'birdbath',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 31);
    const stone = vary(palette.stone, rnd, 0.6);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Stone throughout (the far level is a pedestal, a bowl, the water and the robin).
    const foot = vary(stone, rnd, 1.2);
    const bowl = vary(stone, rnd, 0.8);
    const shrub = vary(palette.leaf, rnd);
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.09, 0.08, 0, 0.04, foot, 8);
        s.cylinder(0, 0, 0.045, 0.035, 0.04, 0.24, stone, 8);
        s.cylinder(0, 0, 0.06, 0.15, 0.24, 0.29, bowl, 10);
        s.cylinder(0, 0, 0.15, 0.15, 0.29, 0.31, stone, 10);
      },
      () => {
        farCylinder(s, 0, 0, 0.05, 0.04, 0, 0.24, stone, 6, 0, false);
        farCylinder(s, 0, 0, 0.06, 0.15, 0.24, 0.31, bowl, 8, 0, false);
      },
    );
    s.surface(SURFACE.plain);
    // Resting `dry` (no well in reach), the bowl holds no water, only a stain and a leaf, and
    // the robin has gone elsewhere.
    const dry = restOf(opts) === 'dry';
    const floor = dry ? palette.basinStain : palette.waterShallow;
    if (dry) s.surface(SURFACE.stone);
    s.levels(
      () => s.cylinder(0, 0, 0.12, 0.12, 0.3, 0.305, floor, 10),
      () => {
        for (let i = 0; i < 8; i++) {
          const a0 = (i / 8) * Math.PI * 2;
          const a1 = ((i + 1) / 8) * Math.PI * 2;
          s.tri(
            [0, 0.31, 0],
            [Math.cos(a0) * 0.14, 0.31, Math.sin(a0) * 0.14],
            [Math.cos(a1) * 0.14, 0.31, Math.sin(a1) * 0.14],
            floor,
            [0, 1, 0],
          );
        }
      },
    );
    if (dry) {
      s.nearOnly(() => {
        s.cylinder(0, 0, 0.095, 0.095, 0.304, 0.307, palette.basinDry, 10);
        s.surface(SURFACE.plain);
        s.blob(0.03, 0.308, -0.02, 0.022, 0.006, 0.015, 0xa8703a, 0);
      });
      s.surface(SURFACE.leaf);
      s.blob(-0.03, 0.03, 0.1, 0.05, 0.03, 0.04, shrub, 0);
      s.surface(SURFACE.plain);
      return s.build();
    }
    // A robin on the rim.
    s.levels(
      () => {
        s.blob(0.12, 0.34, 0.02, 0.025, 0.022, 0.03, 0x7a5a43, 0);
        s.blob(0.13, 0.335, 0.04, 0.016, 0.014, 0.012, palette.accentRed, 0);
        s.blob(0.12, 0.365, 0.045, 0.014, 0.014, 0.014, 0x6b4a33, 0);
      },
      () => farBox(s, 0.1, 0.31, 0.0, 0.14, 0.375, 0.06, 0x7a5a43),
    );
    s.surface(SURFACE.leaf);
    s.blob(-0.03, 0.03, 0.1, 0.05, 0.03, 0.04, shrub, 0);
    s.surface(SURFACE.plain);
    return s.build();
  },
};

/** Bench slats along an arc of `radius`, from angle a0 to a1 (radians, 0 is +z), back to the outside. */
function arcBench(
  s: ShapeBuilder,
  radius: number,
  a0: number,
  a1: number,
  wood: number,
  backInside: boolean,
): void {
  const seg = Math.max(3, Math.round(((a1 - a0) * radius) / 0.12));
  for (let i = 0; i < seg; i++) {
    const t0 = a0 + ((a1 - a0) * i) / seg;
    const t1 = a0 + ((a1 - a0) * (i + 1)) / seg;
    const p = (a: number, r: number, y: number): [number, number, number] => [
      Math.sin(a) * r,
      y,
      Math.cos(a) * r,
    ];
    const r0 = radius - 0.06;
    const r1 = radius + 0.06;
    s.quad(p(t0, r0, 0.13), p(t1, r0, 0.13), p(t1, r1, 0.13), p(t0, r1, 0.13), wood, [0, 1, 0]);
    s.quad(
      p(t0, r0, 0.11),
      p(t1, r0, 0.11),
      p(t1, r1, 0.11),
      p(t0, r1, 0.11),
      vary(wood, () => 0.2, 1),
      [0, -1, 0],
    );
    const rb = backInside ? r0 - 0.005 : r1 + 0.005;
    s.quad(
      p(t0, rb, 0.16),
      p(t1, rb, 0.16),
      p(t1, rb, 0.25),
      p(t0, rb, 0.25),
      wood,
      backInside ? [-Math.sin(t0), 0, -Math.cos(t0)] : [Math.sin(t0), 0, Math.cos(t0)],
    );
    s.quad(
      p(t0, rb, 0.16),
      p(t1, rb, 0.16),
      p(t1, rb, 0.25),
      p(t0, rb, 0.25),
      wood,
      backInside ? [Math.sin(t0), 0, Math.cos(t0)] : [-Math.sin(t0), 0, -Math.cos(t0)],
    );
  }
  for (let i = 0; i <= seg; i += Math.max(1, Math.floor(seg / 3))) {
    const a = a0 + ((a1 - a0) * i) / seg;
    const x = Math.sin(a) * radius;
    const z = Math.cos(a) * radius;
    s.box(x - 0.02, 0, z - 0.02, x + 0.02, 0.12, z + 0.02, palette.timber);
    const rb = backInside ? radius - 0.06 : radius + 0.06;
    beam(
      s,
      [Math.sin(a) * rb, 0.11, Math.cos(a) * rb],
      [Math.sin(a) * rb, 0.26, Math.cos(a) * rb],
      0.012,
      palette.timber,
    );
  }
}

export const curvedBench: Kit = {
  id: 'curved-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 32);
    const s = new ShapeBuilder();
    // A gentle crescent: seat faces -z (toward the arc's center), back to +z.
    arcBench(s, 0.32, -0.75, 0.75, vary(palette.wood, rnd, 0.6), false);
    const g = s.build();
    return g.translate(0, 0, -0.18);
  },
};

export const ringBench: Kit = {
  id: 'ring-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 33);
    const s = new ShapeBuilder();
    // A full ring with its back to the middle, made to sit around a tree trunk.
    arcBench(s, 0.3, 0, Math.PI * 2, vary(palette.wood, rnd, 0.6), true);
    return s.build();
  },
};

export const hangingLantern: Kit = {
  id: 'hanging-lantern',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder();
    // A shepherd's crook post with a lantern on a short chain.
    s.cylinder(0, 0, 0.05, 0.045, 0, 0.04, palette.stone, 8);
    beam(s, [0, 0, 0], [0, 0.62, 0], 0.016, palette.metal);
    beam(s, [0, 0.62, 0], [0.06, 0.68, 0], 0.012, palette.metal);
    beam(s, [0.06, 0.68, 0], [0.14, 0.66, 0], 0.012, palette.metal);
    beam(s, [0.14, 0.66, 0], [0.14, 0.58, 0], 0.004, palette.metal);
    s.box(0.1, 0.565, -0.04, 0.18, 0.58, 0.04, palette.metal);
    // Lit every night, unlit for the client to light (`flame: 'off'`), or resting unlit.
    lampGlass(s, 0.108, 0.48, -0.032, 0.172, 0.565, 0.032, opts, (b, ...a) => void b.box(...a));
    s.box(0.1, 0.47, -0.04, 0.18, 0.485, 0.04, palette.metal);
    s.blob(0.03, 0.04, 0.04, 0.05, 0.03, 0.04, palette.leaf, 0);
    s.blob(0.05, 0.06, 0.05, 0.02, 0.018, 0.02, palette.flowerC, 0);
    return s.build();
  },
  anchors: () => ({
    lights: [[0.14, 0.52, 0]],
    flames: [flameBox(0.108, 0.48, -0.032, 0.172, 0.565, 0.032)],
  }),
};

/** The old town lantern's glass box (the client lights it over the same box, `KitAnchors.flames`). */
const OLD_GLASS = { x: 0.17, h: 0.034, y0: 0.455, y1: 0.548 } as const;

/**
 * An old-fashioned lantern for a preserved quarter: an oak post with a carved head, a wrought iron
 * bracket with a scroll under it, and a horn lantern on a chain under a conical cap. Older and more
 * ornate than the hanging lantern, and plainly not gas. The far level keeps the post, head, bracket,
 * glass and cap.
 */
export const oldTownLanternKit: Kit = {
  id: 'old-town-lantern',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 35);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const oak = vary(palette.darkWood, rnd, 0.4);
    const iron = palette.metal;
    const { x, h, y0, y1 } = OLD_GLASS;
    s.surface(SURFACE.stone);
    s.levels(
      () => s.cylinder(0, 0, 0.062, 0.052, 0, 0.045, palette.stone, 8),
      () => farCylinder(s, 0, 0, 0.062, 0.052, 0, 0.045, palette.stone, 5),
    );
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        // A chamfered post: an eight-sided shaft on a square foot, and a carved head.
        s.rbox(-0.034, 0.045, -0.034, 0.034, 0.12, 0.034, oak, 0.012);
        s.cylinder(0, 0, 0.03, 0.027, 0.12, 0.66, oak, 8, Math.PI / 8);
        s.rbox(-0.037, 0.66, -0.037, 0.037, 0.69, 0.037, oak, 0.01);
        s.cylinder(0, 0, 0.022, 0.022, 0.69, 0.71, oak, 8);
        s.rbox(-0.043, 0.71, -0.043, 0.043, 0.732, 0.043, oak, 0.01);
        s.cylinder(0, 0, 0.042, 0, 0.732, 0.775, oak, 4, Math.PI / 4);
        s.blob(0, 0.782, 0, 0.014, 0.016, 0.014, oak, 0);
      },
      () => {
        farCylinder(s, 0, 0, 0.038, 0.029, 0.045, 0.69, oak, 4, Math.PI / 4, false);
        farBox(s, -0.043, 0.69, -0.043, 0.043, 0.732, 0.043, oak);
        farCylinder(s, 0, 0, 0.042, 0, 0.732, 0.797, oak, 4, Math.PI / 4);
      },
    );
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        beam(s, [0, 0.668, 0], [x + 0.012, 0.668, 0], 0.01, iron);
        // The scroll brace under the arm.
        beam(s, [0.02, 0.58, 0], [0.07, 0.62, 0], 0.007, iron);
        beam(s, [0.07, 0.62, 0], [0.11, 0.662, 0], 0.007, iron);
        beam(s, [0.07, 0.62, 0], [0.085, 0.612, 0], 0.005, iron);
        beam(s, [0.085, 0.612, 0], [0.078, 0.595, 0], 0.005, iron);
        beam(s, [x + 0.012, 0.668, 0], [x + 0.03, 0.652, 0], 0.006, iron);
        // The chain, the hood ring, the cap and the tray under the glass.
        beam(s, [x, 0.668, 0], [x, 0.632, 0], 0.004, iron);
        s.box(x - 0.012, 0.622, -0.012, x + 0.012, 0.636, 0.012, iron);
        s.cylinder(x, 0, 0.068, 0.012, y1 + 0.01, 0.628, iron, 6, Math.PI / 6);
        s.box(x - 0.043, y1, -0.043, x + 0.043, y1 + 0.012, 0.043, iron);
        s.box(x - 0.043, y0 - 0.012, -0.043, x + 0.043, y0, 0.043, iron);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            beam(s, [x + sx * 0.036, y0, sz * 0.036], [x + sx * 0.036, y1, sz * 0.036], 0.005, iron);
        s.blob(x, y0 - 0.022, 0, 0.012, 0.014, 0.012, palette.mustard, 0);
      },
      () => {
        farBox(s, 0, 0.658, -0.01, x + 0.02, 0.678, 0.01, iron, 'bk');
        farCylinder(s, x, 0, 0.068, 0.012, y1, 0.636, iron, 6, Math.PI / 6);
        farBox(s, x - 0.043, y0 - 0.03, -0.043, x + 0.043, y0, 0.043, iron, 't');
      },
    );
    s.surface(SURFACE.plain);
    // Lit every night, unlit for the client to light (`flame: 'off'`), or resting unlit.
    lampGlass(s, x - h, y0, -h, x + h, y1, h, opts, (b, ...a) => farBox(b, ...a, 'bt'));
    return s.build();
  },
  anchors: () => ({
    lights: [[OLD_GLASS.x, (OLD_GLASS.y0 + OLD_GLASS.y1) / 2, 0]],
    flames: [
      flameBox(
        OLD_GLASS.x - OLD_GLASS.h,
        OLD_GLASS.y0,
        -OLD_GLASS.h,
        OLD_GLASS.x + OLD_GLASS.h,
        OLD_GLASS.y1,
        OLD_GLASS.h,
      ),
    ],
  }),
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

export const mooringPost: Kit = {
  id: 'mooring-post',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 35);
    const s = new ShapeBuilder();
    s.cylinder(0, 0, 0.07, 0.06, 0, 0.42, vary(palette.darkWood, rnd, 0.6), 8);
    s.cylinder(0, 0, 0.065, 0.065, 0.42, 0.45, palette.metal, 8);
    // A coil of rope around the post and a line trailing off.
    for (const y of [0.22, 0.25]) s.cylinder(0, 0, 0.078, 0.078, y, y + 0.025, 0xbfa27a, 8);
    beam(s, [0.07, 0.235, 0], [0.32, 0.03, 0.06], 0.008, 0xbfa27a);
    s.blob(-0.05, 0.03, 0.06, 0.04, 0.03, 0.04, vary(0x5f7f5a, rnd), 0);
    return s.build();
  },
};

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

export const gardenGate: Kit = {
  id: 'garden-gate',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 44);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A low picket gate hinged on the left post, standing a little ajar toward +z, under a hooped
    // rose arch. The arch is what tells it from a length of fence.
    const post = vary(palette.darkWood, rnd, 0.5);
    const paint = vary(palette.plasterSage, rnd, 0.4);
    const hoop = vary(palette.wood, rnd, 0.4);
    const green = vary(palette.leaf, rnd, 0.8);
    const roses = [palette.flowerA, palette.blossom, palette.flowerGeranium];
    const R = 0.25;
    const spring = 0.29;
    // Where the gate leaf is: from the hinge along a line swung 0.45 radians out.
    const ca = Math.cos(0.45);
    const sa = Math.sin(0.45);
    const leaf = (d: number, y: number): V3 => [-0.21 + ca * d, y, sa * d];
    const W = 0.4;
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        for (const x of [-R, R]) {
          s.box(x - 0.03, 0, -0.045, x + 0.03, spring, 0.045, post);
          s.cylinder(x, 0, 0.042, 0, spring, spring + 0.04, post, 4, Math.PI / 4);
        }
      },
      () => {
        for (const x of [-R, R]) farBox(s, x - 0.03, 0, -0.045, x + 0.03, spring + 0.02, 0.045, post);
      },
    );
    // The arch: two thin hoops with rungs between.
    const at = (i: number, n: number, z: number): V3 => {
      const a = Math.PI * (i / n);
      return [-Math.cos(a) * R, spring + Math.sin(a) * R, z];
    };
    const band = (n: number, z0: number, z1: number, thick: number): void => {
      for (let i = 0; i < n; i++) {
        const a = at(i, n, z0);
        const b = at(i + 1, n, z0);
        const mx = (a[0] + b[0]) / 2;
        const my = (a[1] + b[1]) / 2 - spring;
        const ai: V3 = [a[0] * (1 - thick / R), spring + (a[1] - spring) * (1 - thick / R), z0];
        const bi: V3 = [b[0] * (1 - thick / R), spring + (b[1] - spring) * (1 - thick / R), z0];
        const far = (p: V3): V3 => [p[0], p[1], z1];
        s.quad(a, b, far(b), far(a), hoop, [mx, my, 0]);
        s.quad(ai, bi, b, a, hoop, [0, 0, z0 - z1]);
        s.quad(far(ai), far(bi), far(b), far(a), hoop, [0, 0, z1 - z0]);
      }
    };
    s.levels(
      () => {
        band(6, -0.04, -0.02, 0.03);
        band(6, 0.02, 0.04, 0.03);
        for (const i of [1, 3, 5]) beam(s, at(i, 6, -0.03), at(i, 6, 0.03), 0.006, hoop);
      },
      () => band(5, -0.03, 0.03, 0.03),
    );
    s.surface(SURFACE.paintedWood);
    s.levels(
      () => {
        beam(s, leaf(0, 0.08), leaf(W, 0.08), 0.012, paint);
        beam(s, leaf(0, 0.2), leaf(W, 0.2), 0.012, paint);
        for (let i = 0; i < 5; i++) {
          const d = 0.02 + (i * (W - 0.04)) / 4;
          const h = 0.22 + Math.abs(i - 2) * 0.03;
          beam(s, leaf(d, 0.03), leaf(d, h), 0.016, paint);
        }
      },
      () => {
        const n: V3 = [-sa, 0, ca];
        s.quad(leaf(0, 0.04), leaf(W, 0.04), leaf(W, 0.24), leaf(0, 0.24), paint, n);
        s.quad(leaf(0, 0.04), leaf(W, 0.04), leaf(W, 0.24), leaf(0, 0.24), paint, [sa, 0, -ca]);
      },
    );
    // Climbing roses: leaf clumps on the hoop with blooms on them, thickest up the left side.
    const spots = [0.6, 1.8, 3.1, 4.3, 5.4];
    for (let k = 0; k < spots.length; k++) {
      const p = at(spots[k]!, 6, 0);
      s.surface(SURFACE.leaf);
      s.levels(
        () => s.blob(p[0], p[1], p[2], 0.06, 0.045, 0.06, green, 0),
        () => (k % 2 === 0 ? s.blob(p[0], p[1], p[2], 0.085, 0.06, 0.065, green, 0) : undefined),
      );
      s.surface(SURFACE.flowers);
      s.nearOnly(() => {
        for (const side of [-1, 1])
          bud(
            s,
            p[0] + (rnd() - 0.5) * 0.05,
            p[1] + rnd() * 0.035,
            side * (0.045 + rnd() * 0.012),
            0.027,
            roses[(k + (side > 0 ? 1 : 0)) % 3]!,
          );
      });
    }
    s.surface(SURFACE.flowers);
    s.levels(
      () => {
        s.surface(SURFACE.leaf);
        s.blob(-R, 0.05, 0.05, 0.05, 0.05, 0.035, green, 0);
        s.surface(SURFACE.flowers);
        bud(s, -R, 0.1, 0.07, 0.022, roses[0]!);
      },
      () => {
        for (const i of [1.8, 3.1, 4.3]) {
          const p = at(i, 6, 0);
          farBox(s, p[0] - 0.025, p[1] + 0.01, -0.07, p[0] + 0.025, p[1] + 0.06, 0.07, roses[0]!);
        }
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

/**
 * How deep the rowing boat sits when it floats: its waterline is this far above the keel, which is
 * at y = 0 in the kit. A client that draws it on water lifts it to the surface less this much.
 */
export const ROWING_BOAT_DRAFT = 0.045;

export const rowingBoat: Kit = {
  id: 'rowing-boat',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 46);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A small clinker-built boat, bow toward +x: a white lower strake and a red sheer strake, a
    // flat transom, two thwarts, a pair of oars shipped across them and the painter coiled forward.
    const white = vary(palette.white, rnd, 0.3);
    const sheer = vary(rnd() < 0.5 ? palette.accentRed : palette.navy, rnd, 0.3);
    const wood = vary(palette.wood, rnd, 0.5);
    const oar = vary(palette.plasterButter, rnd, 0.3);
    const rope = 0xcdb27c;
    // Stations from stern to bow: x, half width at the gunwale, keel height and gunwale height.
    const near: readonly (readonly [number, number, number, number])[] = [
      [-0.3, 0.1, 0.012, 0.13],
      [-0.16, 0.128, 0, 0.115],
      [0, 0.135, 0, 0.11],
      [0.14, 0.115, 0.004, 0.118],
      [0.24, 0.07, 0.016, 0.135],
      [0.31, 0, 0.05, 0.16],
    ];
    const coarse = [near[0]!, near[2]!, near[4]!, near[5]!];
    /** The point at a station on one side: `k` 0 at the keel, 1 at the lap, 2 at the gunwale. */
    const at = (q: readonly [number, number, number, number], side: number, k: number): V3 => {
      const [x, w, keel, top] = q;
      if (k === 0) return [x, keel, side * w * 0.45];
      if (k === 1) return [x, keel + (top - keel) * 0.55, side * w * 0.92];
      return [x, top, side * w];
    };
    const hull = (stations: typeof near, inside: boolean): void => {
      for (let i = 0; i < stations.length - 1; i++) {
        const a = stations[i]!;
        const b = stations[i + 1]!;
        for (const side of [-1, 1]) {
          s.surface(SURFACE.paintedWood);
          s.quad(at(a, side, 0), at(b, side, 0), at(b, side, 1), at(a, side, 1), white, [0, -0.3, side]);
          s.quad(at(a, side, 1), at(b, side, 1), at(b, side, 2), at(a, side, 2), sheer, [0, -0.1, side]);
          if (!inside) continue;
          s.surface(SURFACE.woodGrain);
          const inset = (p: V3): V3 => [p[0], p[1] + 0.004, p[2] * 0.93];
          s.quad(
            inset(at(a, side, 0)),
            inset(at(b, side, 0)),
            inset(at(b, side, 2)),
            inset(at(a, side, 2)),
            wood,
            [0, 0.6, -side],
          );
        }
        s.surface(SURFACE.woodGrain);
        s.quad(at(a, -1, 0), at(b, -1, 0), at(b, 1, 0), at(a, 1, 0), mixHex(wood, 0x000000, 0.15), [0, 1, 0]);
      }
      // The transom, seen from both sides.
      const t = stations[0]!;
      for (const [k0, k1, hex] of [
        [0, 1, white],
        [1, 2, sheer],
      ] as const) {
        s.surface(SURFACE.paintedWood);
        s.quad(at(t, -1, k0), at(t, 1, k0), at(t, 1, k1), at(t, -1, k1), hex, [-1, 0, 0]);
        s.surface(SURFACE.woodGrain);
        s.quad(at(t, -1, k0), at(t, 1, k0), at(t, 1, k1), at(t, -1, k1), wood, [1, 0, 0]);
      }
    };
    s.levels(
      () => hull(near, true),
      () => hull(coarse, true),
    );
    // The gunwale rail and the lap line along the hull.
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        for (let i = 0; i < near.length - 1; i++)
          for (const side of [-1, 1]) {
            beam(s, at(near[i]!, side, 2), at(near[i + 1]!, side, 2), 0.009, palette.timber);
            const out = (p: V3): V3 => [p[0], p[1], p[2] + side * 0.002];
            const down = (p: V3): V3 => [p[0], p[1] - 0.009, p[2]];
            const p = out(at(near[i]!, side, 1));
            const q = out(at(near[i + 1]!, side, 1));
            s.quad(p, q, down(q), down(p), palette.foundation, [0, 0, side]);
          }
      },
      () => undefined,
    );
    // Two thwarts, the oars across them and the coiled painter.
    s.levels(
      () => {
        for (const x of [-0.12, 0.08])
          s.box(x - 0.025, 0.08, -0.12, x + 0.025, 0.095, 0.12, mixHex(wood, 0xffffff, 0.12));
      },
      () => {
        for (const x of [-0.12, 0.08])
          farBox(s, x - 0.025, 0.08, -0.115, x + 0.025, 0.095, 0.115, mixHex(wood, 0xffffff, 0.12));
      },
    );
    s.levels(
      () => {
        for (const side of [-1, 1]) {
          const z = side * 0.055;
          beam(s, [-0.22, 0.105, z], [0.15, 0.112, side * 0.04], 0.008, oar);
          s.quad(
            [-0.27, 0.106, z - 0.022],
            [-0.18, 0.106, z - 0.014],
            [-0.18, 0.106, z + 0.014],
            [-0.27, 0.106, z + 0.022],
            oar,
            [0, 1, 0],
          );
        }
      },
      () => {
        for (const side of [-1, 1])
          farBox(s, -0.27, 0.098, side * 0.05 - 0.012, 0.15, 0.112, side * 0.05 + 0.012, oar);
      },
    );
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2;
        const a1 = ((i + 1) / 8) * Math.PI * 2;
        const p = (a: number, r: number): V3 => [0.19 + Math.cos(a) * r, 0.04, Math.sin(a) * r];
        s.quad(p(a0, 0.022), p(a1, 0.022), p(a1, 0.045), p(a0, 0.045), rope, [0, 1, 0]);
      }
      beam(s, [0.215, 0.045, 0], [0.3, 0.158, 0], 0.005, rope);
    });
    s.surface(SURFACE.plain);
    return s.build();
  },
};

/** Each deck chair's middle, its turn (positive turns the front toward -x) and its canvas. */
const DECK_CHAIRS: readonly { x: number; turn: number; canvas: number }[] = [
  { x: -0.11, turn: -0.14, canvas: palette.accentRed },
  { x: 0.11, turn: 0.14, canvas: palette.teal },
];

export const deckChairs: Kit = {
  id: 'deck-chairs',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 47);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // Two folding deck chairs side by side, backs toward +z, turned a little toward each other:
    // crossed timber frames with striped canvas slung between.
    const wood = vary(palette.wood, rnd, 0.5);
    const cream = palette.plasterCream;
    for (const chair of DECK_CHAIRS) {
      const c = Math.cos(chair.turn);
      const n = Math.sin(chair.turn);
      // u runs across the chair, v from front to back.
      const P = (u: number, y: number, v: number): V3 => [chair.x + u * c + v * n, y, v * c - u * n];
      const canvas = vary(chair.canvas, rnd, 0.3);
      // The sling: front rail, the sag where one sits, the top of the back.
      const sling: readonly (readonly [number, number])[] = [
        [-0.08, 0.125],
        [-0.02, 0.09],
        [0.04, 0.095],
        [0.13, 0.28],
      ];
      const cloth = (u0: number, u1: number, i: number, j: number, hex: number): void => {
        const [v0, y0] = sling[i]!;
        const [v1, y1] = sling[j]!;
        const q = [P(u0, y0, v0), P(u1, y0, v0), P(u1, y1, v1), P(u0, y1, v1)] as const;
        const up: V3 = [-(y1 - y0) * n, v1 - v0, -(y1 - y0) * c];
        s.quad(q[0], q[1], q[2], q[3], hex, up);
        s.quad(q[0], q[1], q[2], q[3], hex, [-up[0], -up[1], -up[2]]);
      };
      s.surface(SURFACE.cloth);
      const W = 0.07;
      s.levels(
        () => {
          for (let k = 0; k < 5; k++)
            for (let i = 0; i < 3; i++)
              cloth(-W + (k * 2 * W) / 5, -W + ((k + 1) * 2 * W) / 5, i, i + 1, k % 2 ? cream : canvas);
        },
        () => {
          for (const [u0, u1, hex] of [
            [-W, -0.02, canvas],
            [-0.02, 0.02, cream],
            [0.02, W, canvas],
          ] as const) {
            cloth(u0, u1, 0, 1, hex);
            cloth(u0, u1, 1, 3, hex);
          }
        },
      );
      s.surface(SURFACE.woodGrain);
      for (const u of [-W - 0.008, W + 0.008]) {
        s.levels(
          () => {
            // The crossed legs, the arm and the arm's support.
            beam(s, P(u, 0.01, -0.09), P(u, 0.285, 0.13), 0.01, wood);
            beam(s, P(u, 0.01, 0.11), P(u, 0.13, -0.085), 0.01, wood);
            beam(s, P(u, 0.165, -0.06), P(u, 0.165, 0.075), 0.009, wood);
          },
          () => {
            const t = 0.011;
            for (const [a, b] of [
              [P(u, 0.01, -0.09), P(u, 0.285, 0.13)],
              [P(u, 0.01, 0.11), P(u, 0.13, -0.085)],
            ] as const) {
              const lift = (p: V3): V3 => [p[0], p[1] + t * 2, p[2]];
              for (const side of [-1, 1]) s.quad(a, b, lift(b), lift(a), wood, [side * c, 0, -side * n]);
            }
          },
        );
      }
      s.levels(
        () => {
          for (const [v, y] of [sling[0]!, sling[3]!])
            beam(s, P(-W - 0.01, y, v), P(W + 0.01, y, v), 0.008, wood);
        },
        () => undefined,
      );
    }
    s.surface(SURFACE.plain);
    return s.build();
  },
};

export const owlBox: Kit = {
  id: 'owl-box',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 48);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A deep timber box on a rough pole: a big round hole facing +z, a perch under it, a sloped
    // lid with an overhang, and two pale eyes if you look.
    const bark = vary(palette.bark, rnd, 0.6);
    const box = vary(palette.wood, rnd, 0.6);
    const lid = vary(palette.darkWood, rnd, 0.5);
    const rim = mixHex(box, 0xffffff, 0.18);
    const dark = 0x241a14;
    const eye = 0xf2d98a;
    s.surface(SURFACE.timber);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.045, 0.032, 0, 0.53, bark, 7, rnd());
        beam(s, [0.02, 0.24, 0], [0.085, 0.3, 0.01], 0.01, bark);
        beam(s, [-0.02, 0.38, 0], [-0.075, 0.415, -0.01], 0.009, bark);
      },
      () => farCylinder(s, 0, 0, 0.045, 0.032, 0, 0.53, bark, 4, 0, false),
    );
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => s.box(-0.105, 0.5, -0.095, 0.105, 0.75, 0.095, box),
      () => farBox(s, -0.105, 0.5, -0.095, 0.105, 0.75, 0.095, box),
    );
    // The lid: a slab, higher at the back, overhanging the front.
    const back = (y: number, x: number): V3 => [x, y + 0.045, -0.125];
    const front = (y: number, x: number): V3 => [x, y, 0.15];
    const X = 0.135;
    const lo = 0.745;
    const hi = 0.775;
    s.surface(SURFACE.timber);
    s.quad(back(hi, -X), back(hi, X), front(hi, X), front(hi, -X), lid, [0, 1, 0.15]);
    s.quad(back(lo, -X), back(lo, X), front(lo, X), front(lo, -X), lid, [0, -1, -0.15]);
    s.quad(front(lo, -X), front(lo, X), front(hi, X), front(hi, -X), lid, [0, 0, 1]);
    s.quad(back(lo, -X), back(lo, X), back(hi, X), back(hi, -X), lid, [0, 0, -1]);
    for (const x of [-X, X])
      s.quad(back(lo, x), front(lo, x), front(hi, x), back(hi, x), lid, [x > 0 ? 1 : -1, 0, 0]);
    // The hole, its rim and the eyes in it.
    s.surface(SURFACE.plain);
    const CY = 0.648;
    const ring = (r: number, a: number, z: number): V3 => [Math.cos(a) * r, CY + Math.sin(a) * r, z];
    const disc = (r: number, z: number, hex: number, seg: number): void => {
      for (let i = 0; i < seg; i++)
        s.tri(
          [0, CY, z],
          ring(r, (i / seg) * Math.PI * 2, z),
          ring(r, ((i + 1) / seg) * Math.PI * 2, z),
          hex,
          [0, 0, 1],
        );
    };
    s.levels(
      () => {
        disc(0.066, 0.0965, rim, 10);
        disc(0.052, 0.098, dark, 10);
        for (const x of [-0.018, 0.018])
          s.quad(
            [x - 0.007, CY, 0.0995],
            [x, CY - 0.007, 0.0995],
            [x + 0.007, CY, 0.0995],
            [x, CY + 0.007, 0.0995],
            eye,
            [0, 0, 1],
          );
      },
      () => disc(0.06, 0.097, dark, 6),
    );
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        beam(s, [0, 0.555, 0.09], [0, 0.555, 0.17], 0.01, lid);
        s.box(-0.07, 0.482, -0.07, 0.07, 0.5, 0.07, lid);
      },
      () => undefined,
    );
    // A tuft of grass and a creeper at the foot.
    s.surface(SURFACE.leaf);
    s.nearOnly(() => {
      s.blob(0.04, 0.036, 0.03, 0.055, 0.035, 0.05, vary(palette.leaf, rnd, 0.8), 0);
      s.blob(-0.035, 0.031, -0.03, 0.045, 0.03, 0.045, vary(palette.leaf, rnd, 0.8), 0);
    });
    s.surface(SURFACE.plain);
    return s.build();
  },
};
