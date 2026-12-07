// P7J: the County Show's art (docs/build/cycle-p7j-county-show.md). The two Best Village prizes, in the
// cozy set's style (cozy.ts: chunky rounded primitives, centered on the origin, a tile across at most):
// a silver cup on a stone plinth, and a marrow carved in stone on a low cart. And what the show layer
// hangs on the town hall's front: a rosette (a pleated disc in its rank's color with two tails) and the
// plaque (a small board with a line for each year), each built facing +z, its back at z 0.
import { mixHex, seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import type { Kit, KitBuildOptions } from './types';

const builder = (opts?: KitBuildOptions): ShapeBuilder => new ShapeBuilder(opts?.lod ?? 'high');

/** Silver, a little warm, so it reads as polished metal and not as stone. */
const SILVER = mixHex(palette.white, palette.metal, 0.28);

export const countyCup: Kit = {
  id: 'county-cup',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 701);
    const s = builder(opts);
    // A stepped stone plinth with a brass plate on its front.
    s.surface(SURFACE.stone);
    const stone = vary(palette.stone, rnd, 0.15);
    s.rbox(-0.2, 0, -0.2, 0.2, 0.06, 0.2, mixHex(stone, palette.foundation, 0.3), 0.012);
    s.rbox(-0.15, 0.06, -0.15, 0.15, 0.32, 0.15, stone, 0.014);
    s.rbox(-0.17, 0.32, -0.17, 0.17, 0.35, 0.17, mixHex(stone, palette.white, 0.15), 0.01);
    s.surface(SURFACE.plain);
    s.box(-0.07, 0.15, 0.15, 0.07, 0.23, 0.156, mixHex(palette.metal, palette.mustard, 0.55));
    // The cup: a foot, a stem with a knop, a bowl widening to the lip, two loop handles and a lid.
    const silver = SILVER;
    s.cylinder(0, 0, 0.075, 0.06, 0.35, 0.38, silver, 12);
    s.cylinder(0, 0, 0.022, 0.018, 0.38, 0.46, silver, 10);
    s.blob(0, 0.465, 0, 0.032, 0.02, 0.032, silver, 1);
    s.cylinder(0, 0, 0.04, 0.085, 0.48, 0.6, silver, 14);
    s.cylinder(0, 0, 0.085, 0.1, 0.6, 0.66, silver, 14);
    s.cylinder(0, 0, 0.095, 0.05, 0.66, 0.68, mixHex(silver, palette.white, 0.2), 14);
    s.blob(0, 0.7, 0, 0.018, 0.022, 0.018, silver, 1);
    for (const side of [-1, 1]) {
      beam(s, [side * 0.09, 0.64, 0], [side * 0.15, 0.62, 0], 0.012, silver);
      beam(s, [side * 0.15, 0.62, 0], [side * 0.14, 0.52, 0], 0.012, silver);
      beam(s, [side * 0.14, 0.52, 0], [side * 0.075, 0.5, 0], 0.012, silver);
    }
    // A blue ribbon tied round the stem (near-only).
    s.nearOnly(() => {
      s.cylinder(0, 0, 0.026, 0.026, 0.41, 0.43, palette.navy, 10);
      beam(s, [0.02, 0.42, 0.01], [0.05, 0.36, 0.03], 0.008, palette.navy);
    });
    return s.build();
  },
};

export const prizeMarrow: Kit = {
  id: 'prize-marrow',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 703);
    const s = builder(opts);
    // A low timber cart (bed, two wheels at the sides, a shaft resting on a block) carrying a marrow
    // carved in pale stone, far too big for it, with a stone rosette on its flank.
    s.surface(SURFACE.timber);
    const wood = vary(palette.wood, rnd, 0.15);
    s.rbox(-0.3, 0.1, -0.16, 0.3, 0.14, 0.16, wood, 0.01);
    for (const z of [-0.18, 0.18]) {
      s.cylinder(0, z, 0.1, 0.1, 0, 0.02, mixHex(wood, palette.foundation, 0.4), 12);
    }
    for (const side of [-1, 1]) {
      // Wheels: thick discs standing on edge, faked by a short fat cylinder along z.
      s.blob(-0.05, 0.1, side * 0.18, 0.1, 0.1, 0.025, mixHex(wood, palette.foundation, 0.3), 1);
      s.blob(-0.05, 0.1, side * 0.2, 0.025, 0.025, 0.012, palette.metal, 0);
    }
    beam(s, [0.3, 0.12, 0], [0.42, 0.04, 0], 0.016, wood);
    s.rbox(0.38, 0, -0.04, 0.46, 0.04, 0.04, mixHex(wood, palette.foundation, 0.3), 0.01);
    // The marrow: a long rounded body with a little curve, a stalk at one end, stripes near.
    s.surface(SURFACE.stone);
    const stone = vary(mixHex(palette.plasterCream, palette.leaf, 0.18), rnd, 0.06);
    s.blob(-0.02, 0.24, 0, 0.27, 0.1, 0.11, stone, 2);
    s.blob(0.2, 0.25, 0, 0.09, 0.085, 0.09, stone, 1);
    s.blob(-0.22, 0.23, 0, 0.08, 0.08, 0.085, stone, 1);
    s.cylinder(0.29, 0, 0.018, 0.012, 0.25, 0.3, mixHex(stone, palette.foundation, 0.3), 6);
    s.nearOnly(() => {
      const stripe = mixHex(stone, palette.leaf, 0.3);
      for (const x of [-0.16, -0.06, 0.04, 0.14]) s.blob(x, 0.33, 0, 0.012, 0.012, 0.08, stripe, 0);
      // A stone rosette on its flank.
      s.blob(0, 0.24, 0.11, 0.04, 0.04, 0.012, mixHex(stone, palette.white, 0.2), 1);
    });
    return s.build();
  },
};

/** A rosette's colors by rank (1 highly commended, 2 third, 3 second, 4 first): green, yellow, red, blue. */
export const ROSETTE_COLORS: readonly number[] = [0, 0x3f8f5a, 0xe8b12e, 0xc8403a, 0x2f5f9f];

/**
 * A show rosette facing +z, its back on z 0, its middle at the origin: a pleated ring, a round middle
 * with a gold button and two tails hanging below. About 0.14 tile across.
 */
export function rosetteGeometry(
  rank: number,
  lod: 'high' | 'low' = 'high',
): ReturnType<ShapeBuilder['build']> {
  const s = new ShapeBuilder(lod);
  const c = ROSETTE_COLORS[rank] ?? ROSETTE_COLORS[1]!;
  const light = mixHex(c, palette.white, 0.25);
  s.surface(SURFACE.plain);
  // Tails first (behind the ring), slightly splayed.
  for (const side of [-1, 1]) {
    const x = side * 0.022;
    s.quad(
      [x - 0.016, 0, 0.004],
      [x + 0.016, 0, 0.004],
      [x + 0.03 * side + 0.016, -0.13, 0.004],
      [x + 0.03 * side - 0.016, -0.13, 0.004],
      c,
      [0, 0, 1],
    );
  }
  // The pleats: small blobs round a ring, alternating light and dark.
  const n = lod === 'low' ? 6 : 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    s.blob(Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.01, 0.026, 0.026, 0.01, i % 2 ? c : light, 0);
  }
  s.blob(0, 0, 0.016, 0.04, 0.04, 0.012, light, 1);
  s.blob(0, 0, 0.026, 0.018, 0.018, 0.008, palette.mustard, 0);
  return s.build(false);
}

/**
 * The plaque for the show's years, facing +z, its back on z 0, its middle at the origin: a painted
 * board with a frame and `years` gold lines on it, one for each show the valley has had (up to eight).
 */
export function plaqueGeometry(years: number): ReturnType<ShapeBuilder['build']> {
  const s = new ShapeBuilder('high');
  s.surface(SURFACE.timber);
  const w = 0.16;
  const h = 0.2;
  s.box(-w, -h, 0, w, h, 0.016, 0x2f4a3e);
  s.box(-w + 0.014, -h + 0.014, 0.016, w - 0.014, h - 0.014, 0.02, 0x3c5c4c);
  s.surface(SURFACE.plain);
  // A gold title bar and a line per year.
  s.box(-w + 0.03, h - 0.06, 0.02, w - 0.03, h - 0.03, 0.024, palette.mustard);
  const n = Math.min(8, Math.max(0, years));
  for (let i = 0; i < n; i++) {
    const y = h - 0.09 - i * 0.036;
    s.box(
      -w + 0.04,
      y - 0.008,
      0.02,
      w - 0.06 - (i % 3) * 0.02,
      y + 0.008,
      0.023,
      mixHex(palette.mustard, palette.white, 0.3),
    );
  }
  return s.build(false);
}
