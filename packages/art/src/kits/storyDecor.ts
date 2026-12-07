// P7H: the two pieces the Village's later story characters leave behind (content/clockmaker.ts and
// beekeeper.ts), in the cozy set's house style (cozy.ts): small chunky primitives, warm paint, a tile
// across at most, under 400 triangles, the small touches near-only.
import { mixHex, seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam, cylZ } from '../shapes';
import { SURFACE } from '../surface';
import type { Kit, KitBuildOptions } from './types';

const builder = (opts?: KitBuildOptions): ShapeBuilder => new ShapeBuilder(opts?.lod ?? 'high');

/** Ansel Pendle's street clock: a fluted iron post, a two-faced drum with brass rims, hands at eight. */
export const streetClock: Kit = {
  id: 'street-clock',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 741);
    const s = builder(opts);
    const iron = vary(0x2f3a36, rnd, 0.12);
    const brass = mixHex(palette.mustard, palette.metal, 0.3);
    s.surface(SURFACE.stone);
    s.rbox(-0.09, 0, -0.09, 0.09, 0.045, 0.09, vary(palette.stone, rnd, 0.2), 0.01);
    s.surface(SURFACE.wroughtIron);
    s.cylinder(0, 0, 0.05, 0.035, 0.045, 0.14, iron, 8);
    s.cylinder(0, 0, 0.022, 0.018, 0.14, 0.62, iron, 6);
    s.cylinder(0, 0, 0.034, 0.034, 0.3, 0.325, iron, 6);
    s.cylinder(0, 0, 0.03, 0.045, 0.6, 0.64, iron, 6);
    // The drum: a face to each side of the street.
    const y = 0.76;
    cylZ(s, -0.05, 0.05, 0, y, 0.13, iron, 12, brass);
    s.surface(SURFACE.plain);
    for (const [z, n] of [
      [0.052, 1],
      [-0.052, -1],
    ] as const) {
      const face: [number, number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        face.push([Math.cos(a) * 0.108, y + Math.sin(a) * 0.108, z]);
      }
      for (let i = 1; i < 9; i++) {
        const [a, b, c] = [face[0]!, face[i]!, face[i + 1]!];
        if (n > 0) s.tri(a, b, c, palette.white, [0, 0, 1]);
        else s.tri(a, c, b, palette.white, [0, 0, -1]);
      }
      // Eight o'clock: the long hand up, the short hand down and to the left as you face it.
      const zz = z + n * 0.004;
      beam(s, [0, y, zz], [0, y + 0.085, zz], 0.012, palette.ink);
      beam(s, [0, y, zz], [-n * 0.052, y - 0.03, zz], 0.014, palette.ink);
      s.nearOnly(() => {
        for (let i = 0; i < 12; i += 3) {
          const a = (i / 12) * Math.PI * 2;
          const x = Math.cos(a) * 0.09;
          const yy = y + Math.sin(a) * 0.09;
          s.box(x - 0.007, yy - 0.007, zz - 0.002, x + 0.007, yy + 0.007, zz + 0.002, palette.ink);
        }
      });
    }
    // A little crown and finial, so it reads as a clock and not a lamp from the fields.
    s.surface(SURFACE.wroughtIron);
    s.cylinder(0, 0, 0.05, 0.02, 0.885, 0.93, iron, 6);
    s.surface(SURFACE.plain);
    s.blob(0, 0.95, 0, 0.022, 0.024, 0.022, brass, 0);
    return s.build();
  },
};

/** Myrtle Applewhite's honey stand: jars on a roadside shelf under a shingle roof, and a coin box. */
export const honeyStand: Kit = {
  id: 'honey-stand',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 743);
    const s = builder(opts);
    const wood = vary(palette.wood, rnd, 0.3);
    const honey = 0xd9952b;
    s.surface(SURFACE.woodGrain);
    for (const x of [-0.24, 0.24]) {
      s.box(x - 0.016, 0, -0.1, x + 0.016, 0.5, -0.07, palette.darkWood);
      s.box(x - 0.016, 0, 0.07, x + 0.016, 0.42, 0.1, palette.darkWood);
    }
    s.rbox(-0.27, 0.2, -0.12, 0.27, 0.225, 0.12, wood, 0.008);
    s.rbox(-0.25, 0.33, -0.11, 0.25, 0.345, -0.02, wood, 0.006);
    s.rbox(-0.25, 0.02, -0.1, 0.25, 0.2, -0.085, mixHex(wood, palette.darkWood, 0.3), 0.004);
    s.surface(SURFACE.slate);
    const roof = vary(palette.roofMoss, rnd, 0.2);
    s.quad(
      [-0.31, 0.53, -0.15],
      [0.31, 0.53, -0.15],
      [0.31, 0.42, 0.16],
      [-0.31, 0.42, 0.16],
      roof,
      [0, 1, 0.3],
    );
    s.quad(
      [-0.31, 0.525, -0.15],
      [-0.31, 0.415, 0.16],
      [0.31, 0.415, 0.16],
      [0.31, 0.525, -0.15],
      palette.darkWood,
      [0, -1, 0],
    );
    // Jars: a row on the counter and a shorter row on the shelf behind, cloth caps on the near ones.
    s.surface(SURFACE.plain);
    const jar = (x: number, z: number): void => {
      s.cylinder(x, z, 0.032, 0.032, 0.225, 0.285, vary(honey, rnd, 0.12), 5);
      s.box(x - 0.026, 0.285, z - 0.026, x + 0.026, 0.297, z + 0.026, palette.plasterCream);
    };
    for (let i = 0; i < 3; i++) jar(-0.19 + i * 0.1, 0.03);
    // The shelf behind: a close row, drawn as one run of amber under a run of caps.
    s.box(-0.22, 0.345, -0.095, 0.22, 0.395, -0.04, honey);
    s.box(-0.22, 0.395, -0.095, 0.22, 0.405, -0.04, palette.plasterCream);
    // The coin box, with its slot, and a painted board.
    s.surface(SURFACE.paintedWood);
    s.rbox(0.13, 0.225, -0.02, 0.23, 0.29, 0.08, vary(palette.teal, rnd, 0.15), 0.008);
    s.box(0.16, 0.29, 0.025, 0.2, 0.293, 0.035, palette.ink);
    s.rbox(-0.2, 0.06, 0.1, 0.2, 0.16, 0.112, palette.plasterCream, 0.006);
    s.nearOnly(() => {
      s.surface(SURFACE.plain);
      s.blob(-0.1, 0.11, 0.115, 0.03, 0.028, 0.004, honey, 0);
      for (let i = 0; i < 3; i++)
        s.box(-0.02 + i * 0.06, 0.1, 0.112, 0.02 + i * 0.06, 0.12, 0.115, palette.ink);
      for (let i = 0; i < 3; i++)
        s.blob(
          -0.2 + rnd() * 0.3,
          0.3 + rnd() * 0.1,
          0.02 + rnd() * 0.1,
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
