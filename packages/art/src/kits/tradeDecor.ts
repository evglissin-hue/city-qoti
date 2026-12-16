// P12 (P12G): the three pieces a trade makes for the Hearth (content tradeDecor.ts): a carpenter's
// settle, a weaver's awning and a chandler's candle stand. House style as decor.ts: chunky,
// flat-shaded, gently beveled, centered on the origin, base at y 0, in tile units, facing +z (a
// seat's back toward -z). Random draws and colors are made before the levels so both match.
import { mixHex, seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam, panel } from '../shapes';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { flameBox, lampGlass } from './lamplight';
import type { Kit } from './types';

/**
 * A settle: a bench with a high paneled back and solid ends, the carpenter's best joinery, a little
 * wider than the bench and twice as tall behind, so it keeps the wind off two necks at once.
 */
export const settle: Kit = {
  id: 'settle',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 71);
    const wood = vary(mixHex(palette.wood, palette.timber, 0.35), rnd, 0.5);
    const seat = vary(wood, rnd, 0.4);
    const panelHex = vary(mixHex(wood, palette.foundation, 0.12), rnd, 0.4);
    const frame = palette.timber;
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        // Two solid ends with a rounded arm on top, the back posts rising past them.
        for (const x of [-0.21, 0.18]) {
          s.rbox(x, 0, -0.07, x + 0.03, 0.18, 0.075, frame, 0.008);
          s.rbox(x - 0.004, 0.18, -0.07, x + 0.034, 0.2, 0.085, frame, 0.008);
          s.rbox(x, 0, 0.05, x + 0.03, 0.46, 0.08, frame, 0.008);
        }
        // The seat: two boards, front and back.
        s.rbox(-0.18, 0.1, -0.065, 0.18, 0.125, 0.0, seat, 0.008);
        s.rbox(-0.18, 0.1, 0.0, 0.18, 0.125, 0.05, vary(seat, rnd, 0.3), 0.008);
        // The high back: three raised panels between rails, and a capping rail on top.
        s.rbox(-0.18, 0.125, 0.055, 0.18, 0.44, 0.075, panelHex, 0.006);
        for (const x0 of [-0.17, -0.055, 0.06]) s.rbox(x0, 0.17, 0.045, x0 + 0.105, 0.4, 0.055, wood, 0.006);
        s.rbox(-0.2, 0.44, 0.045, 0.2, 0.47, 0.085, frame, 0.01);
      },
      () => {
        for (const x of [-0.21, 0.18]) farBox(s, x, 0, -0.07, x + 0.03, 0.2, 0.08, frame);
        farBox(s, -0.18, 0.1, -0.065, 0.18, 0.125, 0.05, seat);
        farBox(s, -0.2, 0.0, 0.05, 0.2, 0.47, 0.085, panelHex);
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

/** The weaver's stripes: a warm red, a sage and a mustard, each with the cream between (as the yard awning's). */
const AWNING_STRIPES: readonly number[] = [0xa4574a, 0x7f9a7c, 0xc79a45];
const AWNING_CREAM = 0xefe3cc;

/**
 * An awning: a striped canvas on two posts, sloping down toward the front with a scalloped valance,
 * the back rail lashed to a third, taller pair of posts. A shop front's shade, or a stall's, standing
 * on its own; folk wait under it out of the sun.
 */
export const awning: Kit = {
  id: 'awning',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 72;
    const rnd = seeded(seed);
    const main = AWNING_STRIPES[seed % AWNING_STRIPES.length]!;
    const stripes = Array.from({ length: 5 }, (_, i) => vary(i % 2 === 0 ? main : AWNING_CREAM, rnd, 0.4));
    const post = vary(palette.timber, rnd, 0.4);
    const x0 = -0.3;
    const w = 0.12;
    const backY = 0.56;
    const frontY = 0.44;
    const dropY = 0.39;
    const B = -0.18;
    const D = 0.2;
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    s.levels(
      () => {
        s.surface(SURFACE.woodGrain);
        for (const x of [-0.29, 0.29]) {
          s.rbox(x - 0.025, 0, D - 0.04, x + 0.025, 0.02, D, palette.stone, 0.006);
          beam(s, [x, 0, D - 0.02], [x, frontY, D - 0.02], 0.012, post);
          s.rbox(x - 0.025, 0, B - 0.025, x + 0.025, 0.02, B + 0.025, palette.stone, 0.006);
          beam(s, [x, 0, B], [x, backY + 0.02, B], 0.012, post);
        }
        beam(s, [-0.3, backY, B], [0.3, backY, B], 0.01, post);
        beam(s, [-0.3, frontY, D - 0.02], [0.3, frontY, D - 0.02], 0.009, post);
        s.surface(SURFACE.awning);
        stripes.forEach((hex, i) => {
          const xa = x0 + i * w;
          const xb = xa + w;
          panel(s, [xa, backY, B], [xb, backY, B], [xb, frontY, D], [xa, frontY, D], hex);
          panel(s, [xa, frontY, D], [xb, frontY, D], [xb, dropY, D + 0.004], [xa, dropY, D + 0.004], hex);
          // The scallop: a small point under each stripe.
          s.tri(
            [xa, dropY, D + 0.004],
            [xb, dropY, D + 0.004],
            [(xa + xb) / 2, dropY - 0.03, D + 0.004],
            hex,
            [0, 0, 1],
          );
        });
      },
      () => {
        s.surface(SURFACE.woodGrain);
        for (const x of [-0.29, 0.29]) {
          farBox(s, x - 0.012, 0, D - 0.032, x + 0.012, frontY, D - 0.008, post, 'bk');
          farBox(s, x - 0.012, 0, B - 0.012, x + 0.012, backY, B + 0.012, post, 'bk');
        }
        s.surface(SURFACE.awning);
        stripes.forEach((hex, i) => {
          const xa = x0 + i * w;
          const xb = xa + w;
          s.quad([xa, backY, B], [xb, backY, B], [xb, frontY, D], [xa, frontY, D], hex, [0, 1, 0.4]);
          s.quad([xa, frontY, D], [xb, frontY, D], [xb, dropY, D], [xa, dropY, D], hex, [0, 0, 1]);
        });
      },
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
};

/** Where the candle stand's glass sits (its light's anchor and its flame). */
const GLASS: [number, number, number, number, number, number] = [-0.032, 0.34, -0.032, 0.032, 0.41, 0.032];

/**
 * A candle stand: a short wrought iron stem on three splayed feet, a drip tray, and a candle under a
 * hurricane glass, about half a lantern's height. It lights and rests as the lantern does (the glass
 * is the lamplight's, so `rest: 'unlit'` and `flame: 'off'` read the same), and a stub of a spare
 * candle waits in the tray.
 */
export const candleStand: Kit = {
  id: 'candle-stand',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 73);
    const iron = palette.metal;
    const tray = vary(mixHex(palette.metal, palette.mustard, 0.35), rnd, 0.3);
    const wax = 0xf0e2bc;
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        // Three feet, splayed out from the stem's foot, each ending in a little pad.
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.3;
          const fx = Math.cos(a) * 0.075;
          const fz = Math.sin(a) * 0.075;
          beam(s, [0, 0.07, 0], [fx, 0.008, fz], 0.008, iron);
          s.box(fx - 0.012, 0, fz - 0.012, fx + 0.012, 0.01, fz + 0.012, iron);
        }
        s.cylinder(0, 0, 0.014, 0.011, 0.06, 0.31, iron, 6);
        // A knop halfway up, and the drip tray.
        s.cylinder(0, 0, 0.022, 0.022, 0.17, 0.19, iron, 6);
        s.cylinder(0, 0, 0.065, 0.07, 0.31, 0.34, tray, 8);
      },
      () => {
        farCylinder(s, 0, 0, 0.06, 0.012, 0, 0.08, iron, 3, 0.3, false);
        farCylinder(s, 0, 0, 0.016, 0.012, 0.08, 0.31, iron, 4, Math.PI / 4, false);
        farCylinder(s, 0, 0, 0.065, 0.07, 0.31, 0.34, tray, 6);
      },
    );
    s.surface(SURFACE.plain);
    // The spare stub in the tray, near only.
    s.levels(
      () => s.cylinder(0.045, 0.012, 0.009, 0.009, 0.34, 0.37, wax, 5),
      () => undefined,
    );
    // The hurricane glass: lit, waiting for the lamplighter, or dark resting unlit, as the lantern's.
    lampGlass(s, ...GLASS, opts, (b, ...a) => farBox(b, ...a, 'bt'));
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => s.cylinder(0, 0, 0.04, 0.03, 0.41, 0.425, iron, 6),
      () => farCylinder(s, 0, 0, 0.04, 0.03, 0.41, 0.425, iron, 4, Math.PI / 4),
    );
    s.surface(SURFACE.plain);
    return s.build();
  },
  anchors: () => ({ lights: [[0, 0.375, 0]], flames: [flameBox(...GLASS)] }),
};
