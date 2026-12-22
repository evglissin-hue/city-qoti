// The decor the I3 nature patterns unlock (content/natureDecor.ts): an arbor seat under
// climbing roses, a pear tree, a reed bed for a pond's edge, a see-saw and a rope swing on a frame.
// Centered on the origin, surface ids on every face.
import { mixHex, seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam, panel } from '../shapes';
import { SURFACE } from '../surface';
import { climber } from './blooms';
import { fruitTree } from './decor';
import { FLOWERS } from './style';
import type { Kit } from './types';

export const arborSeat: Kit = {
  id: 'arbor-seat',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 157;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const wood = vary(palette.plasterCream, rnd, 0.4);
    const shade = mixHex(wood, 0x8a86a8, 0.3);
    // A white-painted arbor, a slatted bench inside (back to -z), a trellis each side and one old rose
    // that has gone up the left of it, over the arch and halfway down the right.
    s.surface(SURFACE.paintedWood);
    for (const x of [-0.22, 0.22])
      for (const z of [-0.12, 0.08]) s.box(x - 0.013, 0, z - 0.013, x + 0.013, 0.5, z + 0.013, wood, 'bt');
    const arch = (a: number): [number, number] => [-Math.cos(a) * 0.22, 0.5 + Math.sin(a) * 0.13];
    s.nearOnly(() => {
      for (let i = 0; i < 5; i++) {
        const [x0, y0] = arch((i / 5) * Math.PI);
        const [x1, y1] = arch(((i + 1) / 5) * Math.PI);
        for (const z of [-0.12, 0.08]) beam(s, [x0, y0, z], [x1, y1, z], 0.011, wood);
      }
      for (const x of [-1, 1])
        for (const y of [0.2, 0.32, 0.44])
          panel(
            s,
            [x * 0.22, y, -0.11],
            [x * 0.22, y, 0.07],
            [x * 0.22, y + 0.014, 0.07],
            [x * 0.22, y + 0.014, -0.11],
            wood,
            shade,
          );
    });
    s.surface(SURFACE.woodGrain);
    const seat = vary(palette.wood, rnd, 0.4);
    s.box(-0.205, 0.115, -0.1, 0.205, 0.132, 0.03, seat);
    s.box(-0.205, 0.17, -0.118, 0.205, 0.205, -0.104, seat, 'bk');
    s.box(-0.205, 0.225, -0.118, 0.205, 0.26, -0.104, seat, 'bk');
    s.surface(SURFACE.plain);
    climber(
      s,
      [
        [-0.24, 0.05, -0.02],
        [-0.245, 0.3, -0.02],
        [-0.2, 0.56, -0.02],
        [0, 0.65, -0.02],
        [0.2, 0.56, -0.02],
        [0.245, 0.34, -0.02],
      ],
      0.05,
      seed,
      { posy: [0xe9707a, 0xf6c6cf], leaves: 115, petals: 80, blooms: 11 },
    );
    s.levels(
      () => {},
      () => {
        s.surface(SURFACE.leaf);
        s.box(-0.27, 0.05, -0.13, -0.19, 0.6, 0.09, palette.leaf);
        s.box(0.19, 0.2, -0.13, 0.27, 0.6, 0.09, palette.leaf);
        s.surface(SURFACE.flowers);
        s.box(-0.2, 0.58, -0.13, 0.2, 0.67, 0.09, 0xe9909a);
        s.surface(SURFACE.plain);
      },
    );
    return s.build();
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

export const seeSaw: Kit = {
  id: 'see-saw',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 167);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const paint = vary([0xe9707a, 0x8fb8d9, 0xf3d35b][Math.floor(rnd() * 3)]!, rnd, 0.3);
    // A plank on a painted pivot, tipped down at one end, handles at both.
    s.surface(SURFACE.timber);
    s.box(-0.04, 0, -0.05, 0.04, 0.12, 0.05, paint);
    beam(s, [-0.34, 0.03, 0], [0.34, 0.2, 0], 0.03, vary(palette.wood, rnd, 0.4));
    for (const [x, y] of [
      [-0.27, 0.05],
      [0.27, 0.19],
    ] as const) {
      beam(s, [x, y, -0.04], [x, y + 0.08, -0.04], 0.008, palette.metal);
      beam(s, [x, y, 0.04], [x, y + 0.08, 0.04], 0.008, palette.metal);
      beam(s, [x, y + 0.08, -0.04], [x, y + 0.08, 0.04], 0.008, palette.metal);
    }
    s.surface(SURFACE.dirt);
    s.blob(-0.32, 0.004, 0, 0.08, 0.004, 0.08, 0x9a7a52, 0);
    s.surface(SURFACE.plain);
    return s.build();
  },
};

export const swing: Kit = {
  id: 'swing',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 173);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    // An A-frame of logs, a crossbar, two ropes and a seat; flowers at the frame's feet.
    s.surface(SURFACE.timber);
    for (const x of [-0.26, 0.26]) {
      beam(s, [x, 0.02, -0.14], [x, 0.62, 0], 0.022, vary(palette.wood, rnd, 0.4));
      beam(s, [x, 0.02, 0.14], [x, 0.62, 0], 0.022, vary(palette.wood, rnd, 0.4));
    }
    beam(s, [-0.3, 0.62, 0], [0.3, 0.62, 0], 0.024, palette.darkWood);
    s.surface(SURFACE.plain);
    for (const x of [-0.09, 0.09]) beam(s, [x, 0.61, 0], [x, 0.16, 0], 0.004, 0xbfa27a);
    s.surface(SURFACE.timber);
    s.box(-0.11, 0.14, -0.04, 0.11, 0.165, 0.04, vary(0x8fb8d9, rnd, 0.3));
    s.surface(SURFACE.flowers);
    s.nearOnly(() => {
      for (const x of [-0.26, 0.26])
        for (const z of [-0.15, 0.15])
          s.blob(x, 0.03, z, 0.035, 0.03, 0.035, FLOWERS[Math.floor(rnd() * FLOWERS.length)]!, 0);
    });
    s.surface(SURFACE.plain);
    return s.build();
  },
};
