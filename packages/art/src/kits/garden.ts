// Garden and street decor added in I1 (Pattern Book pieces and friends): a birdbath, curved and ring
// benches, a hanging lantern on a crook, a herb planter, a mooring post, a planter wall and a
// wildflower verge. Centered on the origin; linear pieces run along +x from -0.5 to 0.5.
import { mixHex, seeded, ShapeBuilder, vary } from '../geometry';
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
