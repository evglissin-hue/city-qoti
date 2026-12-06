// P6G: the deer, the rabbit, the fox and the heron are smooth skins at two makes like the farm animals
// (`far`, and `near` up close with eyes and the inside of an ear); the starling is as it was.
// P6E: the valley's wild animals, in the farm animals' family (kits/animals.ts): soft low-poly
// forms, a few parts each that the wildlife layer moves with instance matrices. Facing +z,
// standing on y 0, in tile units. A roe deer is about 0.55 long (its head and its legs swing about
// the neck and the hips), a rabbit 0.16 (one piece: it hops and sits up whole), a fox 0.45 with a
// full brush (the body in one piece, the legs swing), a gray heron 0.55 tall (one piece standing,
// and a wing that flaps about the shoulder in flight), a starling a small dark dart.
import type { BufferGeometry } from 'three';
import { ShapeBuilder, type V3 } from '../geometry';
import { eye, FUR, hexOf, leafEar, legPart, LIGHT, part, ss, type AnimalLevel, type Tints } from './animals';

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

function deer(level: AnimalLevel): WildArt {
  const tints: Tints = { fur: 0xa8744a, light: 0xefe4d0 };
  const dark = 0x3a2a20;
  const body = part(level, tints, (b) => {
    // A slim barrel: a darker back, a pale belly, the white rump and a scut of a tail.
    b.loft({
      rings: [
        { p: [0, 0.35, -0.215], rx: 0, ry: 0 },
        { p: [0, 0.35, -0.185], rx: 0.058, ry: 0.066 },
        { p: [0, 0.342, -0.1], rx: 0.082, ry: 0.088 },
        { p: [0, 0.334, 0.0], rx: 0.084, ry: 0.088 },
        { p: [0, 0.34, 0.09], rx: 0.078, ry: 0.086 },
        { p: [0, 0.355, 0.16], rx: 0.05, ry: 0.064 },
        { p: [0, 0.365, 0.19], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => ({
        t: Math.max(ss(-0.45, -0.85, n[1]), ss(-0.14, -0.19, p[2]) * ss(0.2, -0.3, n[1] - n[2] * 0.6 - 0.6)),
        shade: 1 - 0.14 * ss(0.5, 0.9, n[1]),
      }),
    });
    b.ellipsoid([0, 0.392, -0.208], [0.017, 0.022, 0.015], 5, 2, () => FUR);
  });
  const head = part(level, tints, (b, near) => {
    // A slim neck up and forward, the head on it: a pale muzzle, a dark nose, big ears.
    b.loft({
      rings: [
        { p: [0, 0.365, 0.15], rx: 0.042, ry: 0.058 },
        { p: [0, 0.44, 0.2], rx: 0.03, ry: 0.042 },
        { p: [0, 0.515, 0.238], rx: 0.026, ry: 0.034 },
      ],
      seg: 8,
      tint: (n) => ({ t: 0.7 * ss(0.3, 0.8, n[2] - n[1] * 0.4) }),
    });
    b.loft({
      rings: [
        { p: [0, 0.536, 0.203], rx: 0, ry: 0 },
        { p: [0, 0.534, 0.222], rx: 0.029, ry: 0.03 },
        { p: [0, 0.527, 0.258], rx: 0.034, ry: 0.035 },
        { p: [0, 0.512, 0.298], rx: 0.021, ry: 0.021 },
        { p: [0, 0.507, 0.322], rx: 0.013, ry: 0.012 },
        { p: [0, 0.506, 0.331], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (_n, p) => ({ t: ss(0.282, 0.305, p[2]) }),
    });
    b.ellipsoid([0, 0.509, 0.327], [0.0105, 0.0095, 0.008], 6, 3, () => hexOf(dark));
    for (const s of [-1, 1]) {
      // A doe's ears: short leaves, set a little outward.
      leafEar(
        b,
        near,
        [s * 0.023, 0.545, 0.236],
        [s * 0.052, 0.563, 0.231],
        [s * 0.074, 0.576, 0.226],
        0.021,
        0.006,
        FUR,
        0xe2c4b0,
      );
      eye(b, near, [s * 0.0285, 0.536, 0.272], [s * 0.9, 0.2, 0.4], 0.0075);
    }
  });
  return {
    body,
    head,
    leg: legPart(level, tints, 0.27, 0.0165, dark),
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

function rabbit(level: AnimalLevel): WildArt {
  const tints: Tints = { fur: 0x9c8468, light: 0xf7f3ea };
  const body = part(level, tints, (b, near) => {
    // Crouched: a round haunch, a smaller chest, the head low and forward, long ears laid back.
    b.loft({
      rings: [
        { p: [0, 0.06, -0.088], rx: 0, ry: 0 },
        { p: [0, 0.062, -0.066], rx: 0.04, ry: 0.048 },
        { p: [0, 0.062, -0.022], rx: 0.05, ry: 0.056 },
        { p: [0, 0.06, 0.034], rx: 0.036, ry: 0.045 },
        { p: [0, 0.07, 0.066], rx: 0.022, ry: 0.028 },
        { p: [0, 0.075, 0.082], rx: 0, ry: 0 },
      ],
      seg: 8,
      tint: (n) => ({ t: 0.5 * ss(-0.4, -0.9, n[1]) }),
    });
    b.ellipsoid([0, 0.095, 0.07], [0.03, 0.03, 0.035], 8, 4, () => FUR);
    b.ellipsoid([0, 0.09, 0.1035], [0.0055, 0.005, 0.0045], 5, 2, () => hexOf(0x3a2e28));
    b.ellipsoid([0, 0.07, -0.09], [0.02, 0.02, 0.018], 6, 3, () => LIGHT);
    for (const s of [-1, 1]) {
      b.loft({
        rings: [
          { p: [s * 0.012, 0.115, 0.062], rx: 0.007, ry: 0.006 },
          { p: [s * 0.015, 0.15, 0.042], rx: 0.0105, ry: 0.006 },
          { p: [s * 0.016, 0.176, 0.016], rx: 0, ry: 0 },
        ],
        seg: 6,
        face: () => FUR,
      });
      if (near)
        b.loft({
          rings: [
            { p: [s * 0.012, 0.122, 0.064], rx: 0.004, ry: 0.004 },
            { p: [s * 0.015, 0.15, 0.047], rx: 0.0062, ry: 0.004 },
            { p: [s * 0.016, 0.168, 0.029], rx: 0, ry: 0 },
          ],
          seg: 5,
          face: () => hexOf(0xd9a59c),
        });
      eye(b, near, [s * 0.0215, 0.101, 0.086], [s * 0.85, 0.2, 0.45], 0.0052);
    }
  });
  return { body, hips: [], neck: [0, 0, 0], shoulder: [0, 0, 0], stride: 0.3, shadow: 0.08 };
}

function fox(level: AnimalLevel): WildArt {
  const tints: Tints = { fur: 0xc8642c, light: 0xf1e6d4 };
  const dark = 0x2c2220;
  const body = part(level, tints, (b, near) => {
    b.loft({
      rings: [
        { p: [0, 0.15, -0.16], rx: 0, ry: 0 },
        { p: [0, 0.152, -0.132], rx: 0.044, ry: 0.048 },
        { p: [0, 0.15, -0.04], rx: 0.06, ry: 0.06 },
        { p: [0, 0.148, 0.06], rx: 0.058, ry: 0.062 },
        { p: [0, 0.162, 0.126], rx: 0.04, ry: 0.05 },
        { p: [0, 0.172, 0.156], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => ({ t: Math.max(ss(-0.5, -0.9, n[1]), ss(0.05, 0.11, p[2]) * ss(0.25, -0.3, n[1])) }),
    });
    // The head: a wedge of a muzzle, white cheeks, tall dark-tipped ears.
    b.loft({
      rings: [
        { p: [0, 0.222, 0.122], rx: 0, ry: 0 },
        { p: [0, 0.222, 0.143], rx: 0.04, ry: 0.037 },
        { p: [0, 0.22, 0.176], rx: 0.048, ry: 0.042 },
        { p: [0, 0.211, 0.216], rx: 0.027, ry: 0.024 },
        { p: [0, 0.208, 0.25], rx: 0.014, ry: 0.013 },
        { p: [0, 0.208, 0.266], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => ({ t: ss(0.18, 0.21, p[2]) * ss(0.35, -0.2, n[1]) }),
    });
    b.ellipsoid([0, 0.2105, 0.2635], [0.0085, 0.0075, 0.007], 6, 3, () => hexOf(dark));
    for (const s of [-1, 1]) {
      const bx = s * 0.026;
      b.tube(
        [
          [bx, 0.246, 0.166],
          [bx * 1.1, 0.277, 0.161],
          [bx * 1.15, 0.304, 0.156],
        ],
        [0.0165, 0.0115, 0],
        5,
        (i) => (i === 1 ? hexOf(dark) : FUR),
      );
      eye(b, near, [s * 0.0225, 0.233, 0.203], [s * 0.6, 0.3, 0.75], 0.006);
    }
    // The brush, low and long, with a white tip.
    b.loft({
      rings: [
        { p: [0, 0.142, -0.135], rx: 0.016, ry: 0.016 },
        { p: [0, 0.134, -0.2], rx: 0.036, ry: 0.036 },
        { p: [0, 0.121, -0.262], rx: 0.03, ry: 0.03 },
        { p: [0, 0.111, -0.318], rx: 0, ry: 0 },
      ],
      seg: 8,
      tint: (_n, p) => ({ t: ss(-0.262, -0.284, p[2]) }),
    });
  });
  return {
    body,
    leg: legPart(level, { fur: dark, light: dark }, 0.11, 0.0115, dark, true),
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

function heron(level: AnimalLevel): WildArt {
  const tints: Tints = { fur: 0x9aa0a6, light: 0xe8e6e0 };
  const dark = 0x2a2a2e;
  const body = part(level, tints, (b, near) => {
    // Long legs, a hunched gray body, the neck in an S, a dark crown, a dagger of a bill.
    for (const sx of [-1, 1])
      b.tube(
        [
          [sx * 0.02, 0, 0],
          [sx * 0.02, 0.25, 0],
        ],
        [0.0065, 0.0085],
        5,
        hexOf(0x8a7a50),
      );
    b.loft({
      rings: [
        { p: [0, 0.272, -0.192], rx: 0, ry: 0 },
        { p: [0, 0.282, -0.13], rx: 0.03, ry: 0.03 },
        { p: [0, 0.306, -0.03], rx: 0.058, ry: 0.068 },
        { p: [0, 0.326, 0.05], rx: 0.044, ry: 0.054 },
        { p: [0, 0.34, 0.092], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => ({
        t: 0.6 * ss(0.0, 0.07, p[2]) * ss(0.3, -0.3, n[1]),
        shade: 1 - 0.18 * ss(-0.08, -0.16, p[2]),
      }),
    });
    b.tube(
      [
        [0, 0.33, 0.058],
        [0, 0.392, 0.086],
        [0, 0.444, 0.05],
        [0, 0.492, 0.062],
      ],
      [0.023, 0.0185, 0.016, 0.018],
      6,
      LIGHT,
    );
    b.ellipsoid([0, 0.5, 0.075], [0.0245, 0.0225, 0.032], 8, 4, (_x, ny) =>
      ny > 0.45 ? hexOf(dark) : LIGHT,
    );
    // The crown's plume, laid back.
    b.tube(
      [
        [0, 0.518, 0.056],
        [0, 0.512, 0.03],
        [0, 0.494, 0.008],
      ],
      [0.006, 0.0045, 0],
      4,
      hexOf(dark),
    );
    b.tube(
      [
        [0, 0.499, 0.098],
        [0, 0.495, 0.145],
        [0, 0.49, 0.192],
      ],
      [0.0095, 0.006, 0],
      5,
      hexOf(0xd8a838),
    );
    if (near)
      for (const s of [-1, 1]) eye(b, true, [s * 0.021, 0.506, 0.09], [s * 0.9, 0.15, 0.4], 0.0042, 0xe8c040);
  });
  // The wing: broad and gray, dark flight feathers at the tip, hinged at x 0.
  const wing = part(level, tints, (b) => {
    b.loft({
      rings: [
        { p: [0, 0, 0], rx: 0.062, ry: 0.008 },
        { p: [0.11, 0, 0], rx: 0.072, ry: 0.009 },
        { p: [0.21, 0, -0.004], rx: 0.064, ry: 0.007 },
        { p: [0.3, 0, -0.012], rx: 0.045, ry: 0.005 },
        { p: [0.345, 0, -0.018], rx: 0, ry: 0 },
      ],
      seg: 6,
      side: [0, 0, 1],
      face: (i) => (i >= 2 ? hexOf(dark) : undefined),
    });
  });
  return { body, wing, hips: [], neck: [0, 0, 0], shoulder: [0.05, 0.34, 0], stride: 0.3, shadow: 0.12 };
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

const BUILD: Record<WildKind, (level: AnimalLevel) => WildArt> = { deer, rabbit, fox, heron, starling };
const built = new Map<string, WildArt>();

/**
 * The parts of one wild animal at a make (P6G: `far`, or `near` up close; the starling has one),
 * built once; the layer clones what it instances.
 */
export function wildArt(kind: WildKind, level: AnimalLevel = 'far'): WildArt {
  const key = `${kind}:${kind === 'starling' ? 'far' : level}`;
  let a = built.get(key);
  if (!a) {
    a = BUILD[kind](level);
    built.set(key, a);
  }
  return a;
}
