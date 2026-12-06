// P6E: the valley's wild animals, in the farm animals' family (kits/animals.ts): soft low-poly
// blobs, a few parts each that the wildlife layer moves with instance matrices. Facing +z,
// standing on y 0, in tile units. A roe deer is about 0.55 long (its head and its legs swing about
// the neck and the hips), a rabbit 0.16 (one piece: it hops and sits up whole), a fox 0.45 with a
// full brush (the body in one piece, the legs swing), a gray heron 0.55 tall (one piece standing,
// and a wing that flaps about the shoulder in flight), a starling a small dark dart.
import type { BufferGeometry } from 'three';
import { seeded, ShapeBuilder, vary, type V3 } from '../geometry';

export const WILD_KINDS = ['deer', 'rabbit', 'fox', 'heron', 'starling'] as const;
export type WildKind = (typeof WILD_KINDS)[number];

export interface WildArt {
  /** The body (and for the rabbit, fox, heron and starling, everything but legs and wings). */
  body: BufferGeometry;
  /** The deer's head and neck, swinging about `neck`. */
  head?: BufferGeometry;
  /** One leg, used four times, each swinging about its hip. */
  leg?: BufferGeometry;
  /** The heron's right wing, hinged at x 0 (mirrored for the left). */
  wing?: BufferGeometry;
  hips: V3[];
  neck: V3;
  /** The wing's shoulder, right side (mirrored in x for the left). */
  shoulder: V3;
  /** Ground covered by one full stride, tiles. */
  stride: number;
  /** Radius for a soft ground shadow (0 for none). */
  shadow: number;
}

function leg(len: number, r: number, hex: number, hoof: number): BufferGeometry {
  const s = new ShapeBuilder();
  // A thicker thigh to the knee, then a slim shank.
  s.cylinder(0, 0, r * 0.95, r * 1.5, -len * 0.45, 0, hex, 6);
  s.cylinder(0, 0, r * 0.7, r * 0.95, -len, -len * 0.45, hex, 5);
  s.cylinder(0, 0, r * 0.75, r * 0.7, -len, -len + len * 0.14, hoof, 5);
  return s.build(false);
}

function deer(): WildArt {
  const coat = 0xa8744a;
  const pale = 0xe9dcc4;
  const dark = 0x3a2a20;
  const rnd = seeded(611);
  const body = new ShapeBuilder();
  const back = vary(coat, rnd, 0.35);
  // A rounder barrel: chest, belly and haunch overlapping, a darker back and a pale belly.
  body.blob(0, 0.34, 0.08, 0.08, 0.085, 0.1, coat, 1, rnd, 0.03, back);
  body.blob(0, 0.335, -0.02, 0.085, 0.088, 0.12, coat, 1, rnd, 0.03, back);
  body.blob(0, 0.345, -0.12, 0.08, 0.085, 0.09, coat, 1, rnd, 0.03, back);
  body.blob(0, 0.29, 0.0, 0.06, 0.045, 0.14, pale, 1);
  // The white rump and a scut of a tail.
  body.blob(0, 0.35, -0.19, 0.06, 0.06, 0.03, 0xf4efe4, 0);
  body.blob(0, 0.39, -0.21, 0.018, 0.022, 0.015, coat, 0);
  const head = new ShapeBuilder();
  // A slim neck up and forward from the shoulders, the head on it, big pointed ears, a dark nose.
  head.blob(0, 0.41, 0.19, 0.034, 0.06, 0.038, coat, 1);
  head.blob(0, 0.47, 0.22, 0.027, 0.05, 0.03, coat, 1);
  head.blob(0, 0.525, 0.25, 0.034, 0.036, 0.048, coat, 1);
  head.blob(0, 0.505, 0.295, 0.021, 0.021, 0.03, pale, 0);
  head.blob(0, 0.51, 0.325, 0.011, 0.01, 0.008, dark, 0);
  for (const sx of [-1, 1]) {
    const a: V3 = [sx * 0.018, 0.545, 0.24];
    const b: V3 = [sx * 0.03, 0.565, 0.225];
    const tip: V3 = [sx * 0.075, 0.61, 0.215];
    const mid: V3 = [sx * 0.05, 0.575, 0.245];
    head.tri(a, mid, tip, coat, [0, 0.3, 1]).tri(a, tip, b, coat, [0, 0.3, 1]);
    head.tri(mid, a, tip, dark, [0, 0.2, -1]).tri(tip, a, b, dark, [0, 0.2, -1]);
    head.blob(sx * 0.026, 0.535, 0.275, 0.008, 0.009, 0.006, 0x14100e, 0);
  }
  return {
    body: body.build(),
    head: head.build(false),
    leg: leg(0.27, 0.016, coat, dark),
    hips: [
      [0.045, 0.28, 0.13],
      [-0.045, 0.28, 0.13],
      [0.045, 0.28, -0.13],
      [-0.045, 0.28, -0.13],
    ],
    neck: [0, 0.38, 0.17],
    shoulder: [0, 0, 0],
    stride: 0.5,
    shadow: 0.2,
  };
}

function rabbit(): WildArt {
  const coat = 0x9c8468;
  const rnd = seeded(733);
  const s = new ShapeBuilder();
  // Crouched: a round haunch, a smaller chest, the head low and forward, long ears laid back.
  s.blob(0, 0.06, -0.025, 0.05, 0.055, 0.06, coat, 1, rnd, 0.06, vary(coat, rnd, 0.5));
  s.blob(0, 0.06, 0.035, 0.035, 0.045, 0.04, vary(coat, rnd, 0.4), 0);
  s.blob(0, 0.095, 0.07, 0.03, 0.03, 0.035, coat, 1);
  s.blob(0, 0.09, 0.1, 0.006, 0.006, 0.005, 0x3a2e28, 0);
  for (const sx of [-1, 1]) {
    s.blob(sx * 0.014, 0.135, 0.05, 0.009, 0.04, 0.014, coat, 0);
    s.blob(sx * 0.019, 0.1, 0.085, 0.005, 0.006, 0.004, 0x1e1a17, 0);
  }
  s.blob(0, 0.07, -0.09, 0.02, 0.02, 0.018, 0xf7f3ea, 0);
  return { body: s.build(), hips: [], neck: [0, 0, 0], shoulder: [0, 0, 0], stride: 0.3, shadow: 0.08 };
}

function fox(): WildArt {
  const coat = 0xc8642c;
  const pale = 0xf1e6d4;
  const dark = 0x2c2220;
  const rnd = seeded(829);
  const s = new ShapeBuilder();
  s.blob(0, 0.15, 0, 0.06, 0.06, 0.15, coat, 1, rnd, 0.05, vary(coat, rnd, 0.5));
  s.blob(0, 0.14, 0.1, 0.05, 0.055, 0.05, pale, 0);
  // Head: a wedge of a muzzle, white cheeks, tall dark-backed ears.
  s.blob(0, 0.22, 0.17, 0.048, 0.042, 0.045, coat, 1);
  s.blob(0, 0.205, 0.225, 0.022, 0.02, 0.04, pale, 0);
  s.blob(0, 0.21, 0.265, 0.009, 0.008, 0.007, dark, 0);
  for (const sx of [-1, 1]) {
    const bx = sx * 0.026;
    s.tri([bx - 0.014, 0.25, 0.165], [bx + 0.014, 0.25, 0.165], [bx, 0.3, 0.155], coat, [0, 0.2, 1]);
    s.tri([bx + 0.014, 0.25, 0.165], [bx - 0.014, 0.25, 0.165], [bx, 0.3, 0.155], dark, [0, 0.2, -1]);
    s.blob(sx * 0.02, 0.232, 0.205, 0.006, 0.007, 0.004, dark, 0);
  }
  // The brush, low and long, with a white tip.
  s.blob(0, 0.13, -0.2, 0.035, 0.035, 0.09, coat, 0, rnd, 0.08);
  s.blob(0, 0.11, -0.29, 0.024, 0.024, 0.03, pale, 0);
  return {
    body: s.build(),
    leg: leg(0.11, 0.013, dark, dark),
    hips: [
      [0.03, 0.11, 0.09],
      [-0.03, 0.11, 0.09],
      [0.03, 0.11, -0.09],
      [-0.03, 0.11, -0.09],
    ],
    neck: [0, 0, 0],
    shoulder: [0, 0, 0],
    stride: 0.32,
    shadow: 0.14,
  };
}

function heron(): WildArt {
  const gray = 0x9aa0a6;
  const pale = 0xe8e6e0;
  const dark = 0x2a2a2e;
  const legHex = 0x8a7a50;
  const rnd = seeded(947);
  const s = new ShapeBuilder();
  // Long legs, a hunched gray body, the neck in an S, a dagger of a bill.
  for (const sx of [-1, 1]) s.cylinder(sx * 0.02, 0, 0.007, 0.009, 0, 0.24, legHex, 4);
  s.blob(0, 0.31, -0.02, 0.06, 0.07, 0.11, gray, 1, rnd, 0.05, vary(gray, rnd, 0.4));
  s.blob(0, 0.28, -0.13, 0.035, 0.03, 0.06, vary(gray, rnd, 0.6), 0);
  s.blob(0, 0.37, 0.07, 0.025, 0.06, 0.025, pale, 0);
  s.blob(0, 0.45, 0.05, 0.022, 0.05, 0.022, pale, 0);
  s.blob(0, 0.5, 0.075, 0.026, 0.024, 0.032, pale, 1);
  s.blob(0, 0.515, 0.07, 0.027, 0.01, 0.028, dark, 0);
  s.tri([-0.009, 0.5, 0.1], [0.009, 0.5, 0.1], [0, 0.493, 0.19], 0xd8a838, [0, 1, 0]);
  s.tri([0.009, 0.5, 0.1], [-0.009, 0.5, 0.1], [0, 0.488, 0.1], 0xb08828, [0, -1, 0]);
  // The wing: a broad gray plank with dark flight feathers at the tip, hinged at x 0.
  const w = new ShapeBuilder();
  w.box(0, -0.008, -0.07, 0.2, 0.008, 0.07, gray);
  w.box(0.2, -0.007, -0.06, 0.34, 0.007, 0.06, dark);
  return {
    body: s.build(),
    wing: w.build(false),
    hips: [],
    neck: [0, 0, 0],
    shoulder: [0.05, 0.34, 0],
    stride: 0.3,
    shadow: 0.12,
  };
}

function starling(): WildArt {
  const s = new ShapeBuilder();
  const hex = 0x26262c;
  // A dart: swept wings and a short body, seen from below or afar.
  s.tri([0, 0, 0.08], [0.12, 0, -0.03], [0, 0, -0.02], hex, [0, 1, 0]);
  s.tri([0, 0, 0.08], [0, 0, -0.02], [-0.12, 0, -0.03], hex, [0, 1, 0]);
  s.tri([0, 0, 0.08], [0, 0, -0.02], [0.12, 0, -0.03], hex, [0, -1, 0]);
  s.tri([0, 0, 0.08], [-0.12, 0, -0.03], [0, 0, -0.02], hex, [0, -1, 0]);
  s.tri([0.025, 0, -0.02], [-0.025, 0, -0.02], [0, 0, -0.08], hex, [0, 1, 0]);
  return { body: s.build(false), hips: [], neck: [0, 0, 0], shoulder: [0, 0, 0], stride: 1, shadow: 0 };
}

const BUILD: Record<WildKind, () => WildArt> = { deer, rabbit, fox, heron, starling };

/** The parts of one wild animal (built once; the layer clones what it instances). */
export function wildArt(kind: WildKind): WildArt {
  return BUILD[kind]();
}
