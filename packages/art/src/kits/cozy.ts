// P5H: the cozy set (content/cozyDecor.ts). Three pieces open from the first day (a bird table, a log
// seat, a wishing well) and sixteen earned ones, in the Painted Miniature's house style (decor.ts):
// small chunky primitives with rounded edges, warm paint and a little life on each (a bird, a duck,
// a book left open), centered on the origin, a tile across at most, under 400 triangles. Small
// touches are near-only, so a piece far off is its shape and its colors.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam, cylX, panel } from '../shapes';
import { SURFACE } from '../surface';
import { FLOWERS } from './style';
import type { Kit, KitBuildOptions } from './types';

const builder = (opts?: KitBuildOptions): ShapeBuilder => new ShapeBuilder(opts?.lod ?? 'high');
const pick = <T>(list: readonly T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)]!;

/** A plump little bird (body, head, beak), facing +x, sat with its feet at y. */
function bird(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  body: number,
  k = 1,
  beak: number = palette.mustard,
): void {
  s.blob(x, y + 0.02 * k, z, 0.028 * k, 0.02 * k, 0.02 * k, body, 0);
  s.blob(x + 0.022 * k, y + 0.038 * k, z, 0.014 * k, 0.014 * k, 0.014 * k, body, 0);
  s.box(x + 0.034 * k, y + 0.034 * k, z - 0.003, x + 0.044 * k, y + 0.04 * k, z + 0.003, beak);
}

/** A few blooms in a ring of tufts at the foot of something (near-only). */
function footFlowers(s: ShapeBuilder, rnd: () => number, r: number, n: number, y = 0.02): void {
  s.nearOnly(() => {
    s.surface(SURFACE.flowers);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.6;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      s.blob(x, y, z, 0.03, 0.02, 0.03, vary(palette.leaf, rnd, 0.4), 0);
      s.blob(x, y + 0.025, z, 0.016, 0.014, 0.016, pick(FLOWERS, rnd), 0);
    }
    s.surface(SURFACE.plain);
  });
}

// --- Open from the first day ------------------------------------------------------------------

export const birdTable: Kit = {
  id: 'bird-table',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 501);
    const s = builder(opts);
    const wood = vary(palette.wood, rnd, 0.5);
    // A post on crossed feet, a tray with a lip, a little pitched roof on four corner sticks, seed
    // on the tray and a robin come for it.
    s.surface(SURFACE.woodGrain);
    s.box(-0.09, 0, -0.015, 0.09, 0.03, 0.015, palette.darkWood);
    s.box(-0.015, 0, -0.09, 0.015, 0.03, 0.09, palette.darkWood);
    s.cylinder(0, 0, 0.022, 0.018, 0.03, 0.42, wood, 6);
    s.rbox(-0.12, 0.42, -0.09, 0.12, 0.44, 0.09, wood, 0.008);
    s.nearOnly(() => {
      for (const z of [-0.09, 0.08]) s.box(-0.12, 0.44, z, 0.12, 0.455, z + 0.01, palette.darkWood);
      for (const x of [-0.12, 0.11]) s.box(x, 0.44, -0.09, x + 0.01, 0.455, 0.09, palette.darkWood);
    });
    for (const x of [-0.1, 0.1])
      for (const z of [-0.07, 0.07]) beam(s, [x, 0.44, z], [x, 0.56, z], 0.007, wood);
    s.surface(SURFACE.thatch);
    s.gable(-0.15, -0.12, 0.15, 0.12, 0.55, 0.64, vary(palette.roofThatch, rnd, 0.3), true);
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 6; i++)
        s.box(
          -0.06 + rnd() * 0.08,
          0.44,
          -0.05 + rnd() * 0.1,
          -0.05 + rnd() * 0.08,
          0.448,
          -0.04 + rnd() * 0.1,
          0xd8c08a,
        );
      bird(s, 0.03, 0.44, 0.02, 0x8a6a4a);
      s.blob(0.05, 0.465, 0.02, 0.012, 0.012, 0.014, palette.accentRed, 0);
    });
    return s.build();
  },
};

export const logSeat: Kit = {
  id: 'log-seat',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 503);
    const s = builder(opts);
    // A log split along its length, flat side up, on two chocks; a stump at one end with a cup on it
    // and a cluster of mushrooms at the other.
    const bark = vary(palette.bark, rnd, 0.4);
    const heart = vary(0xd9b98a, rnd, 0.3);
    s.surface(SURFACE.timber);
    for (const x of [-0.15, 0.15]) s.box(x - 0.03, 0, -0.05, x + 0.03, 0.05, 0.05, palette.darkWood);
    cylX(s, -0.21, 0.21, 0.1, 0, 0.065, bark, 7, heart);
    s.surface(SURFACE.woodGrain);
    s.box(-0.21, 0.13, -0.055, 0.21, 0.15, 0.055, heart);
    s.surface(SURFACE.timber);
    s.cylinder(0.3, 0.02, 0.06, 0.055, 0, 0.16, bark, 7);
    s.cylinder(0.3, 0.02, 0.052, 0.052, 0.16, 0.165, heart, 7);
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      s.cylinder(0.3, 0.02, 0.016, 0.014, 0.165, 0.2, palette.white, 6);
      for (let i = 0; i < 3; i++) {
        const x = -0.27 + i * 0.03;
        const z = 0.03 - i * 0.025;
        const h = 0.03 + rnd() * 0.03;
        s.cylinder(x, z, 0.007, 0.007, 0, h, 0xf1e6cc, 4);
        s.blob(x, h, z, 0.02, 0.012, 0.02, i === 1 ? palette.accentRed : 0xc98f52, 0);
      }
    });
    return s.build();
  },
};

export const wishingWell: Kit = {
  id: 'wishing-well',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 505);
    const s = builder(opts);
    // A round stone well head with dark water, two posts, a winch with a crank, a bucket on its rope
    // and a little tiled roof; flowers at its foot.
    s.surface(SURFACE.stone);
    s.cylinder(0, 0, 0.19, 0.18, 0, 0.18, vary(palette.stone, rnd, 0.3), 10);
    s.cylinder(0, 0, 0.2, 0.2, 0.18, 0.2, vary(mixHex(palette.stone, palette.white, 0.2), rnd, 0.3), 10);
    s.surface(SURFACE.plain);
    s.cylinder(0, 0, 0.15, 0.15, 0.17, 0.202, palette.waterDeep, 10);
    s.surface(SURFACE.woodGrain);
    const wood = vary(palette.wood, rnd, 0.4);
    for (const x of [-0.2, 0.2]) s.box(x - 0.018, 0.18, -0.018, x + 0.018, 0.5, 0.018, wood);
    cylX(s, -0.2, 0.2, 0.4, 0, 0.022, palette.darkWood, 6);
    s.nearOnly(() => {
      beam(s, [0.22, 0.4, 0], [0.26, 0.4, 0], 0.006, palette.metal);
      beam(s, [0.26, 0.4, 0], [0.26, 0.35, 0.03], 0.006, palette.metal);
      beam(s, [0, 0.39, 0], [0, 0.3, 0], 0.003, 0xbfa27a);
    });
    s.cylinder(0, 0, 0.035, 0.04, 0.25, 0.3, vary(palette.wood, rnd, 0.3), 6);
    s.surface(SURFACE.tile);
    s.gable(-0.26, -0.15, 0.26, 0.15, 0.48, 0.62, vary(palette.roofTerracotta, rnd, 0.3), true);
    s.surface(SURFACE.plain);
    footFlowers(s, rnd, 0.22, 4);
    return s.build();
  },
};

// --- Earned -----------------------------------------------------------------------------------

export const carvedHedgehog: Kit = {
  id: 'carved-hedgehog',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 507);
    const s = builder(opts);
    // The garden gnome's woodland cousin: a carved, painted hedgehog in a red toadstool cap, on a
    // mossy stone, looking pleased with himself.
    s.surface(SURFACE.stone);
    s.blob(0, 0.045, 0, 0.11, 0.035, 0.09, vary(palette.stone, rnd, 0.3), 0, rnd, 0.2, palette.roofMoss);
    s.surface(SURFACE.paintedWood);
    const face = 0xd8b48a;
    s.blob(-0.01, 0.1, 0, 0.08, 0.06, 0.065, vary(0x6b4a33, rnd, 0.2), 1, rnd, 0.15);
    s.blob(0.06, 0.09, 0, 0.04, 0.035, 0.035, face, 0);
    s.blob(0.1, 0.085, 0, 0.012, 0.01, 0.01, palette.ink, 0);
    s.nearOnly(() => {
      for (const z of [-0.018, 0.018]) s.blob(0.08, 0.105, z, 0.007, 0.008, 0.007, palette.ink, 0);
      // Spines: little dark tufts down the back.
      for (let i = 0; i < 5; i++)
        s.blob(-0.07 + i * 0.03, 0.15 - Math.abs(i - 2) * 0.008, 0, 0.012, 0.018, 0.04, 0x4a3324, 0);
    });
    s.cylinder(0.04, 0, 0.05, 0.035, 0.14, 0.17, palette.accentRed, 8);
    s.cylinder(0.04, 0, 0.035, 0, 0.17, 0.22, palette.accentRed, 8);
    s.nearOnly(() => {
      s.blob(0.05, 0.172, 0.03, 0.007, 0.005, 0.007, palette.white, 0);
      s.blob(0.03, 0.19, -0.02, 0.006, 0.005, 0.006, palette.white, 0);
    });
    s.surface(SURFACE.plain);
    // Drawn at figurine size, then grown to read at a garden's distance.
    s.scale(1.6);
    return s.build();
  },
};

export const dovecote: Kit = {
  id: 'dovecote',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 509);
    const s = builder(opts);
    // A whitewashed dovecote on a tall post: a square loft with round doors on each face, a landing
    // ledge all round, a pyramid roof with a ball finial, and a pair of doves at home.
    s.surface(SURFACE.woodGrain);
    s.box(-0.07, 0, -0.07, 0.07, 0.05, 0.07, palette.darkWood);
    s.cylinder(0, 0, 0.03, 0.025, 0.05, 0.66, vary(palette.wood, rnd, 0.4), 6);
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      beam(s, [dx * 0.02, 0.55, dz * 0.02], [dx * 0.1, 0.65, dz * 0.1], 0.008, palette.darkWood);
    s.surface(SURFACE.paintedWood);
    const white = vary(palette.plasterCream, rnd, 0.2);
    s.rbox(-0.11, 0.66, -0.11, 0.11, 0.86, 0.11, white, 0.012);
    s.box(-0.14, 0.7, -0.14, 0.14, 0.715, 0.14, palette.teal);
    s.nearOnly(() => {
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = dx * 0.112;
        const nz = dz * 0.112;
        const w = 0.028;
        s.box(
          nx - (dz ? w : 0.002),
          0.74,
          nz - (dx ? w : 0.002),
          nx + (dz ? w : 0.002),
          0.8,
          nz + (dx ? w : 0.002),
          palette.ink,
        );
      }
    });
    s.surface(SURFACE.tile);
    s.cylinder(0, 0, 0.18, 0, 0.86, 1.04, vary(palette.roofTerracotta, rnd, 0.3), 4, Math.PI / 4);
    s.surface(SURFACE.plain);
    s.blob(0, 1.055, 0, 0.018, 0.018, 0.018, palette.mustard, 0);
    s.nearOnly(() => {
      bird(s, 0.11, 0.715, 0.06, 0xf4f1ea, 1.1, 0xe0a080);
      bird(s, -0.05, 0.715, 0.125, 0xd9dde2, 1.1, 0xe0a080);
    });
    return s.build();
  },
};

export const duckPond: Kit = {
  id: 'duck-pond',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 511);
    const s = builder(opts);
    // A small round pond with a rim of mossy stones, lily pads (one in flower), a clump of reeds,
    // and two ducks out on it: a white one and a mallard.
    // P6D: the water is the water surface (it takes the light as the river does), clear at the rim
    // and deeper toward the middle.
    s.surface(SURFACE.water);
    s.cylinder(0, 0, 0.36, 0.36, 0, 0.03, vary(palette.waterShallow, rnd, 0.2), 12);
    s.cylinder(0.01, -0.01, 0.26, 0.26, 0.03, 0.0315, vary(palette.waterDeep, rnd, 0.15), 12);
    s.surface(SURFACE.stone);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.2;
      const r = 0.37 + rnd() * 0.02;
      const k = 0.045 + rnd() * 0.02;
      s.blob(
        Math.cos(a) * r,
        k * 0.75,
        Math.sin(a) * r,
        k,
        k * 0.6,
        k,
        vary(palette.stone, rnd, 0.4),
        0,
        rnd,
        0.2,
        rnd() < 0.4 ? palette.roofMoss : undefined,
      );
    }
    s.surface(SURFACE.leaf);
    s.nearOnly(() => {
      for (const [x, z] of [
        [-0.16, 0.12],
        [-0.22, 0.02],
        [0.12, -0.2],
      ] as const)
        s.cylinder(x, z, 0.045, 0.045, 0.03, 0.034, vary(palette.leaf, rnd, 0.3), 6);
      s.blob(-0.16, 0.045, 0.12, 0.014, 0.012, 0.014, palette.blossom, 0);
    });
    for (let i = 0; i < 6; i++) {
      const x = 0.24 + rnd() * 0.08;
      const z = 0.14 + rnd() * 0.1;
      beam(
        s,
        [x, 0, z],
        [x + (rnd() - 0.5) * 0.04, 0.2 + rnd() * 0.08, z],
        0.006,
        vary(palette.leaf, rnd, 0.4),
      );
    }
    s.surface(SURFACE.plain);
    const duck = (x: number, z: number, body: number, head: number, ry: number): void => {
      const c = Math.cos(ry);
      const sn = Math.sin(ry);
      const at = (dx: number): [number, number] => [x + c * dx, z + sn * dx];
      s.blob(
        x,
        0.055,
        z,
        0.05 * Math.abs(c) + 0.035 * Math.abs(sn),
        0.03,
        0.05 * Math.abs(sn) + 0.035 * Math.abs(c),
        body,
        0,
      );
      const [hx, hz] = at(0.04);
      s.blob(hx, 0.1, hz, 0.022, 0.022, 0.022, head, 0);
      const [bx, bz] = at(0.065);
      s.blob(bx, 0.095, bz, 0.014, 0.007, 0.01, palette.mustard, 0);
    };
    duck(-0.02, -0.04, palette.white, palette.white, 0.4);
    duck(0.14, 0.08, 0x8a7258, 0x2f6b4a, 2.6);
    // P5H: grown to the villagers' scale.
    s.scale(1.25);
    return s.build();
  },
};

export const foundersStatue: Kit = {
  id: 'founders-statue',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 513);
    const s = builder(opts);
    // Two founders carved in pale limestone on a stepped stone plinth: a tall hare with a walking stick,
    // pointing up the valley, and a badger with a rolled plan under one arm. A plaque on the front
    // and a ring of flowers left by somebody.
    s.surface(SURFACE.stone);
    const stone = vary(palette.stone, rnd, 0.2);
    s.rbox(-0.24, 0, -0.2, 0.24, 0.06, 0.2, mixHex(stone, palette.foundation, 0.3), 0.012);
    s.rbox(-0.18, 0.06, -0.14, 0.18, 0.3, 0.14, stone, 0.015);
    s.rbox(-0.2, 0.3, -0.16, 0.2, 0.33, 0.16, mixHex(stone, palette.white, 0.15), 0.01);
    s.surface(SURFACE.plain);
    s.box(-0.07, 0.13, 0.14, 0.07, 0.22, 0.146, mixHex(palette.metal, palette.mustard, 0.5));
    // Pale limestone, so the figures read against grass and stone alike.
    const bronze = vary(mixHex(palette.plasterCream, palette.stone, 0.35), rnd, 0.08);
    // The hare: a long coat, a head with two tall ears, an arm out pointing, a stick.
    s.cylinder(-0.06, 0, 0.065, 0.045, 0.33, 0.56, bronze, 8);
    s.blob(-0.06, 0.6, 0, 0.042, 0.045, 0.04, bronze, 1);
    for (const z of [-0.018, 0.018]) s.blob(-0.07, 0.69, z, 0.012, 0.055, 0.016, bronze, 0);
    beam(s, [-0.03, 0.52, 0.01], [0.1, 0.62, 0.05], 0.014, bronze);
    beam(s, [-0.11, 0.33, 0.04], [-0.1, 0.52, 0.04], 0.007, bronze);
    // The badger: shorter and broader, a roll of plans under its arm.
    s.cylinder(0.08, -0.02, 0.07, 0.055, 0.33, 0.5, bronze, 8);
    s.blob(0.08, 0.54, -0.02, 0.045, 0.04, 0.045, bronze, 1);
    s.nearOnly(() => {
      for (const z of [-0.025, 0.025]) s.blob(0.075, 0.575, -0.02 + z, 0.012, 0.012, 0.01, bronze, 0);
    });
    beam(s, [0.02, 0.45, -0.04], [0.13, 0.47, -0.08], 0.016, mixHex(bronze, palette.white, 0.15));
    footFlowers(s, rnd, 0.24, 6);
    return s.build();
  },
};

export const gardenBridge: Kit = {
  id: 'garden-bridge',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 515);
    const s = builder(opts);
    // A humped stone bridge over a garden rill: a smooth rounded deck, parapets along its top, square
    // end piers, stones along the rill's banks and a tuft or two of green.
    s.surface(SURFACE.plain);
    s.quad(
      [-0.08, 0.008, -0.42],
      [0.08, 0.008, -0.42],
      [0.08, 0.008, 0.42],
      [-0.08, 0.008, 0.42],
      palette.waterShallow,
      [0, 1, 0],
    );
    s.surface(SURFACE.stone);
    // The deck follows a smooth hump; each side is a flat face down to the arch over the rill, with a
    // parapet beam along the top. End piers square it off.
    const n = 8;
    const half = 0.38;
    const deck = (x: number): number => 0.06 + 0.12 * (1 - (x / half) * (x / half));
    const arch = (x: number): number => (Math.abs(x) < 0.16 ? 0.09 * (1 - (x / 0.16) * (x / 0.16)) : 0);
    const stone = vary(palette.stone, rnd, 0.2);
    const top = mixHex(stone, palette.white, 0.12);
    const zw = 0.1;
    for (let i = 0; i < n; i++) {
      const xa = -half + (i / n) * half * 2;
      const xb = -half + ((i + 1) / n) * half * 2;
      s.quad(
        [xa, deck(xa), -zw],
        [xb, deck(xb), -zw],
        [xb, deck(xb), zw],
        [xa, deck(xa), zw],
        top,
        [0, 1, 0],
      );
      const c = vary(stone, rnd, 0.25);
      s.quad(
        [xa, arch(xa), zw],
        [xb, arch(xb), zw],
        [xb, deck(xb) + 0.05, zw],
        [xa, deck(xa) + 0.05, zw],
        c,
        [0, 0, 1],
      );
      s.quad(
        [xa, arch(xa), -zw],
        [xa, deck(xa) + 0.05, -zw],
        [xb, deck(xb) + 0.05, -zw],
        [xb, arch(xb), -zw],
        c,
        [0, 0, -1],
      );
      if (arch(xa) > 0 || arch(xb) > 0)
        s.quad(
          [xa, arch(xa), -zw],
          [xb, arch(xb), -zw],
          [xb, arch(xb), zw],
          [xa, arch(xa), zw],
          mixHex(c, palette.ink, 0.3),
          [0, -1, 0],
        );
      for (const z of [-zw + 0.012, zw - 0.012])
        beam(s, [xa, deck(xa) + 0.05, z], [xb, deck(xb) + 0.05, z], 0.014, top);
    }
    for (const side of [-1, 1]) {
      s.rbox(
        side * half - 0.03,
        0,
        -zw - 0.015,
        side * half + 0.03,
        0.13,
        zw + 0.015,
        vary(stone, rnd, 0.2),
        0.01,
      );
      for (let i = 0; i < 3; i++)
        s.blob(
          side * (0.12 + rnd() * 0.1),
          0.022,
          (i - 1) * 0.28 + side * 0.05,
          0.03,
          0.018,
          0.03,
          vary(palette.stone, rnd, 0.4),
          0,
        );
    }
    s.surface(SURFACE.leaf);
    s.nearOnly(() => {
      for (const [x, z] of [
        [-0.14, 0.22],
        [0.16, -0.25],
      ] as const)
        s.blob(x, 0.03, z, 0.06, 0.03, 0.05, vary(palette.leaf, rnd, 0.3), 0);
    });
    s.surface(SURFACE.plain);
    return s.build();
  },
};

export const gazebo: Kit = {
  id: 'gazebo',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 517);
    const s = builder(opts);
    // An octagonal bandstand of a gazebo: a raised wooden floor and two steps, white posts with a low
    // rail, a teal roof that sweeps up to a gilt finial, and roses at two posts.
    const white = vary(palette.plasterCream, rnd, 0.15);
    const r = 0.42;
    s.surface(SURFACE.woodGrain);
    s.cylinder(0, 0, r + 0.03, r + 0.03, 0, 0.07, vary(palette.wood, rnd, 0.3), 8, Math.PI / 8);
    s.box(-0.1, 0, r - 0.02, 0.1, 0.035, r + 0.09, vary(palette.wood, rnd, 0.3));
    s.surface(SURFACE.paintedWood);
    const post = (i: number): [number, number] => {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    for (let i = 0; i < 8; i++) {
      const [x, z] = post(i);
      beam(s, [x, 0.07, z], [x, 0.58, z], 0.016, white);
      const [x2, z2] = post(i + 1);
      // The front bay (between posts 1 and 2, facing +z) stays open for the steps.
      if (i !== 1) beam(s, [x, 0.22, z], [x2, 0.22, z2], 0.01, white);
    }
    s.surface(SURFACE.slate);
    const roof = vary(palette.teal, rnd, 0.2);
    s.cylinder(0, 0, r + 0.1, r + 0.08, 0.57, 0.6, mixHex(roof, palette.white, 0.3), 8, Math.PI / 8);
    s.cylinder(0, 0, r + 0.08, 0.04, 0.6, 0.86, roof, 8, Math.PI / 8);
    s.surface(SURFACE.plain);
    s.cylinder(0, 0, 0.012, 0.012, 0.86, 0.92, palette.mustard, 6);
    s.blob(0, 0.94, 0, 0.022, 0.022, 0.022, palette.mustard, 0);
    s.nearOnly(() => {
      s.surface(SURFACE.flowers);
      for (const i of [3, 6]) {
        const [x, z] = post(i);
        s.blob(x * 1.04, 0.14, z * 1.04, 0.04, 0.08, 0.04, vary(palette.leaf, rnd, 0.3), 0);
        for (let k = 0; k < 3; k++)
          s.blob(x * 1.08, 0.08 + k * 0.05, z * 1.08, 0.014, 0.014, 0.014, palette.flowerA, 0);
      }
      s.surface(SURFACE.plain);
    });
    // P5H: grown to the villagers' scale (they sit and stand at it).
    s.scale(1.25);
    return s.build();
  },
};

export const hammock: Kit = {
  id: 'hammock',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 519);
    const s = builder(opts);
    // A striped canvas hammock slung between two stout posts, sagging just so, with a cushion at
    // one end and a book face down on it.
    const wood = vary(palette.wood, rnd, 0.4);
    s.surface(SURFACE.timber);
    for (const x of [-0.38, 0.38]) {
      s.cylinder(x, 0, 0.03, 0.026, 0, 0.46, wood, 6);
      s.cylinder(x, 0, 0.032, 0.032, 0.46, 0.47, palette.darkWood, 6);
    }
    s.surface(SURFACE.cloth);
    const n = 6;
    const x0 = -0.3;
    const x1 = 0.3;
    const sag = (t: number): number => 0.36 - 0.18 * (1 - (2 * t - 1) * (2 * t - 1));
    const stripes = [vary(palette.accentRed, rnd, 0.2), palette.plasterCream, vary(palette.navy, rnd, 0.2)];
    for (let i = 0; i < n; i++) {
      const ta = i / n;
      const tb = (i + 1) / n;
      const xa = x0 + (x1 - x0) * ta;
      const xb = x0 + (x1 - x0) * tb;
      const w = 0.1 * Math.min(1, 0.4 + 2 * Math.min(ta, 1 - tb) + 0.6);
      const ya = sag(ta);
      const yb = sag(tb);
      for (let k = 0; k < 3; k++) {
        const za = -w + (k / 3) * 2 * w;
        const zb = -w + ((k + 1) / 3) * 2 * w;
        const dip = (z: number): number => 0.03 * (1 - (z / w) * (z / w));
        panel(
          s,
          [xa, ya - dip(za), za],
          [xb, yb - dip(za), za],
          [xb, yb - dip(zb), zb],
          [xa, ya - dip(zb), zb],
          stripes[k]!,
        );
      }
    }
    s.surface(SURFACE.plain);
    for (const [x, xp] of [
      [x0, -0.38],
      [x1, 0.38],
    ] as const)
      for (const z of [-0.05, 0.05]) beam(s, [x, sag(x === x0 ? 0 : 1), z], [xp, 0.44, 0], 0.004, 0xbfa27a);
    s.nearOnly(() => {
      s.blob(-0.2, sag(0.17) + 0.01, 0, 0.05, 0.022, 0.07, palette.white, 0);
      s.box(0.05, sag(0.6) - 0.01, -0.03, 0.11, sag(0.6) + 0.005, 0.03, palette.teal);
    });
    return s.build();
  },
};

export const moonBench: Kit = {
  id: 'moon-bench',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 521);
    const s = builder(opts);
    // A bench for looking up from: its back a pale crescent moon, a brass star on its tip, the seat
    // painted midnight blue. The back faces +z, like the plain bench.
    s.surface(SURFACE.paintedWood);
    const night = vary(palette.navy, rnd, 0.2);
    for (const x of [-0.17, 0.14]) s.rbox(x, 0, -0.05, x + 0.03, 0.11, 0.06, night, 0.008);
    s.rbox(-0.19, 0.11, -0.06, 0.19, 0.13, 0.06, night, 0.008);
    const moon = vary(0xf0e2b0, rnd, 0.15);
    // The crescent: an outer arc of beams, thick in the middle and thin at the horns.
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI * 0.08 + (i / n) * Math.PI * 0.84;
      const a1 = Math.PI * 0.08 + ((i + 1) / n) * Math.PI * 0.84;
      const t = 0.012 + 0.02 * Math.sin((a0 + a1) / 2);
      beam(
        s,
        [-Math.cos(a0) * 0.18, 0.13 + Math.sin(a0) * 0.22, 0.05],
        [-Math.cos(a1) * 0.18, 0.13 + Math.sin(a1) * 0.22, 0.05],
        t,
        moon,
      );
    }
    s.nearOnly(() => {
      const tip: V3 = [Math.cos(Math.PI * 0.08) * 0.18, 0.13 + Math.sin(Math.PI * 0.08) * 0.22 + 0.04, 0.05];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
        const b = a + Math.PI / 5;
        s.tri(
          tip,
          [tip[0] + Math.cos(a) * 0.03, tip[1] + Math.sin(a) * 0.03, 0.05],
          [tip[0] + Math.cos(b) * 0.012, tip[1] + Math.sin(b) * 0.012, 0.05],
          palette.mustard,
          [0, 0, 1],
        );
        s.tri(
          tip,
          [tip[0] + Math.cos(b) * 0.012, tip[1] + Math.sin(b) * 0.012, 0.05],
          [tip[0] + Math.cos(a) * 0.03, tip[1] + Math.sin(a) * 0.03, 0.05],
          palette.mustard,
          [0, 0, -1],
        );
      }
    });
    s.surface(SURFACE.plain);
    return s.build();
  },
};

export const picnicBlanket: Kit = {
  id: 'picnic-blanket',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 523);
    const s = builder(opts);
    // A gingham blanket on the grass, a corner turned up; a wicker basket with its lid open, a pie
    // with a slice gone, a bottle of cordial and two cups.
    s.surface(SURFACE.cloth);
    const check = vary(palette.accentRed, rnd, 0.2);
    const n = 4;
    const w = 0.44;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        const x0 = -w / 2 + (i / n) * w;
        const x1 = -w / 2 + ((i + 1) / n) * w;
        const z0 = -w / 2 + (k / n) * w;
        const z1 = -w / 2 + ((k + 1) / n) * w;
        const lift = i === n - 1 && k === n - 1 ? 0.03 : 0.006;
        s.quad(
          [x0, 0.006, z0],
          [x1, 0.006, z0],
          [x1, lift, z1],
          [x0, 0.006, z1],
          (i + k) % 2 ? palette.white : check,
          [0, 1, 0],
        );
      }
    s.surface(SURFACE.thatch);
    const wicker = vary(0xc8a064, rnd, 0.2);
    s.rbox(-0.18, 0.006, -0.14, -0.04, 0.09, -0.04, wicker, 0.012);
    beam(s, [-0.17, 0.09, -0.09], [-0.11, 0.15, -0.09], 0.006, wicker);
    beam(s, [-0.11, 0.15, -0.09], [-0.05, 0.09, -0.09], 0.006, wicker);
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      s.cylinder(0.06, 0.06, 0.07, 0.07, 0.006, 0.014, palette.white, 8);
      s.cylinder(0.06, 0.06, 0.055, 0.05, 0.014, 0.04, 0xd09a5a, 8);
      s.cylinder(0.12, -0.1, 0.018, 0.016, 0.006, 0.09, vary(0x6fa36a, rnd, 0.2), 6);
      s.cylinder(0.12, -0.1, 0.007, 0.007, 0.09, 0.11, palette.darkWood, 4);
      for (const [x, z] of [
        [0.02, -0.13],
        [-0.02, 0.15],
      ] as const)
        s.cylinder(x, z, 0.016, 0.014, 0.006, 0.04, palette.white, 6);
    });
    // P5H: grown to the villagers' scale (they sit and stand at it).
    s.scale(1.3);
    return s.build();
  },
};

export const pumpkinPile: Kit = {
  id: 'pumpkin-pile',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 525);
    const s = builder(opts);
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

export const readingNook: Kit = {
  id: 'reading-nook',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 527);
    const s = builder(opts);
    // An open reading nook under a thatched roof on four posts, readable from any side: a cushioned
    // settle with a low back, a waist-high bookcase for one end wall with its books facing both ways,
    // a lamp hung from the ridge, a stack of books by the seat and one left open on the cushion.
    const wood = vary(palette.wood, rnd, 0.3);
    s.surface(SURFACE.woodGrain);
    for (const x of [-0.27, 0.27])
      for (const z of [-0.15, 0.15])
        s.box(x - 0.016, 0, z - 0.016, x + 0.016, 0.52, z + 0.016, palette.darkWood);
    s.box(-0.22, 0.1, -0.02, 0.12, 0.13, 0.13, wood);
    for (const x of [-0.22, 0.1]) s.box(x, 0, -0.01, x + 0.02, 0.1, 0.12, palette.darkWood);
    s.box(-0.22, 0.13, 0.11, 0.12, 0.3, 0.14, vary(wood, rnd, 0.3), 'b');
    s.surface(SURFACE.thatch);
    s.gable(-0.33, -0.21, 0.33, 0.21, 0.5, 0.66, vary(palette.roofThatch, rnd, 0.25), true);
    s.surface(SURFACE.cloth);
    s.box(-0.21, 0.13, -0.01, 0.11, 0.16, 0.11, vary(palette.teal, rnd, 0.2), 'b');
    s.surface(SURFACE.woodGrain);
    // The bookcase: the nook's +x end, two shelves, open to both sides.
    s.box(0.17, 0, -0.14, 0.25, 0.02, 0.14, palette.darkWood);
    s.box(0.17, 0.17, -0.14, 0.25, 0.185, 0.14, palette.darkWood);
    s.box(0.17, 0.34, -0.14, 0.25, 0.355, 0.14, palette.darkWood);
    s.surface(SURFACE.plain);
    const books = [
      palette.accentRed,
      palette.navy,
      palette.mustard,
      palette.teal,
      0x6f8a4a,
      palette.plasterRose,
    ];
    for (const y of [0.02, 0.185]) {
      s.levels(
        () => {
          let z = -0.13;
          while (z < 0.11) {
            const t = 0.03 + rnd() * 0.012;
            s.box(0.175, y, z, 0.245, y + 0.11 + rnd() * 0.03, z + t, pick(books, rnd));
            z += t + 0.004;
          }
        },
        () => s.box(0.175, y, -0.13, 0.245, y + 0.13, 0.13, palette.accentRed),
      );
    }
    s.nearOnly(() => {
      // The lamp under the ridge, a stack of books by the seat and one open on the cushion.
      beam(s, [0, 0.64, 0], [0, 0.52, 0], 0.003, palette.ink);
      s.box(-0.025, 0.46, -0.025, 0.025, 0.52, 0.025, palette.mustard);
      s.box(-0.03, 0.515, -0.03, 0.03, 0.53, 0.03, palette.darkWood);
      for (let i = 0; i < 3; i++)
        s.box(
          -0.04 - i * 0.004,
          i * 0.025,
          -0.13,
          0.04 + i * 0.004,
          (i + 1) * 0.025,
          -0.07,
          pick(books, rnd),
        );
      s.quad(
        [-0.12, 0.162, 0.02],
        [-0.04, 0.17, 0.02],
        [-0.04, 0.17, 0.08],
        [-0.12, 0.162, 0.08],
        palette.paper,
        [0, 1, 0],
      );
      s.quad(
        [-0.04, 0.17, 0.02],
        [0.04, 0.162, 0.02],
        [0.04, 0.162, 0.08],
        [-0.04, 0.17, 0.08],
        palette.paper,
        [0, 1, 0],
      );
    });
    // P5H: grown to the villagers' scale (they sit and stand at it).
    s.scale(1.2);
    return s.build();
  },
};

export const scarecrow: Kit = {
  id: 'scarecrow',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 529);
    const s = builder(opts);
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

export const skepStand: Kit = {
  id: 'skep-stand',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 531);
    const s = builder(opts);
    // A plank stand under a lean-to of shingles, two coiled straw skeps on it, a third on a stump
    // beside, lavender at the foot and a few bees about their business.
    const wood = vary(palette.wood, rnd, 0.3);
    s.surface(SURFACE.woodGrain);
    for (const x of [-0.2, 0.2]) {
      s.box(x - 0.015, 0, -0.08, x + 0.015, 0.16, -0.05, palette.darkWood);
      s.box(x - 0.015, 0, 0.06, x + 0.015, 0.4, 0.09, palette.darkWood);
    }
    s.rbox(-0.24, 0.16, -0.1, 0.24, 0.18, 0.1, wood, 0.008);
    s.surface(SURFACE.slate);
    s.quad(
      [-0.27, 0.36, -0.14],
      [0.27, 0.36, -0.14],
      [0.27, 0.42, 0.12],
      [-0.27, 0.42, 0.12],
      vary(palette.roofSlate, rnd, 0.2),
      [0, 1, -0.3],
    );
    s.quad(
      [-0.27, 0.355, -0.14],
      [-0.27, 0.415, 0.12],
      [0.27, 0.415, 0.12],
      [0.27, 0.355, -0.14],
      palette.darkWood,
      [0, -1, 0],
    );
    s.surface(SURFACE.thatch);
    const straw = vary(0xcf9f52, rnd, 0.15);
    const skep = (x: number, z: number): void => {
      for (let i = 0; i < 2; i++)
        s.cylinder(
          x,
          z,
          0.09 - i * 0.025,
          0.08 - i * 0.025,
          0.18 + i * 0.05,
          0.23 + i * 0.05,
          i ? straw : mixHex(straw, palette.darkWood, 0.15),
          7,
        );
      s.blob(x, 0.28, z, 0.05, 0.045, 0.05, straw, 0);
      s.box(x - 0.015, 0.18, z + 0.075, x + 0.015, 0.2, z + 0.085, palette.ink);
    };
    skep(-0.11, 0);
    skep(0.11, 0);
    s.surface(SURFACE.timber);
    s.cylinder(0.33, 0.12, 0.06, 0.055, 0, 0.1, palette.bark, 6);
    s.surface(SURFACE.plain);
    s.cylinder(0.33, 0.12, 0.03, 0.025, 0.1, 0.15, 0xd89a3a, 6);
    s.nearOnly(() => {
      s.surface(SURFACE.flowers);
      for (let i = 0; i < 4; i++) {
        const x = -0.2 + i * 0.13;
        beam(s, [x, 0.012, 0.16], [x + (rnd() - 0.5) * 0.03, 0.11, 0.16], 0.012, 0x9a86c8);
      }
      s.surface(SURFACE.plain);
      for (let i = 0; i < 4; i++)
        s.blob(
          -0.15 + rnd() * 0.3,
          0.3 + rnd() * 0.1,
          0.05 + rnd() * 0.12,
          0.007,
          0.006,
          0.007,
          palette.mustard,
          0,
        );
    });
    return s.build();
  },
};

export const sundial: Kit = {
  id: 'sundial',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 533);
    const s = builder(opts);
    // A stone pedestal on a square step, a round dial with a brass face and hour marks, and the
    // gnomon's triangle casting a shadow to tell the hour by.
    const stone = vary(palette.stone, rnd, 0.2);
    s.surface(SURFACE.stone);
    s.rbox(-0.11, 0, -0.11, 0.11, 0.05, 0.11, mixHex(stone, palette.foundation, 0.25), 0.01);
    s.cylinder(0, 0, 0.065, 0.05, 0.05, 0.27, stone, 8);
    s.cylinder(0, 0, 0.06, 0.07, 0.24, 0.28, stone, 8);
    s.cylinder(0, 0, 0.13, 0.13, 0.28, 0.31, mixHex(stone, palette.white, 0.12), 10);
    s.surface(SURFACE.plain);
    const brass = mixHex(palette.mustard, palette.metal, 0.35);
    s.cylinder(0, 0, 0.105, 0.105, 0.31, 0.314, brass, 10);
    s.tri([-0.08, 0.314, 0], [0.06, 0.314, 0], [-0.08, 0.41, 0], brass, [0, 0, 1]);
    s.tri([-0.08, 0.314, 0], [-0.08, 0.41, 0], [0.06, 0.314, 0], brass, [0, 0, -1]);
    s.nearOnly(() => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * 0.09;
        const z = Math.sin(a) * 0.09;
        s.box(x - 0.006, 0.314, z - 0.006, x + 0.006, 0.317, z + 0.006, palette.ink);
      }
    });
    footFlowers(s, rnd, 0.14, 4);
    return s.build();
  },
};

export const swingSeat: Kit = {
  id: 'swing-seat',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 535);
    const s = builder(opts);
    // A garden swing seat for two: an A-frame, a slatted bench with a back hung on chains, and a
    // striped canopy over the top; a cushion and a blanket over the arm.
    const frame = vary(palette.plasterCream, rnd, 0.15);
    s.surface(SURFACE.paintedWood);
    for (const x of [-0.3, 0.3]) {
      beam(s, [x, 0.014, -0.17], [x, 0.6, 0], 0.016, frame);
      beam(s, [x, 0.014, 0.17], [x, 0.6, 0], 0.016, frame);
    }
    beam(s, [-0.32, 0.6, 0], [0.32, 0.6, 0], 0.018, frame);
    const wood = vary(palette.wood, rnd, 0.3);
    s.surface(SURFACE.woodGrain);
    s.rbox(-0.2, 0.18, -0.07, 0.2, 0.2, 0.06, wood, 0.008);
    s.rbox(-0.2, 0.2, 0.05, 0.2, 0.36, 0.07, wood, 0.008);
    for (const x of [-0.2, 0.18]) s.rbox(x, 0.2, -0.07, x + 0.02, 0.27, 0.07, palette.darkWood, 0.006);
    s.surface(SURFACE.plain);
    for (const x of [-0.18, 0.18]) {
      beam(s, [x, 0.6, 0], [x, 0.27, -0.06], 0.004, palette.metal);
      beam(s, [x, 0.6, 0], [x, 0.36, 0.06], 0.004, palette.metal);
    }
    s.surface(SURFACE.awning);
    const stripes = [vary(palette.teal, rnd, 0.2), palette.white];
    for (let i = 0; i < 6; i++) {
      const x0 = -0.34 + (i / 6) * 0.68;
      const x1 = -0.34 + ((i + 1) / 6) * 0.68;
      panel(s, [x0, 0.6, -0.2], [x1, 0.6, -0.2], [x1, 0.68, 0], [x0, 0.68, 0], stripes[i % 2]!);
      panel(s, [x0, 0.68, 0], [x1, 0.68, 0], [x1, 0.6, 0.2], [x0, 0.6, 0.2], stripes[i % 2]!);
    }
    s.surface(SURFACE.cloth);
    s.nearOnly(() => {
      s.blob(-0.1, 0.25, 0.03, 0.06, 0.04, 0.02, palette.accentRed, 0);
      s.box(0.17, 0.2, -0.08, 0.23, 0.28, 0.07, vary(palette.mustard, rnd, 0.2));
    });
    s.surface(SURFACE.plain);
    // P5H: grown to the villagers' scale (they sit and stand at it).
    s.scale(1.2);
    return s.build();
  },
};

export const topiary: Kit = {
  id: 'topiary',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 537);
    const s = builder(opts);
    // A box hedge clipped into a sitting hare, ears up, on a square clipped plinth of its own, in a
    // terracotta-edged bed. Somebody has a steady hand and a great deal of patience.
    const leaf = vary(mixHex(palette.leaf, palette.pine, 0.35), rnd, 0.15);
    const light = mixHex(leaf, palette.leaf, 0.5);
    s.surface(SURFACE.terracotta);
    s.box(-0.15, 0, -0.15, 0.15, 0.03, 0.15, vary(palette.roofTerracotta, rnd, 0.2));
    s.surface(SURFACE.leaf);
    s.rbox(-0.12, 0.03, -0.12, 0.12, 0.14, 0.12, leaf, 0.03);
    s.blob(-0.01, 0.23, 0, 0.09, 0.09, 0.075, leaf, 1, rnd, 0.05, light);
    s.blob(0.06, 0.34, 0, 0.05, 0.05, 0.045, leaf, 1, rnd, 0.05, light);
    for (const z of [-0.02, 0.02]) s.blob(0.05 - Math.abs(z), 0.43, z * 1.6, 0.024, 0.065, 0.026, light, 1);
    s.blob(-0.1, 0.18, 0, 0.03, 0.03, 0.03, light, 0);
    s.blob(0.06, 0.15, 0.05, 0.03, 0.025, 0.025, leaf, 0);
    s.surface(SURFACE.plain);
    return s.build();
  },
};
