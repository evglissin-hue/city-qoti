// Garden and street decor added in I1 (Pattern Book pieces and friends): a birdbath, curved and ring
// benches, a hanging lantern on a crook, a mooring post, a garden gate, a rowing boat. (What is planted
// is in planted.ts.) Centered on the origin; linear pieces run along +x from -0.5 to 0.5.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { flameBox, lampGlass, restOf } from './lamplight';
import { bud } from './planted';
import type { Kit } from './types';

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
