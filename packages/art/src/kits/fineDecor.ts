// Playtest round seven: the six Village pieces drawn as themselves (they stood in as a birdbath, a
// lantern, a bench, a planter and signposts until now) and the five pricier pieces that help the
// workplace beside them (content/fineDecor.ts). House style as decor.ts: small chunky primitives,
// centered on the origin, a tile across at most.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { climber, flowerBank } from './blooms';
import { farBox, farCylinder } from './decorFar';
import { clothOf, flameBox, lampGlass, restOf } from './lamplight';
import type { Kit } from './types';

const BLOOMS = [palette.flowerA, palette.flowerB, palette.flowerC, palette.flowerD, palette.blossom];

/** A solid cart wheel: an octagonal disc on each side of the axle with a darker hub plate. */
function wheel(s: ShapeBuilder, cx: number, cy: number, z: number, r: number, hex: number): void {
  const n = 8;
  for (const [side, rr, c] of [
    [1, r, hex],
    [1, r * 0.4, palette.metal],
  ] as const) {
    for (const out of [1, -1] as const) {
      const zz = z + out * (0.012 + (side === 1 && rr < r ? 0.004 : 0));
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2;
        const a1 = ((i + 1) / n) * Math.PI * 2;
        const p0: V3 = [cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr, zz];
        const p1: V3 = [cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr, zz];
        if (out === 1) s.tri([cx, cy, zz], p0, p1, c, [0, 0, 1]);
        else s.tri([cx, cy, zz], p1, p0, c, [0, 0, -1]);
      }
    }
  }
}

export const cafeTable: Kit = {
  id: 'cafe-table',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 21);
    const s = new ShapeBuilder();
    // A round table under a cloth on one stout leg, with a posy, and two bentwood chairs.
    // Resting `bare` (no outlet with Treats in reach), the cloth, the mat, the cup and the posy
    // are cleared away and the plain wooden top shows: seats only.
    s.cylinder(0, 0, 0.1, 0.06, 0, 0.04, palette.metal, 8);
    if (restOf(opts) === 'bare') {
      s.cylinder(0, 0, 0.025, 0.025, 0.04, 0.3, palette.darkWood, 6);
      s.surface(SURFACE.woodGrain);
      s.cylinder(0, 0, 0.185, 0.19, 0.3, 0.325, mixHex(palette.wood, palette.darkWood, 0.25), 10);
      s.surface(SURFACE.plain);
    } else {
      s.cylinder(0, 0, 0.025, 0.025, 0.04, 0.3, palette.darkWood, 6);
      s.cylinder(0, 0, 0.18, 0.2, 0.25, 0.31, palette.plasterCream, 8);
      s.cylinder(0, 0, 0.17, 0.17, 0.31, 0.325, palette.wood, 8);
      s.cylinder(0, 0, 0.1, 0.1, 0.326, 0.33, palette.accentRed, 8);
      s.cylinder(0.03, 0.02, 0.025, 0.02, 0.33, 0.37, palette.white, 6);
      s.surface(SURFACE.flowers);
      s.blob(0.03, 0.385, 0.02, 0.025, 0.02, 0.025, palette.flowerB, 0);
      s.surface(SURFACE.plain);
    }
    for (const a of [Math.PI * 0.15, Math.PI * 1.1]) {
      const cx = Math.cos(a) * 0.3;
      const cz = Math.sin(a) * 0.3;
      const wood = vary(palette.wood, rnd, 0.5);
      s.cylinder(cx, cz, 0.07, 0.07, 0.17, 0.2, wood, 8);
      for (const [dx, dz] of [
        [-0.045, -0.045],
        [0.045, 0.045],
      ] as const)
        beam(s, [cx + dx, 0, cz + dz], [cx + dx, 0.17, cz + dz], 0.012, wood);
      s.cylinder(cx + Math.cos(a) * 0.065, cz + Math.sin(a) * 0.065, 0.03, 0.03, 0.2, 0.36, wood, 6);
    }
    return s.build();
  },
};

export const flowerCart: Kit = {
  id: 'flower-cart',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 22);
    const s = new ShapeBuilder();
    // A painted handcart: two big wheels, a bed heaped with blooms, shafts out the back, a striped awning.
    s.rbox(-0.2, 0.17, -0.12, 0.2, 0.2, 0.12, palette.teal, 0.01);
    s.rbox(-0.2, 0.2, -0.12, 0.2, 0.3, -0.1, palette.teal, 0.01);
    s.rbox(-0.2, 0.2, 0.1, 0.2, 0.3, 0.12, palette.teal, 0.01);
    s.rbox(-0.2, 0.2, -0.12, -0.18, 0.3, 0.12, palette.teal, 0.01);
    s.rbox(0.18, 0.2, -0.12, 0.2, 0.3, 0.12, palette.teal, 0.01);
    s.nearOnly(() => {
      // The wheels on the ground (their rims stood 2 cm up).
      for (const z of [-0.14, 0.14]) wheel(s, 0, 0.125, z, 0.12, palette.darkWood);
      beam(s, [0.2, 0.2, -0.08], [0.46, 0.1, -0.06], 0.014, palette.wood);
      beam(s, [0.2, 0.2, 0.08], [0.46, 0.1, 0.06], 0.014, palette.wood);
      beam(s, [0.46, 0.1, -0.06], [0.46, 0.1, 0.06], 0.012, palette.wood);
    });
    beam(s, [-0.2, 0.17, 0], [0.2, 0.17, 0], 0.03, palette.darkWood);
    s.blob(0, 0.3, 0, 0.17, 0.05, 0.1, palette.leaf, 1, rnd, 0.06);
    for (let i = 0; i < 14; i++) {
      const x = -0.16 + (i % 7) * 0.053 + (rnd() - 0.5) * 0.02;
      const z = i < 7 ? -0.05 : 0.05;
      s.surface(SURFACE.flowers);
      s.blob(x, 0.34 + rnd() * 0.02, z + (rnd() - 0.5) * 0.03, 0.032, 0.026, 0.032, BLOOMS[i % 5]!, 0);
    }
    s.surface(SURFACE.plain);
    beam(s, [-0.17, 0.3, -0.1], [-0.17, 0.56, -0.1], 0.012, palette.wood);
    beam(s, [-0.17, 0.3, 0.1], [-0.17, 0.56, 0.1], 0.012, palette.wood);
    for (let i = 0; i < 4; i++) {
      const z0 = -0.14 + i * 0.07;
      s.quad(
        [-0.2, 0.58, z0],
        [0.1, 0.52, z0],
        [0.1, 0.52, z0 + 0.07],
        [-0.2, 0.58, z0 + 0.07],
        i % 2 === 0 ? palette.accentRed : palette.white,
        [0, 1, 0],
      );
    }
    return s.build();
  },
};

/**
 * A dry basin's floor in place of its water: pale stone with a darker ring where the water
 * stood, and `leaves` blown in. Fills the same disc (radius `r`, from y0 to y1) the water did. `rnd`
 * is a stream of its own, so the piece around it keeps the colors it has with water.
 */
function dryBasin(
  s: ShapeBuilder,
  r: number,
  y0: number,
  y1: number,
  rnd: () => number,
  leaves: number,
): void {
  s.surface(SURFACE.stone);
  s.cylinder(0, 0, r, r, y0, y1 - 0.004, palette.basinStain, 10);
  s.cylinder(0, 0, r * 0.82, r * 0.82, y1 - 0.005, y1 - 0.002, vary(palette.basinDry, rnd, 0.5), 10);
  s.surface(SURFACE.plain);
  s.nearOnly(() => {
    for (let i = 0; i < leaves; i++) {
      const a = rnd() * Math.PI * 2;
      const d = r * (0.25 + rnd() * 0.45);
      s.blob(Math.cos(a) * d, y1, Math.sin(a) * d, 0.022, 0.006, 0.016, vary(0xa8703a, rnd, 0.8), 0);
    }
  });
}

export const fountain: Kit = {
  id: 'fountain',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 23);
    const s = new ShapeBuilder();
    // A two-tier stone fountain: a wide basin of water, a pedestal, a smaller bowl and a spout.
    // Resting `dry` (no well in reach), the basins hold no water: pale stone with a stain where
    // the water stood and a few blown leaves, and no jet or falls.
    const dry = restOf(opts) === 'dry';
    // The dry look draws from its own stream, so the stone keeps its tint whether wet or dry.
    const dust = seeded((opts?.seed ?? 23) * 7 + 1);
    s.cylinder(0, 0, 0.36, 0.34, 0, 0.14, vary(palette.stone, rnd, 0.6), 10);
    if (dry) dryBasin(s, 0.3, 0.1, 0.145, dust, 3);
    else s.cylinder(0, 0, 0.3, 0.3, 0.1, 0.145, palette.waterDeep, 10);
    s.cylinder(0, 0, 0.07, 0.05, 0.12, 0.34, palette.foundation, 8);
    s.cylinder(0, 0, 0.18, 0.07, 0.34, 0.4, vary(palette.stone, rnd, 0.6), 8);
    s.cylinder(0, 0, 0.17, 0.18, 0.4, 0.43, palette.stone, 8);
    if (dry) dryBasin(s, 0.16, 0.42, 0.435, dust, 1);
    else s.cylinder(0, 0, 0.16, 0.16, 0.42, 0.435, palette.waterDeep, 8);
    s.cylinder(0, 0, 0.03, 0.025, 0.4, 0.6, palette.foundation, 8);
    s.blob(0, 0.63, 0, 0.05, 0.04, 0.05, palette.stone, 1);
    if (dry) return s.build();
    s.cylinder(0, 0, 0.012, 0.035, 0.5, 0.62, palette.foam, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      beam(
        s,
        [Math.cos(a) * 0.17, 0.4, Math.sin(a) * 0.17],
        [Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2],
        0.007,
        palette.foam,
      );
    }
    return s.build();
  },
};

export const lampPost: Kit = {
  id: 'lamp-post',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // A cast-iron street lamp: base, tall pole, two scrolled arms each with a lit lantern.
    // Wrought iron throughout (the flames stay plain and lit). The far level is the pole, one
    // crossbar, the two flames with roofs, and the finial.
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.07, 0.05, 0, 0.12, palette.metal, 8);
        s.cylinder(0, 0, 0.032, 0.02, 0.12, 0.8, palette.metal, 6);
        s.cylinder(0, 0, 0.04, 0.04, 0.5, 0.53, palette.metal, 6);
        s.cylinder(0, 0, 0.03, 0.03, 0.78, 0.82, palette.metal, 6);
      },
      () => {
        farCylinder(s, 0, 0, 0.045, 0.025, 0, 0.82, palette.metal, 4, Math.PI / 4, false);
        farBox(s, -0.18, 0.78, -0.012, 0.18, 0.82, 0.012, palette.metal, 'bk');
      },
    );
    for (const dir of [-1, 1]) {
      const x = dir * 0.18;
      s.surface(SURFACE.wroughtIron);
      s.levels(
        () => {
          beam(s, [0, 0.76, 0], [dir * 0.14, 0.82, 0], 0.012, palette.metal);
          beam(s, [dir * 0.14, 0.82, 0], [dir * 0.18, 0.78, 0], 0.01, palette.metal);
          s.box(x - 0.04, 0.6, -0.04, x + 0.04, 0.62, 0.04, palette.metal);
        },
        () => {},
      );
      s.surface(SURFACE.plain);
      // Lit every night, unlit for the client to light (`flame: 'off'`), or resting unlit.
      lampGlass(s, x - 0.032, 0.62, -0.032, x + 0.032, 0.72, 0.032, opts, (b, ...a) => farBox(b, ...a, 'bt'));
      s.surface(SURFACE.wroughtIron);
      s.levels(
        () => s.cylinder(x, 0, 0.06, 0, 0.72, 0.8, palette.metal, 4, Math.PI / 4),
        () => farCylinder(s, x, 0, 0.06, 0, 0.72, 0.8, palette.metal, 4, Math.PI / 4),
      );
    }
    s.surface(SURFACE.plain);
    s.levels(
      () => s.blob(0, 0.86, 0, 0.02, 0.02, 0.02, palette.mustard, 0),
      () => farBox(s, -0.02, 0.82, -0.02, 0.02, 0.88, 0.02, palette.mustard),
    );
    return s.build();
  },
  anchors: () => ({
    lights: [
      [-0.18, 0.67, 0],
      [0.18, 0.67, 0],
    ],
    flames: [-1, 1].map((d) => flameBox(d * 0.18 - 0.032, 0.62, -0.032, d * 0.18 + 0.032, 0.72, 0.032)),
  }),
};

export const maypole: Kit = {
  id: 'maypole',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 24);
    const s = new ShapeBuilder();
    // A tall pale pole on a stone footing, a wreath at the crown, six ribbons to the ground.
    // Resting `faded` (no cloth this season), the ribbons, bands and wreath are washed toward
    // the paper and the wreath's leaves gone dry.
    const fade = restOf(opts) === 'faded';
    s.cylinder(0, 0, 0.14, 0.11, 0, 0.06, vary(palette.stone, rnd, 0.6), 8);
    s.cylinder(0, 0, 0.035, 0.022, 0.06, 1.1, palette.birchBark, 8);
    for (const [y, hex] of [
      [0.3, palette.accentRed],
      [0.55, palette.mustard],
    ] as const)
      s.cylinder(0, 0, 0.04, 0.04, y, y + 0.025, clothOf(hex, opts), 8);
    const wreath = fade ? mixHex(palette.leaf, 0xa89a6c, 0.6) : palette.leaf;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.blob(Math.cos(a) * 0.1, 1.08, Math.sin(a) * 0.1, 0.045, 0.035, 0.045, wreath, 0);
      s.surface(SURFACE.flowers);
      s.blob(
        Math.cos(a) * 0.11,
        1.1,
        Math.sin(a) * 0.11,
        0.025,
        0.022,
        0.025,
        clothOf(BLOOMS[i % 5]!, opts),
        0,
      );
      s.surface(SURFACE.plain);
    }
    s.cylinder(0, 0, 0.02, 0, 1.1, 1.18, clothOf(palette.mustard, opts), 6);
    const ribbons = [palette.accentRed, palette.mustard, palette.teal, palette.flowerC, palette.blossom];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const hex = clothOf(ribbons[i % ribbons.length]!, opts);
      const sway = 0.02 + rnd() * 0.03;
      const top: V3 = [Math.cos(a) * 0.03, 1.05, Math.sin(a) * 0.03];
      // Faded ribbons hang slacker, a little nearer the pole.
      const reach = fade ? 0.16 + sway : 0.2 + sway;
      const foot: V3 = [Math.cos(a + 0.3) * reach, 0.08, Math.sin(a + 0.3) * reach];
      beam(s, top, foot, 0.01, hex);
    }
    return s.build();
  },
};

export const noticeBoard: Kit = {
  id: 'notice-board',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 25);
    const s = new ShapeBuilder();
    // Two posts holding a cork-and-plank board under a little tiled roof, pinned with notices.
    for (const x of [-0.2, 0.2]) s.rbox(x - 0.025, 0, -0.03, x + 0.025, 0.58, 0.03, palette.timber, 0.008);
    s.rbox(-0.22, 0.2, 0.0, 0.22, 0.52, 0.04, palette.wood, 0.01);
    s.rbox(-0.19, 0.23, 0.04, 0.19, 0.49, 0.048, 0xb88a56, 0.006);
    const paper = [palette.plasterCream, palette.white, palette.plasterButter, palette.plasterSky];
    for (let i = 0; i < 5; i++) {
      const x = -0.15 + (i % 3) * 0.11 + (rnd() - 0.5) * 0.02;
      const y = 0.27 + Math.floor(i / 3) * 0.12 + rnd() * 0.02;
      const w = 0.045 + rnd() * 0.02;
      s.box(x - w / 2, y, 0.048, x + w / 2, y + 0.07, 0.052, paper[i % paper.length]!);
      s.blob(x, y + 0.066, 0.054, 0.007, 0.007, 0.007, palette.accentRed, 0);
    }
    s.gable(-0.27, -0.07, 0.27, 0.1, 0.54, 0.68, vary(palette.roofTerracotta, rnd, 0.5), true);
    s.blob(0, 0.03, 0.07, 0.07, 0.03, 0.05, palette.leaf, 0);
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
          leaves: 62,
          petals: 52,
          blooms: 5,
          flat: 0.6,
          out: [0, 0, 1],
        },
      );
    flowerBank(s, [-0.23, 0.02], [0.23, 0.02], 0.1, seed + 5, {
      y: 0.07,
      tall: 0.09,
      leaves: 9,
      petals: 10,
      blooms: 0,
    });
    return s.build();
  },
};

export const paintedShopSign: Kit = {
  id: 'shop-sign',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 27);
    const s = new ShapeBuilder();
    // A painted board hanging from an iron bracket on a post: cream field, gold border, a loaf.
    s.rbox(-0.03, 0, -0.03, 0.03, 0.62, 0.03, palette.navy, 0.008);
    s.cylinder(0, 0, 0.045, 0.035, 0, 0.05, palette.stone, 6);
    beam(s, [0, 0.6, 0], [0.26, 0.6, 0], 0.014, palette.metal);
    beam(s, [0.04, 0.5, 0], [0.18, 0.6, 0], 0.01, palette.metal);
    s.blob(0.26, 0.6, 0, 0.02, 0.02, 0.02, palette.mustard, 0);
    for (const x of [0.12, 0.24]) beam(s, [x, 0.6, 0], [x, 0.54, 0], 0.005, palette.metal);
    s.rbox(0.07, 0.3, -0.018, 0.29, 0.54, 0.018, palette.mustard, 0.01);
    s.box(0.09, 0.32, 0.018, 0.27, 0.52, 0.022, palette.plasterCream);
    s.box(0.09, 0.32, -0.022, 0.27, 0.52, -0.018, palette.plasterCream);
    for (const z of [0.026, -0.026]) {
      s.blob(0.18, 0.42, z, 0.055, 0.035, 0.006, vary(0xc98f4e, rnd, 0.5), 0);
      s.blob(0.18, 0.445, z, 0.04, 0.015, 0.006, palette.mustard, 0);
    }
    return s.build();
  },
};

export const rainBarrel: Kit = {
  id: 'rain-barrel',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 28);
    const s = new ShapeBuilder();
    // A hooped oak barrel on a low stand, full to the brim, with a downpipe feeding it.
    const wood = vary(palette.wood, rnd, 0.5);
    s.cylinder(0, 0, 0.14, 0.17, 0.04, 0.2, wood, 10);
    s.cylinder(0, 0, 0.17, 0.14, 0.2, 0.36, wood, 10);
    for (const y of [0.08, 0.3]) s.cylinder(0, 0, 0.155, 0.158, y, y + 0.03, palette.metal, 10);
    s.cylinder(0, 0, 0.142, 0.142, 0.355, 0.375, palette.waterDeep, 10);
    for (const x of [-0.12, 0.12]) s.box(x - 0.025, 0, -0.06, x + 0.025, 0.04, 0.06, palette.darkWood);
    s.cylinder(0.2, 0, 0.012, 0.012, 0, 0.7, palette.metal, 6);
    beam(s, [0.2, 0.7, 0], [0.1, 0.4, 0], 0.012, palette.metal);
    s.box(-0.19, 0.12, -0.012, -0.15, 0.135, 0.012, palette.metal);
    return s.build();
  },
};

export const toolRack: Kit = {
  id: 'tool-rack',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 29);
    const s = new ShapeBuilder();
    // A timber frame under a plank cap with a spade, a hoe, a saw and a mallet on pegs.
    for (const x of [-0.26, 0.26]) s.rbox(x - 0.025, 0, -0.035, x + 0.025, 0.6, 0.035, palette.timber, 0.008);
    s.rbox(-0.3, 0.58, -0.05, 0.3, 0.64, 0.05, palette.wood, 0.01);
    beam(s, [-0.26, 0.24, 0], [0.26, 0.24, 0], 0.014, palette.darkWood);
    beam(s, [-0.26, 0.44, 0], [0.26, 0.44, 0], 0.014, palette.darkWood);
    const wood = vary(palette.wood, rnd, 0.5);
    beam(s, [-0.17, 0.56, 0.045], [-0.17, 0.16, 0.045], 0.012, wood);
    s.rbox(-0.2, 0.08, 0.04, -0.14, 0.17, 0.05, palette.metal, 0.006);
    beam(s, [-0.06, 0.56, 0.045], [-0.06, 0.12, 0.045], 0.012, wood);
    s.box(-0.06, 0.1, 0.04, 0.02, 0.125, 0.05, palette.metal);
    s.quad(
      [0.1, 0.52, 0.045],
      [0.24, 0.52, 0.045],
      [0.2, 0.3, 0.045],
      [0.1, 0.3, 0.045],
      palette.metal,
      [0, 0, 1],
    );
    s.box(0.07, 0.3, 0.04, 0.115, 0.52, 0.05, wood);
    s.rbox(0.2, 0.22, 0.035, 0.26, 0.29, 0.055, palette.darkWood, 0.008);
    s.blob(0, 0.03, 0.06, 0.1, 0.03, 0.05, palette.leaf, 0);
    return s.build();
  },
};

export const weathervane: Kit = {
  id: 'weathervane',
  kind: 'decor',
  build: () => {
    const s = new ShapeBuilder();
    // A brass vane on a tall iron rod over a stone plinth: compass arms and an arrow with a cockerel.
    s.rbox(-0.1, 0, -0.1, 0.1, 0.12, 0.1, palette.stone, 0.02);
    s.cylinder(0, 0, 0.07, 0.05, 0.12, 0.17, palette.foundation, 8);
    s.cylinder(0, 0, 0.012, 0.01, 0.17, 0.85, palette.metal, 6);
    s.blob(0, 0.55, 0, 0.028, 0.028, 0.028, palette.mustard, 1);
    beam(s, [-0.1, 0.55, 0], [0.1, 0.55, 0], 0.008, palette.mustard);
    beam(s, [0, 0.55, -0.1], [0, 0.55, 0.1], 0.008, palette.mustard);
    for (const [x, z] of [
      [-0.12, 0],
      [0.12, 0],
      [0, -0.12],
      [0, 0.12],
    ] as const)
      s.blob(x, 0.55, z, 0.016, 0.016, 0.016, palette.mustard, 0);
    beam(s, [-0.2, 0.8, 0], [0.2, 0.8, 0], 0.01, palette.mustard);
    for (const out of [1, -1] as const) {
      s.tri([0.2, 0.84, 0], [0.2, 0.76, 0], [0.27, 0.8, 0], palette.mustard, [0, 0, out]);
      s.tri([-0.2, 0.8, 0], [-0.2, 0.9, 0], [-0.3, 0.9, 0], palette.mustard, [0, 0, out]);
    }
    s.blob(0, 0.86, 0, 0.045, 0.04, 0.012, palette.mustard, 1);
    s.blob(0.04, 0.92, 0, 0.018, 0.02, 0.01, palette.accentRed, 0);
    s.blob(-0.05, 0.9, 0, 0.03, 0.025, 0.008, palette.mustard, 0);
    return s.build();
  },
};

/** A point on the plaque's oval, `n` sides, the middle at height `cy` and depth `z`. */
function ovalPoint(cy: number, rx: number, ry: number, z: number, i: number, n: number): V3 {
  const a = (i / n) * Math.PI * 2;
  return [Math.cos(a) * rx, cy + Math.sin(a) * ry, z];
}

/** A flat oval face looking along -z. */
function ovalFace(
  s: ShapeBuilder,
  cy: number,
  rx: number,
  ry: number,
  z: number,
  hex: number,
  n: number,
): void {
  for (let i = 0; i < n; i++)
    s.tri([0, cy, z], ovalPoint(cy, rx, ry, z, i, n), ovalPoint(cy, rx, ry, z, i + 1, n), hex, [0, 0, -1]);
}

/**
 * A free-standing heritage plaque: a two-step stone plinth, a short iron post and an oval enamel
 * plaque, deep blue in a cream rim with a few cream bars for its lines of text, facing -z (the
 * road side, as the bench does). The far level keeps the plinth, the post, the oval and one bar.
 */
export const heritagePlaqueKit: Kit = {
  id: 'heritage-plaque',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 44);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const stone = vary(palette.stone, rnd, 0.5);
    const iron = palette.metal;
    const cream = palette.plasterCream;
    const blue = palette.enamelBlue;
    const cy = 0.305;
    const rx = 0.12;
    const ry = 0.092;
    const n = s.low ? 6 : 16;
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        s.rbox(-0.085, 0, -0.06, 0.085, 0.035, 0.06, stone, 0.008);
        s.rbox(-0.062, 0.035, -0.042, 0.062, 0.085, 0.042, stone, 0.01);
      },
      () => {
        farBox(s, -0.085, 0, -0.06, 0.085, 0.035, 0.06, stone);
        farBox(s, -0.062, 0.035, -0.042, 0.062, 0.085, 0.042, stone);
      },
    );
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        s.cylinder(0, 0, 0.022, 0.016, 0.085, cy - ry + 0.012, iron, 6);
        s.cylinder(0, 0, 0.027, 0.027, 0.11, 0.128, iron, 6);
      },
      () => farCylinder(s, 0, 0, 0.022, 0.016, 0.085, cy - ry + 0.012, iron, 4, Math.PI / 4, false),
    );
    // The plate: an iron back and edge, the cream rim, and the blue field standing just proud of it.
    s.surface(SURFACE.paintedWood);
    for (let i = 0; i < n; i++) {
      const a = ovalPoint(cy, rx, ry, -0.018, i, n);
      const b = ovalPoint(cy, rx, ry, -0.018, i + 1, n);
      const c = ovalPoint(cy, rx, ry, 0.012, i + 1, n);
      const d = ovalPoint(cy, rx, ry, 0.012, i, n);
      s.quad(a, b, c, d, iron, [a[0] + b[0], a[1] + b[1] - 2 * cy, 0]);
      s.tri([0, cy, 0.012], d, c, iron, [0, 0, 1]);
    }
    ovalFace(s, cy, rx, ry, -0.018, cream, n);
    ovalFace(s, cy, rx - 0.016, ry - 0.016, -0.021, blue, n);
    s.levels(
      () => {
        for (const [y, w] of [
          [0.338, 0.05],
          [0.308, 0.072],
          [0.278, 0.058],
          [0.25, 0.028],
        ] as const)
          s.box(-w, y - 0.0065, -0.025, w, y + 0.0065, -0.021, cream, 'k');
        s.blob(0, cy + ry + 0.008, -0.003, 0.016, 0.016, 0.016, palette.mustard, 0);
      },
      () => {
        farBox(s, -0.06, cy - 0.012, -0.025, 0.06, cy + 0.012, -0.021, cream, 'bfrlt');
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};
