// How the valley's birds beat their wings, as plain sums; the birds layer and the gallery's beasts page both ask this
// module, so what the page shows is what the valley does. (How they go on their feet is `poseFowl`, kits/fowl.ts.)
//
// A wing is not a board on a hinge. On the way down it is spread and its leading edge is low, and the hand, which has the air
// to push, lags behind the arm and bends up; on the way up it is drawn in and back with its leading edge high, and the
// hand trails down. So every beat here is a lift at the shoulder and, a little after it, a bend on out to the tip, a sweep and
// a twist. The body answers: it rises as the wings go down.
import { setWings, type Flex } from './flex';
import type { FlierKind } from './kits/birdPaint';

export interface WingStyle {
  /** The wing's lift at the middle of a beat, and how far it goes either side of that (rad). */
  mid: number;
  beat: number;
  /** How far the hand bends behind the arm, how far the wing is drawn back on the way up, how far it is twisted. */
  bend: number;
  sweep: number;
  twist: number;
  /** How far the body rises and falls with it (a share of the wing's length). */
  heave: number;
  /** The wing held still to glide: its lift, its bend and its sweep. */
  glide: readonly [lift: number, bend: number, sweep: number];
}

export type Winged = FlierKind | 'stork';

export const WING_STYLES: Record<Winged, WingStyle> = {
  swallow: {
    mid: 0.1,
    beat: 0.72,
    bend: 0.42,
    sweep: 0.75,
    twist: 0.3,
    heave: 0.05,
    glide: [0.12, -0.2, 0.35],
  },
  goose: {
    mid: 0.12,
    beat: 0.5,
    bend: 0.62,
    sweep: 0.38,
    twist: 0.28,
    heave: 0.05,
    glide: [0.1, -0.12, 0.1],
  },
  rook: { mid: 0.14, beat: 0.6, bend: 0.5, sweep: 0.5, twist: 0.3, heave: 0.07, glide: [0.2, -0.05, 0.15] },
  kestrel: {
    mid: 0.28,
    beat: 0.42,
    bend: 0.36,
    sweep: 0.45,
    twist: 0.3,
    heave: 0.03,
    glide: [0.16, 0.02, 0.15],
  },
  owl: { mid: 0.2, beat: 0.62, bend: 0.55, sweep: 0.42, twist: 0.3, heave: 0.08, glide: [0.22, 0.05, 0.05] },
  robin: { mid: 0.1, beat: 0.95, bend: 0.4, sweep: 0.9, twist: 0.35, heave: 0.08, glide: [0.05, -0.1, 1.4] },
  stork: { mid: 0.12, beat: 0.46, bend: 0.6, sweep: 0.3, twist: 0.24, heave: 0.05, glide: [0.09, 0.2, 0] },
};

const TAU = Math.PI * 2;

/**
 * Writes the bend of a bird's wings (`at`: its art's `wing`) at `phase` of a beat (cycles; 0 the top of it) with `power` (1 beating,
 * 0 gliding), drawn back along its body by `fold` (1 shut, as a swallow does to dive), and gives how far the body is
 * lifted by it (tiles, at the art's own size).
 */
export function beatWings(
  kind: Winged,
  at: { x: number; y: number; length: number },
  phase: number,
  power: number,
  out: Flex,
  fold = 0,
): number {
  const s = WING_STYLES[kind];
  const a = phase * TAU;
  // (The way down takes a little longer than the way up.)
  const w = a + 0.22 * Math.sin(a);
  const [c, d] = [Math.cos(w), Math.sin(w)];
  const mix = (glide: number, beat: number): number => glide + (beat - glide) * power;
  const up = Math.max(0, -d);
  const lift = mix(s.glide[0], s.mid + s.beat * c);
  const bend = mix(s.glide[1], s.bend * (0.86 * d - 0.3 * c - 0.12));
  const sweep = mix(s.glide[2], 0.12 * s.sweep + s.sweep * up * up);
  const twist = s.twist * power * (d - 0.15);
  setWings(
    out,
    at.x,
    at.y,
    at.length,
    lift * (1 - 0.6 * fold),
    bend * (1 - fold),
    sweep + 1.7 * fold,
    twist * (1 - fold),
  );
  return -s.heave * at.length * c * power;
}
