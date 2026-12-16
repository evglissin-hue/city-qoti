// P12E: the three memorial pieces a town earns from its scars (content/marks.ts). Each is unlocked
// by a trouble that left a mark and stands near it. House style as decor.ts: small chunky
// primitives, centered on the origin, a tile across at most. Nothing gilded: these are put up by
// neighbors, not commissioned.
import { seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import type { Kit } from './types';

/** A flood's high-water post: a squared post with a painted band and a cut notch where the water stood. */
export const highWaterPost: Kit = {
  id: 'high-water-post',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 61);
    const s = new ShapeBuilder();
    const w = 0.055;
    const top = 0.78;
    const band = 0.36;
    // A rough stone footing, then the post, weathered darker at the foot.
    s.surface(SURFACE.stone);
    s.rbox(-0.11, 0, -0.1, 0.11, 0.06, 0.1, vary(palette.foundation, rnd, 0.6), 0.02);
    s.surface(SURFACE.woodGrain);
    s.rbox(-w, 0.06, -w, w, band - 0.05, w, vary(palette.darkWood, rnd, 0.4), 0.008);
    s.rbox(-w, band + 0.05, -w, w, top, w, vary(palette.wood, rnd, 0.5), 0.008);
    // A shallow pyramid cap to shed the rain, which it has opinions about.
    s.cylinder(0, 0, 0.075, 0, top, top + 0.07, palette.timber, 4, Math.PI / 4);
    // The painted band: white with a navy stripe at the water line, slightly proud of the post.
    s.surface(SURFACE.paintedWood);
    const b = w + 0.006;
    s.box(-b, band - 0.06, -b, b, band - 0.02, b, palette.white);
    s.box(-b, band - 0.02, -b, b, band + 0.02, b, palette.navy);
    s.box(-b, band + 0.02, -b, b, band + 0.06, b, palette.white);
    // The notch: a dark wedge cut into the front face at the water line.
    s.surface(SURFACE.plain);
    s.tri(
      [-0.03, band + 0.02, b + 0.002],
      [0.03, band + 0.02, b + 0.002],
      [0, band - 0.012, b + 0.002],
      palette.ink,
      [0, 0, 1],
    );
    // Two scratched tally marks above, for the year the river came back.
    for (const x of [-0.018, 0.018])
      beam(s, [x, band + 0.1, b + 0.002], [x, band + 0.15, b + 0.002], 0.004, palette.inkSoft);
    // A reed tuft at the foot, because the river left some behind.
    for (let k = 0; k < 3; k++) {
      const x = 0.08 + k * 0.025;
      beam(
        s,
        [x, 0.04, 0.06],
        [x + (rnd() - 0.5) * 0.04, 0.2 + rnd() * 0.06, 0.07],
        0.006,
        palette.willowLeaf,
      );
    }
    return s.build();
  },
};

/** A raid's mended-gate plaque: a stub of wall and a gate post with a strap mend and a small brass plate. */
export const gatePlaque: Kit = {
  id: 'gate-plaque',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 62);
    const s = new ShapeBuilder();
    // The stub of wall, a couple of courses with a coping stone.
    s.surface(SURFACE.stone);
    s.rbox(-0.3, 0, -0.08, 0.1, 0.32, 0.08, vary(palette.stone, rnd, 0.6), 0.02);
    s.rbox(-0.32, 0.32, -0.1, 0.12, 0.37, 0.1, vary(palette.foundation, rnd, 0.5), 0.015);
    // The gate post at the wall's end, taller, with a new pale splice where it was mended.
    s.surface(SURFACE.woodGrain);
    s.rbox(0.12, 0, -0.06, 0.24, 0.55, 0.06, vary(palette.timber, rnd, 0.4), 0.012);
    s.rbox(0.115, 0.2, -0.065, 0.245, 0.3, 0.065, vary(palette.wood, rnd, 0.3), 0.006);
    s.cylinder(0.18, 0, 0.085, 0, 0.55, 0.62, palette.darkWood, 4, Math.PI / 4);
    // Two iron straps across the splice.
    s.surface(SURFACE.wroughtIron);
    for (const y of [0.21, 0.285]) s.box(0.11, y, -0.07, 0.25, y + 0.014, 0.07, palette.metal);
    // The plaque on the wall face: a brass plate with three lines of lettering and four rivets.
    s.surface(SURFACE.plain);
    s.rbox(-0.22, 0.12, 0.08, -0.02, 0.25, 0.095, palette.mustard, 0.006);
    for (const [y, l] of [
      [0.215, 0.14],
      [0.185, 0.16],
      [0.155, 0.1],
    ] as const)
      beam(s, [-0.12 - l / 2, y, 0.097], [-0.12 + l / 2, y, 0.097], 0.004, palette.ink);
    for (const x of [-0.205, -0.035])
      for (const y of [0.135, 0.235])
        s.box(x - 0.006, y - 0.006, 0.095, x + 0.006, y + 0.006, 0.1, palette.darkWood);
    // A sprig of something green someone tucked in the coping.
    s.blob(-0.26, 0.4, 0.02, 0.04, 0.03, 0.04, palette.leaf, 0);
    return s.build();
  },
};

/** The wolves' standing stone: a rough upright stone with claw scratches, moss and a few stones at its foot. */
export const wolfStone: Kit = {
  id: 'wolf-stone',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 63);
    const s = new ShapeBuilder();
    s.surface(SURFACE.stone);
    // The stone itself: a broad, rough-sided slab narrowing as it rises, each course set a touch
    // off the last for a lean, under a lumpy weathered top.
    s.cylinder(0, 0, 0.15, 0.13, 0, 0.22, vary(palette.rock, rnd, 0.5), 6, 0.3);
    s.cylinder(0.012, -0.004, 0.13, 0.11, 0.22, 0.42, vary(palette.rock, rnd, 0.5), 6, 0.5);
    s.cylinder(0.025, -0.008, 0.11, 0.085, 0.42, 0.56, vary(palette.rock, rnd, 0.5), 6, 0.7);
    s.blob(0.03, 0.57, -0.008, 0.09, 0.06, 0.08, vary(palette.rock, rnd, 0.5), 0, rnd, 0.012);
    // Stones round the foot, the way a cairn starts.
    for (const [x, z, r] of [
      [-0.2, 0.06, 0.06],
      [0.19, 0.08, 0.055],
      [0.07, 0.19, 0.045],
      [-0.09, -0.17, 0.05],
    ] as const)
      s.blob(x, r * 0.7, z, r, r * 0.7, r, vary(palette.stone, rnd, 0.7), 0);
    // Moss on the north side and a cap of it on top.
    s.surface(SURFACE.plain);
    s.blob(-0.03, 0.16, -0.125, 0.09, 0.09, 0.03, palette.roofMoss, 0);
    // Three claw scratches on the face, and a carved notch for each year it was kept.
    for (let k = 0; k < 3; k++) {
      const x = -0.05 + k * 0.035;
      beam(s, [x, 0.44, 0.112], [x + 0.025, 0.28, 0.126], 0.007, palette.ink);
    }
    beam(s, [-0.05, 0.18, 0.13], [0.05, 0.18, 0.13], 0.006, palette.inkSoft);
    return s.build();
  },
};
