// P6B: the land around the village. The pieces of an old field system that the countryside layer
// lays along its seeded patchwork: a dry-stone wall and a field gate (hedges are P5B's hedgerow).
// Look only, never sim state. One tile long on local x, centered on the origin, base at y = 0,
// sized next to a 0.3 tile resident. `opts.seed` picks a variant; `opts.lod` 'low' is the far one.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import type { Kit } from './types';

/** Field stone: a pale weathered grey, cooler than the village's dressed stone, lichen on the cope. */
const FIELD_STONE = 0xb7b6ab;
const LICHEN = 0xc4c39a;
const MOSS = 0x76864c;
const GATE_WOOD = 0xa08e74;

/** One lift of a wall on local x, from `y0` up to `y1` (each given at both ends), battered. */
function lift(
  s: ShapeBuilder,
  x0: number,
  x1: number,
  ya0: number,
  ya1: number,
  yb0: number,
  yb1: number,
  foot: number,
  top: number,
  hex: number,
  hexTop?: number,
): void {
  const a: V3 = [x0, ya0, foot];
  const b: V3 = [x1, ya1, foot];
  const c: V3 = [x1, yb1, top];
  const d: V3 = [x0, yb0, top];
  const e: V3 = [x0, ya0, -foot];
  const f: V3 = [x1, ya1, -foot];
  const g: V3 = [x1, yb1, -top];
  const h: V3 = [x0, yb0, -top];
  s.quad(a, b, c, d, hex, [0, 0.3, 1]);
  s.quad(f, e, h, g, hex, [0, 0.3, -1]);
  if (hexTop !== undefined) s.quad(d, c, g, h, hexTop, [0, 1, 0]);
  s.quad(e, a, d, h, hex, [-1, 0, 0]);
  s.quad(b, f, g, c, hex, [1, 0, 0]);
}

/**
 * A dry-stone field wall, one tile on local x: a battered body in two or three lifts of slightly
 * different stone, and a cope of upright stones, uneven as they always are. Far, one prism.
 */
export const fieldWall: Kit = {
  id: 'field-wall',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 31);
    const low = opts?.lod === 'low';
    const s = new ShapeBuilder();
    s.surface(SURFACE.plain);
    const stone = vary(FIELD_STONE, rnd, 0.8);
    const h = 0.17 + rnd() * 0.02;
    if (low) {
      // Far, pale stone with a light top: a wall reads as a thin light line, never a dark scratch.
      const pale = mixHex(stone, 0xd8d6c8, 0.15);
      lift(s, -0.5, 0.5, 0, 0, h + 0.03, h + 0.03, 0.07, 0.05, pale, mixHex(pale, 0xe6e3d2, 0.3));
      return s.build(false);
    }
    // The body in runs of stone, each a shade of its own and darker in its lower lift (damp, and
    // in the wall's own shade); the tops step a little.
    const runs = 6;
    let x = -0.5;
    let hPrev = h;
    for (let i = 0; i < runs; i++) {
      const x1 = i === runs - 1 ? 0.5 : x + 1 / runs + (rnd() - 0.5) * 0.05;
      const hNext = i === runs - 1 ? h : h + (rnd() - 0.5) * 0.02;
      const c = vary(mixHex(stone, rnd() < 0.25 ? MOSS : LICHEN, rnd() * 0.22), rnd, 2.2);
      const mid = 0.075 + rnd() * 0.03;
      const waist = 0.058 - (0.022 * mid) / h;
      lift(s, x, x1, 0, 0, mid, mid, 0.058, waist, mixHex(c, 0x55554c, 0.3));
      lift(s, x, x1, mid, mid, hPrev, hNext, waist, 0.036, c, mixHex(c, 0x6d6a60, 0.2));
      x = x1;
      hPrev = hNext;
    }
    // The cope: upright stones along the top, leaning a little, the odd one missing.
    const copes = 8;
    for (let i = 0; i < copes; i++) {
      if (rnd() < 0.08) continue;
      const cx = -0.5 + (i + 0.5) / copes + (rnd() - 0.5) * 0.02;
      const w = 0.036 + rnd() * 0.016;
      const ch = 0.035 + rnd() * 0.03;
      const lean = (rnd() - 0.5) * 0.03;
      const c = vary(mixHex(stone, LICHEN, 0.25 + rnd() * 0.4), rnd, 1.6);
      const y0 = h - 0.012;
      const t = 0.04;
      s.quad(
        [cx - w, y0, t],
        [cx + w, y0, t],
        [cx + w + lean, y0 + ch, t * 0.7],
        [cx - w + lean, y0 + ch, t * 0.7],
        c,
        [0, 0.2, 1],
      );
      s.quad(
        [cx + w, y0, -t],
        [cx - w, y0, -t],
        [cx - w + lean, y0 + ch, -t * 0.7],
        [cx + w + lean, y0 + ch, -t * 0.7],
        c,
        [0, 0.2, -1],
      );
      s.quad(
        [cx - w + lean, y0 + ch, t * 0.7],
        [cx + w + lean, y0 + ch, t * 0.7],
        [cx + w + lean, y0 + ch, -t * 0.7],
        [cx - w + lean, y0 + ch, -t * 0.7],
        mixHex(c, LICHEN, 0.3),
        [0, 1, 0],
      );
    }
    return s.build(false);
  },
};

/**
 * A five-bar field gate between two posts, one tile on local x, left a little ajar in spirit only:
 * weathered grey wood, a diagonal brace. Far, the posts and one pale band.
 */
export const fieldGate: Kit = {
  id: 'field-gate',
  kind: 'nature',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 37);
    const low = opts?.lod === 'low';
    const s = new ShapeBuilder();
    s.surface(SURFACE.woodGrain);
    const wood = vary(GATE_WOOD, rnd, 0.6);
    const post = mixHex(wood, palette.timber, 0.45);
    for (const x of [-0.46, 0.46]) s.box(x - 0.028, 0, -0.028, x + 0.028, 0.25, 0.028, post, 'b');
    if (low) {
      s.box(-0.43, 0.05, -0.008, 0.43, 0.2, 0.008, mixHex(wood, 0x6f7a4e, 0.35), 'blr');
      return s.build(false);
    }
    for (let i = 0; i < 5; i++) {
      const y = 0.045 + i * 0.038;
      s.box(-0.43, y, -0.008, 0.43, y + 0.018, 0.008, vary(wood, rnd, 0.8), 'lr');
    }
    // The stiles at each end of the gate and the brace across it.
    for (const x of [-0.42, 0.4]) s.box(x, 0.035, -0.011, x + 0.022, 0.225, 0.011, wood, 'b');
    const y0 = 0.05;
    const y1 = 0.21;
    s.quad([-0.4, y0, 0.012], [-0.37, y0, 0.012], [0.4, y1, 0.012], [0.37, y1, 0.012], wood, [0, 0, 1]);
    s.quad([-0.37, y0, -0.012], [-0.4, y0, -0.012], [0.37, y1, -0.012], [0.4, y1, -0.012], wood, [0, 0, -1]);
    return s.build(false);
  },
};
