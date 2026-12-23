// What a walk is lit with from its two ends (docs/spec/23-two-at-the-table.md, 8): a crock of tapers left at
// either end of the road, one of them burning; the taper in a hand; and the plate that hangs by the lamp in
// the middle after. Kit-local, standing at the origin and facing +z.
import type { BufferGeometry } from 'three';
import { seeded, ShapeBuilder, type V3, vary } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { PLAQUE_FACES, plateBoard } from './duetPlates';
import type { Kit } from './types';

const WAX = 0xf3e6c4;
const CROCK = 0xc9a877;
const CROCK_GLAZE = 0x5d6f78;

/** A flame to be seen from across a road: a pale drop with a warmer one behind it. It burns all night. */
function flame(s: ShapeBuilder, x: number, y: number, z: number, size: number): void {
  s.surface(SURFACE.plain).glow(2);
  s.blob(x, y + size * 0.55, z, size * 0.42, size * 0.62, size * 0.42, 0xffc870, 0);
  s.cylinder(x, z, size * 0.3, 0, y + size * 0.8, y + size * 1.75, 0xffd98c, 5);
  s.glow(0);
}

/** A stoneware crock with the evening's tapers standing in it, and one of them lit to take a light from. */
export function taperCrock(seed = 1): BufferGeometry {
  const rnd = seeded(seed * 23 + 5);
  const s = new ShapeBuilder();
  // Somebody has stood it on a crate, so that nobody need bend.
  s.surface(SURFACE.woodGrain);
  const w = 0.085;
  for (const [y0, y1] of [
    [0.012, 0.058],
    [0.066, 0.112],
  ] as const) {
    s.rbox(-w, y0, -w, w, y1, -w + 0.012, vary(palette.timber, rnd, 0.6), 0.004);
    s.rbox(-w, y0, w - 0.012, w, y1, w, vary(palette.timber, rnd, 0.6), 0.004);
    s.rbox(-w, y0, -w, -w + 0.012, y1, w, vary(palette.wood, rnd, 0.6), 0.004);
    s.rbox(w - 0.012, y0, -w, w, y1, w, vary(palette.wood, rnd, 0.6), 0.004);
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      s.box(
        x * (w - 0.016) - 0.009,
        0,
        z * (w - 0.016) - 0.009,
        x * (w - 0.016) + 0.009,
        0.118,
        z * (w - 0.016) + 0.009,
        vary(palette.darkWood, rnd, 0.5),
      );
  s.rbox(-w - 0.006, 0.112, -w - 0.006, w + 0.006, 0.124, w + 0.006, vary(palette.timber, rnd, 0.5), 0.004);
  // The crock.
  s.surface(SURFACE.plain);
  const y = 0.124;
  s.cylinder(0, 0, 0.044, 0.056, y, y + 0.03, vary(CROCK, rnd, 0.4), 14);
  s.cylinder(0, 0, 0.056, 0.05, y + 0.03, y + 0.075, vary(CROCK, rnd, 0.3), 14);
  s.cylinder(0, 0, 0.0505, 0.046, y + 0.075, y + 0.092, vary(CROCK_GLAZE, rnd, 0.4), 14);
  s.cylinder(0, 0, 0.05, 0.05, y + 0.092, y + 0.1, vary(CROCK_GLAZE, rnd, 0.4), 14);
  s.cylinder(0, 0, 0.041, 0.041, y + 0.1, y + 0.1005, 0x4a3f36, 12);
  // The tapers, leaning on its lip whichever way they were put in.
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + rnd() * 0.5;
    const r = 0.028;
    const lean = 0.03 + rnd() * 0.018;
    const top = y + 0.2 + rnd() * 0.045;
    const foot: V3 = [Math.cos(a) * r * 0.5, y + 0.06, Math.sin(a) * r * 0.5];
    const tip: V3 = [Math.cos(a) * (r + lean), top, Math.sin(a) * (r + lean)];
    beam(s, foot, tip, 0.0058, vary(WAX, rnd, 0.35));
    beam(s, tip, [tip[0], tip[1] + 0.009, tip[2]], 0.0016, 0x3c332b);
  }
  // The one that is lit stands in the middle of them.
  beam(s, [0, y + 0.06, 0], [0.004, y + 0.262, 0.002], 0.0064, WAX);
  flame(s, 0.004, y + 0.266, 0.002, 0.022);
  return s.build();
}

/** A taper `long` tiles from the fist to the wick, along +y from the origin, with a paper collar for the wax. */
export function taperGeometry(long: number): BufferGeometry {
  const s = new ShapeBuilder();
  s.surface(SURFACE.plain);
  s.cylinder(0, 0, 0.0085, 0.0062, -0.03, long, WAX, 7);
  s.cylinder(0, 0, 0.0068, 0.0026, long, long + 0.004, WAX, 7);
  s.cylinder(0, 0, 0.0014, 0.001, long + 0.003, long + 0.012, 0x3c332b, 4);
  // The collar, a little frill of card.
  s.surface(SURFACE.cloth);
  s.cylinder(0, 0, 0.01, 0.026, 0.022, 0.03, 0xf4ead2, 9);
  return s.build();
}

/** Enamel on a pair of iron stakes, with the stub of one of the two tapers in a cup on the top of it. */
export const plaqueLamps: Kit = {
  id: 'plaque-lamps',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 79);
    const s = new ShapeBuilder();
    const face = PLAQUE_FACES['plaque-lamps']!;
    s.surface(SURFACE.wroughtIron);
    const foot = 0.15;
    const top = face.at[1] + face.h / 2 + 0.034;
    for (const x of [-foot, foot]) {
      s.cylinder(x, -0.004, 0.0105, 0.0095, 0, top, palette.metal, 7);
      s.blob(x, top + 0.008, -0.004, 0.0135, 0.0135, 0.0135, palette.metal, 1);
      s.cylinder(x, -0.004, 0.021, 0.017, 0, 0.012, palette.metal, 7);
    }
    beam(s, [-foot, top - 0.008, -0.004], [foot, top - 0.008, -0.004], 0.006, palette.metal);
    // Two scrolls under the bar.
    for (const k of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 1.5;
        const b = ((i + 1) / 7) * Math.PI * 1.5;
        const r = (u: number): number => 0.019 - 0.0016 * u;
        beam(
          s,
          [k * (foot - 0.024) + Math.cos(a) * r(i) * k, top - 0.03 + Math.sin(a) * r(i), -0.004],
          [k * (foot - 0.024) + Math.cos(b) * r(i + 1) * k, top - 0.03 + Math.sin(b) * r(i + 1), -0.004],
          0.0035,
          palette.metal,
        );
      }
    plateBoard(s, face, { board: 0x27524b, edge: 0x173a34, line: 0xf0e2bc, thick: 0.014 });
    // The cup, and what is left of the taper.
    s.surface(SURFACE.wroughtIron);
    s.cylinder(0, -0.004, 0.009, 0.019, top - 0.004, top + 0.008, palette.metal, 9);
    s.cylinder(0, -0.004, 0.0205, 0.0205, top + 0.008, top + 0.012, palette.metal, 9);
    s.surface(SURFACE.plain);
    s.cylinder(0, -0.004, 0.0085, 0.0075, top + 0.01, top + 0.044, vary(WAX, rnd, 0.3), 8);
    s.blob(0.007, top + 0.022, 0.002, 0.004, 0.012, 0.004, WAX, 0);
    flame(s, 0, top + 0.046, -0.004, 0.0165);
    s.surface(SURFACE.leaf);
    for (let i = 0; i < 8; i++) {
      const x = (i < 4 ? -foot : foot) + (rnd() - 0.5) * 0.08;
      const z = (rnd() - 0.4) * 0.09;
      beam(
        s,
        [x, 0, z],
        [x + (rnd() - 0.5) * 0.03, 0.035 + rnd() * 0.04, z + 0.008],
        0.004,
        vary(palette.leaf, rnd, 1.2),
      );
    }
    return s.build();
  },
  anchors: () => ({ lights: [[0, 0.44, 0]] }),
};
