// The maypole, and the plaque a grown town puts up (content/fineDecor.ts). The rest of the fine set is with its
// own trade: lamps in lanterns.ts, tables in leisure.ts, signs and vanes in signs.ts, the flower cart in fair.ts,
// the rain barrel and the tool rack in streetware.ts, the trellis in planted.ts. Centered on the origin, a tile
// across at most.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { clothOf, restOf } from './lamplight';
import type { Kit } from './types';

const BLOOMS = [palette.flowerA, palette.flowerB, palette.flowerC, palette.flowerD, palette.blossom];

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
