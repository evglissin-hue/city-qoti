// P6G: the parts are smooth skins from the rigged builder (lofts along a spine, lathes for the legs),
// at two makes from the same forms: `far`, and `near` at twice the rings and slices with a face (eyes
// with a catchlight, nostrils, the inside of an ear), so coming close changes the make, not the animal.
// C4E: sheep, cows and ponies, as parts the renderer animates with instance matrices: a body, a
// head that swings about the neck (grazing, looking up), and one leg geometry used four times, each
// swinging about its hip. Facing +z, standing on y 0, in tile units: a sheep is about 0.4 long, a cow
// 0.7, a pony 0.6. Three coats each. The `sheep`, `cow` and `pony` kits assemble them standing still
// for the gallery and picker portraits.
import { BufferGeometry, Float32BufferAttribute, Matrix4, Uint8BufferAttribute } from 'three';
import { seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { PAINT, RigBuilder, type Channel, type LatheRow } from '../rig';
import { newQuadMatrices, poseQuad, quadLimbs, type LimbShape, type QuadLimbs } from './limbs';
import { quadLeg, quadRest, type QuadLegInit, type QuadLegs } from '../quadGait';
import type { AnimalKind, Kit } from './types';

export interface AnimalArt {
  body: BufferGeometry;
  head: BufferGeometry;
  leg: BufferGeometry;
  /** Hip (or shoulder) pivots, front left, front right, back left, back right. */
  hips: V3[];
  /** The neck pivot the head swings about. */
  neck: V3;
  /** Ground covered by one full walk cycle, in tiles. */
  stride: number;
  /** Walking pace in tiles per second. */
  pace: number;
  /** Radius for a soft ground shadow. */
  shadow: number;
  /** P11H: the jointed legs (kits/limbs.ts) on their bones (quadGait.ts), where the animal has them. */
  quad?: { legs: QuadLegs; limbs: QuadLimbs };
  /** P11H: the tail at the near make, a part of its own hanging from `tailRoot` (far, it is the body's). */
  tail?: BufferGeometry;
  tailRoot?: V3;
  /** P11H: the head's pitch about `neck` (+ down) that brings the muzzle to the grass. */
  graze?: number;
}

/** P6G: an animal's two makes: `far` as the camera's opening view sees it, `near` the same forms finer, with a face. */
export type AnimalLevel = 'far' | 'near';

export interface Tints {
  fur: number;
  light: number;
}

export const FUR: Channel = { hex: 0xffffff, paint: PAINT.fur };
export const LIGHT: Channel = { hex: 0xffffff, paint: PAINT.furLight };
export const hexOf = (hex: number): Channel => ({ hex });
const EYE = 0x1e1815;
const GLINT = 0xfbf8f0;
export const ss = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const unit = (v: V3): V3 => {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * P6G: one part of an animal from the rigged builder's smooth skins, its coat baked into the vertex
 * colors for the plain kit material. The near make has twice the rings and slices of the builder's
 * own; the far one four fifths of its slices and none of the small things.
 */
export function part(
  level: AnimalLevel,
  tints: Tints,
  make: (b: RigBuilder, near: boolean) => void,
): BufferGeometry {
  const b = new RigBuilder();
  if (level === 'near') b.fine = 2;
  else b.segScale = 0.8;
  make(b, level === 'near');
  return b.build(0.3, { cloth: 0xffffff, fur: tints.fur, furLight: tints.light });
}

/** A leg from the pivot at y 0 down to -len: a soft taper with a knee's hint, and a hoof or paw. */
export function legPart(
  level: AnimalLevel,
  tints: Tints,
  len: number,
  r: number,
  foot: number,
  paw = false,
): BufferGeometry {
  return part(level, tints, (b, near) => {
    // A round haunch up inside the body (so no open top shows as it swings), a slim shank, and a
    // hoof (or a soft paw) a touch wider than it. The far make keeps the haunch, the shank and the foot.
    const profile: [number, number][] = !near
      ? [
          [0.3, 0],
          [0, 1.3],
          [-0.55, 0.86],
          [-0.84, paw ? 0.84 : 0.8],
          [-1, 0.92],
        ]
      : paw
        ? [
            [0.34, 0],
            [0.2, 1.05],
            [0, 1.3],
            [-0.3, 1.06],
            [-0.6, 0.84],
            [-0.84, 0.8],
            [-0.93, 0.98],
            [-1, 0.86],
          ]
        : [
            [0.3, 0],
            [0.18, 1.05],
            [0, 1.3],
            [-0.28, 1.1],
            [-0.52, 0.88],
            [-0.78, 0.76],
            [-0.85, 0.86],
            [-1, 0.92],
          ];
    const rows: LatheRow[] = profile.map(([y, k]) => ({ y: y * len, rx: r * k, rz: r * k }));
    rows.push({ y: -len, rx: 0, rz: 0 });
    const footFrom = near ? 6 : 3;
    // Four to an animal: the near leg takes its roundness from more slices, not the doubled make.
    b.fine = 1;
    b.lathe({ rows, seg: near ? 10 : 6, face: (i) => (i >= footFrom ? hexOf(foot) : undefined) });
  });
}

/** An eye: up close a dark bead with a catchlight (on a paler ring where the face is dark); far off a dot. */
export function eye(b: RigBuilder, near: boolean, c: V3, normal: V3, r: number, ring?: number): void {
  const n = unit(normal);
  if (!near) {
    b.nub(c, [r, r, r], hexOf(ring ?? EYE));
    return;
  }
  const u = unit([n[2], 0, -n[0]]);
  if (ring !== undefined) b.dome(c, n, u, r * 1.45, r * 1.45, r * 0.35, 10, 2, hexOf(ring));
  b.dome(c, n, u, r, r * 1.08, r * 0.55, 10, 3, hexOf(EYE));
  const up: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const hi: V3 = [
    c[0] + (u[0] * 0.3 + up[0] * 0.4) * r + n[0] * r * 0.47,
    c[1] + (u[1] * 0.3 + up[1] * 0.4) * r + n[1] * r * 0.47,
    c[2] + (u[2] * 0.3 + up[2] * 0.4) * r + n[2] * r * 0.47,
  ];
  b.dome(hi, n, u, r * 0.34, r * 0.34, r * 0.1, 6, 1, hexOf(GLINT));
}

/** A leaf of an ear out to the side: from its root to its tip, flat, a pink inside up close. */
export function leafEar(
  b: RigBuilder,
  near: boolean,
  root: V3,
  mid: V3,
  tip: V3,
  w: number,
  t: number,
  ch: Channel,
  inner?: number,
): void {
  b.loft({
    rings: [
      { p: root, rx: w * 0.55, ry: t },
      { p: mid, rx: w, ry: t },
      { p: tip, rx: 0, ry: 0 },
    ],
    seg: 6,
    side: [0, 0, 1],
    face: () => ch,
  });
  if (near && inner !== undefined) {
    const f = (a: V3, k: number): V3 => [a[0], a[1] - t * 0.2, a[2] + w * k];
    b.loft({
      rings: [
        { p: f(root, 0.25), rx: w * 0.3, ry: t * 0.9 },
        { p: f(mid, 0.3), rx: w * 0.62, ry: t * 0.9 },
        {
          p: [tip[0] * 0.9 + mid[0] * 0.1, tip[1] * 0.9 + mid[1] * 0.1 - t * 0.2, tip[2] + w * 0.2],
          rx: 0,
          ry: 0,
        },
      ],
      seg: 6,
      side: [0, 0, 1],
      face: () => hexOf(inner),
    });
  }
}

const SHEEP_COATS: [wool: number, face: number][] = [
  [0xf1ebdc, 0x3b3229],
  [0xe6dccb, 0x2e2722],
  [0x6b5e50, 0x2a2420],
];
const COW_COATS: [base: number, patch: number, nose: number][] = [
  [0xf3ecdc, 0x8a4f2e, 0xdcb4a8],
  [0xf3ecdc, 0x2e2a28, 0xd6b2a8],
  [0xc28a54, 0xa06a3c, 0xe2c8b4],
];
const PONY_COATS: [coat: number, mane: number][] = [
  [0x8a5a3a, 0x3b2a20],
  [0xd9c8a8, 0x8a7a64],
  [0x5a4636, 0x2a2420],
];

/** A fleece's lumps at a place on the barrel: along it (0 to 1) and round it, -1 to 1. */
function fleece(u: number, a: number): number {
  // A few broad soft lumps, as felted wool: three or so along the back and round each side.
  return (
    0.7 * Math.cos(u * 10.5 + 0.6) * Math.cos(a * 3 + 0.4) + 0.3 * Math.cos(u * 6 + 2) * Math.cos(a * 2 + 1.3)
  );
}

/** A bump along a loft's length: 1 at `at`, falling to 0 a `w` either side. */
const bump = (u: number, at: number, w: number): number => Math.max(0, 1 - ((u - at) / w) * ((u - at) / w));

/**
 * P11H: the head's pitch (+ down) about the neck that brings the muzzle to the grass, within reason
 * (a beast that cannot reach stops at 1.25 radians and is drawn with its head as low as it goes).
 */
function grazeAngle(neck: V3, muzzle: V3): number {
  const y = muzzle[1] - neck[1];
  const z = muzzle[2] - neck[2];
  const r = Math.hypot(y, z);
  const want = 0.014 - neck[1];
  // Turned by t about x the muzzle's height is r cos(t + f) with f = atan2(z, y).
  const t = Math.acos(Math.max(-1, Math.min(1, want / r))) - Math.atan2(z, y);
  return Math.min(1.25, Math.max(0.3, t));
}

/** P11H: the parts every farm animal shares: the jointed legs on their bones, the tail as its own part near. */
function farmArt(o: {
  level: AnimalLevel;
  tints: Tints;
  body: (b: RigBuilder, near: boolean) => void;
  head: (b: RigBuilder, near: boolean) => void;
  tail: (b: RigBuilder, near: boolean) => void;
  tailRoot: V3;
  legs: QuadLegs;
  fore: LimbShape;
  hind: LimbShape;
  neck: V3;
  /** The muzzle's tip, for an animal that grazes (the cart pony, in its collar, does not). */
  muzzle?: V3;
  stride: number;
  pace: number;
  shadow: number;
}): AnimalArt {
  const near = o.level === 'near';
  // Far the tail is the body's; near it is a part that hangs from its root and switches.
  const body = part(o.level, o.tints, (b, n) => {
    o.body(b, n);
    if (!n) o.tail(b, n);
  });
  const limbs = quadLimbs(o.level, o.tints, o.legs, o.fore, o.hind, { shareUpper: true });
  return {
    body,
    head: part(o.level, o.tints, o.head),
    leg: limbs.whole,
    hips: o.legs.map((l) => [...l.pivot] as V3),
    neck: o.neck,
    stride: o.stride,
    pace: o.pace,
    shadow: o.shadow,
    quad: { legs: o.legs, limbs },
    tail: near ? part(o.level, o.tints, o.tail) : undefined,
    tailRoot: o.tailRoot,
    graze: o.muzzle ? grazeAngle(o.neck, o.muzzle) : undefined,
  };
}

/** Four legs: a pair of forelegs and a pair of hind legs at their places. */
function fourLegs(
  x: number,
  zf: number,
  zh: number,
  fore: Omit<QuadLegInit, 'x' | 'z'>,
  hind: Omit<QuadLegInit, 'x' | 'z'>,
): QuadLegs {
  return [
    quadLeg({ x, z: zf, ...fore }),
    quadLeg({ x: -x, z: zf, ...fore }),
    quadLeg({ x, z: zh, ...hind }),
    quadLeg({ x: -x, z: zh, ...hind }),
  ];
}

/**
 * P11H: a sheep as it stands: a deep, blocky body in its fleece (felted lumps, a flat belly that
 * hangs no lower than a sheep's does) on fine dark legs, a little more than two fifths of its height;
 * the neck in its wool; a long dark face with a Roman nose, a skull's planes (a flat brow, the eyes
 * set in it, a jaw below the cheek), ears out flat and a topknot of wool; a docked tail.
 */
function sheep(variant: number, level: AnimalLevel): AnimalArt {
  const [wool, face] = SHEEP_COATS[variant % SHEEP_COATS.length]!;
  // The dark face and legs are the coat; the wool is its light.
  const tints: Tints = { fur: face, light: wool };
  const hoof = 0x1e1a17;
  const leg: LimbShape = {
    top: 0.026,
    depth: 1.2,
    joint: 0.0118,
    shank: 0.0072,
    foot: 'cloven',
    footColor: hoof,
    footR: 0.0098,
    seg: 8,
    farSeg: 4,
  };
  return farmArt({
    level,
    tints,
    body: (b, near) => {
      const lumps = near ? 0.08 : 0.06;
      b.loft({
        rings: [
          { p: [0, 0.248, -0.222], rx: 0, ry: 0 },
          { p: [0, 0.252, -0.204], rx: 0.07, ry: 0.076 },
          { p: [0, 0.24, -0.15], rx: 0.116, ry: 0.104 },
          { p: [0, 0.229, -0.05], rx: 0.124, ry: 0.108 },
          { p: [0, 0.229, 0.05], rx: 0.121, ry: 0.106 },
          { p: [0, 0.238, 0.125], rx: 0.104, ry: 0.098 },
          { p: [0, 0.254, 0.168], rx: 0.068, ry: 0.074 },
          { p: [0, 0.262, 0.186], rx: 0, ry: 0 },
        ],
        seg: 10,
        // The fleece's lumps; a flatter belly, as a shorn sheep's barrel sits inside it.
        radial: (u, a) => (1 + lumps * fleece(u, a)) * (1 - 0.06 * Math.max(0, -Math.cos(a)) ** 2),
        tint: (_n, p) => {
          const u = (p[2] + 0.222) / 0.408;
          const a = Math.atan2(p[0], p[1] - 0.24);
          return { t: 1, shade: 0.9 + 0.1 * ss(-0.6, 0.5, fleece(u, a)) };
        },
      });
    },
    tail: (b, near) => {
      // A docked tail in its wool, hanging over the breech.
      b.loft({
        rings: [
          { p: [0, 0.292, -0.196], rx: 0.02, ry: 0.02 },
          { p: [0, 0.274, -0.221], rx: 0.025, ry: 0.023 },
          { p: [0, 0.24, -0.229], rx: 0.021, ry: 0.019 },
          { p: [0, 0.214, -0.225], rx: 0, ry: 0 },
        ],
        seg: 6,
        radial: near ? (u, a) => 1 + 0.1 * fleece(u * 0.4, a) : undefined,
        face: () => LIGHT,
      });
    },
    tailRoot: [0, 0.288, -0.2],
    head: (b, near) => {
      // The neck in its wool, forward and up out of the chest.
      b.loft({
        rings: [
          { p: [0, 0.238, 0.08], rx: 0.074, ry: 0.084 },
          { p: [0, 0.262, 0.15], rx: 0.066, ry: 0.076 },
          { p: [0, 0.29, 0.2], rx: 0.05, ry: 0.058 },
          { p: [0, 0.306, 0.226], rx: 0, ry: 0 },
        ],
        seg: near ? 8 : 6,
        radial: (u, a) => 1 + (near ? 0.07 : 0.05) * fleece(u * 0.6 + 0.3, a),
        face: () => LIGHT,
      });
      // The face: a skull behind the eyes, the cheek and jaw below them, a long bridge to the muzzle.
      b.loft({
        rings: [
          { p: [0, 0.334, 0.198], rx: 0, ry: 0 },
          { p: [0, 0.332, 0.21], rx: 0.03, ry: 0.031 },
          { p: [0, 0.322, 0.233], rx: 0.038, ry: 0.041 },
          { p: [0, 0.304, 0.262], rx: 0.032, ry: 0.038 },
          { p: [0, 0.284, 0.288], rx: 0.025, ry: 0.031 },
          { p: [0, 0.268, 0.308], rx: 0.022, ry: 0.025 },
          { p: [0, 0.258, 0.322], rx: 0.018, ry: 0.019 },
          { p: [0, 0.253, 0.329], rx: 0, ry: 0 },
        ],
        seg: near ? 9 : 8,
        // A flat brow, a Roman nose along the bridge, the jaw deeper under the cheek.
        radial: (u, a) =>
          1 -
          0.07 * Math.max(0, Math.cos(a)) ** 4 * bump(u, 0.25, 0.2) +
          0.07 * Math.max(0, Math.cos(a)) ** 2 * bump(u, 0.62, 0.2) +
          0.08 * Math.max(0, -Math.cos(a)) * bump(u, 0.35, 0.22),
        tint: (_n, p) => ({ t: 0.14 * ss(0.3, 0.326, p[2]) }),
      });
      // A topknot of wool on the poll.
      b.ellipsoid([0, 0.337, 0.216], [0.04, 0.022, 0.032], near ? 8 : 6, near ? 3 : 2, () => LIGHT);
      for (const s of [-1, 1]) {
        leafEar(
          b,
          near,
          [s * 0.03, 0.327, 0.214],
          [s * 0.062, 0.32, 0.21],
          [s * 0.09, 0.309, 0.205],
          0.016,
          0.006,
          FUR,
          0x8a6a62,
        );
        eye(b, near, [s * 0.0365, 0.316, 0.243], [s * 0.85, 0.35, 0.35], 0.0068, 0x7a6a58);
        if (near) {
          // The brow over the eye, and a nostril's comma.
          b.ellipsoid([s * 0.031, 0.324, 0.244], [0.009, 0.005, 0.011], 6, 2, () => FUR);
          b.dome(
            [s * 0.0095, 0.262, 0.32],
            unit([s * 0.35, 0.15, 1]),
            [1, 0, 0],
            0.004,
            0.0026,
            0.0011,
            6,
            1,
            hexOf(0x14100e),
          );
        }
      }
      if (near)
        b.tube(
          [
            [-0.011, 0.253, 0.314],
            [0, 0.2505, 0.321],
            [0.011, 0.253, 0.314],
          ],
          [0.0014, 0.0014, 0.0014],
          4,
          hexOf(0x14100e),
        );
    },
    // Fine legs: the forelegs nearly straight, the hind in a shallow Z, the hock a third of the way up.
    legs: fourLegs(
      0.058,
      0.112,
      -0.135,
      { upper: 0.098, lower: 0.074, bend: 1, rest: [0.2, -0.15] },
      { upper: 0.112, lower: 0.07, bend: -1, rest: [-0.36, 0.2] },
    ),
    fore: leg,
    hind: leg,
    neck: [0, 0.235, 0.1],
    muzzle: [0, 0.253, 0.329],
    stride: 0.19,
    pace: 0.18,
    shadow: 0.22,
  });
}

/**
 * P11H: a cow as she stands: a level back from the withers to the hook bones and pins, a deep barrel,
 * an udder, the brisket and a dewlap; legs about half her height; a long head with a broad flat brow,
 * the eyes set out at its corners, the cheek and jaw, a wide wet muzzle, short horns and ears out
 * flat; a tail that hangs to the hocks in a switch. Patches of her own.
 */
function cow(variant: number, level: AnimalLevel): AnimalArt {
  const [base, patch, nose] = COW_COATS[variant % COW_COATS.length]!;
  const tints: Tints = { fur: base, light: patch };
  const rnd = seeded(variant * 43 + 11);
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
  // Patches: a few soft-edged islands over the back and flanks, their own on each cow.
  const patches = (p: V3): number => {
    const f =
      Math.sin(p[2] * 13 + ph[0]!) +
      Math.sin(p[1] * 21 + p[0] * 8 + ph[1]!) +
      Math.sin((p[2] - p[0]) * 9 + ph[2]!) * 0.8 +
      Math.sin(p[0] * 15 + ph[3]!) * 0.5;
    return ss(0.55, 0.85, f);
  };
  const HORN = 0xe8dcc0;
  const hoof = 0x3b3229;
  const leg: LimbShape = {
    top: 0.05,
    depth: 1.25,
    joint: 0.024,
    shank: 0.0145,
    foot: 'cloven',
    footColor: hoof,
    footR: 0.019,
    seg: 8,
    knob: false,
  };
  return farmArt({
    level,
    tints,
    body: (b, near) => {
      b.loft({
        rings: [
          { p: [0, 0.395, -0.338], rx: 0, ry: 0 },
          { p: [0, 0.4, -0.318], rx: 0.07, ry: 0.076 },
          { p: [0, 0.388, -0.27], rx: 0.118, ry: 0.1 },
          { p: [0, 0.37, -0.19], rx: 0.142, ry: 0.118 },
          { p: [0, 0.35, -0.07], rx: 0.158, ry: 0.13 },
          { p: [0, 0.35, 0.05], rx: 0.155, ry: 0.128 },
          { p: [0, 0.36, 0.15], rx: 0.13, ry: 0.118 },
          { p: [0, 0.362, 0.222], rx: 0.094, ry: 0.104 },
          { p: [0, 0.356, 0.262], rx: 0, ry: 0 },
        ],
        seg: 9,
        // A level back, the ribs' spring, a round belly; the hindquarters squarer than the barrel; the
        // hook bones at the hips and the pins either side of the tail head, what makes a cow a cow.
        radial: (u, a) => {
          const w = a > Math.PI ? Math.PI * 2 - a : a;
          const hook = 0.12 * bump(u, 0.375, 0.09) * Math.max(0, Math.cos((w - 0.95) * 2.2)) ** 4;
          const pin = 0.09 * bump(u, 0.17, 0.07) * Math.max(0, Math.cos((w - 0.45) * 2.5)) ** 4;
          return (
            (1 - 0.06 * Math.max(0, Math.cos(a)) ** 2) * (1 + 0.04 * Math.sin(a) ** 2 * bump(u, 0.25, 0.15)) +
            hook +
            pin
          );
        },
        tint: (_n, p) => ({ t: patches(p) }),
      });
      // The brisket, deep between the forelegs.
      b.ellipsoid([0, 0.27, 0.19], [0.07, 0.05, 0.07], 6, 2, () => FUR);
      // The udder, and its four teats close up.
      b.ellipsoid([0, 0.228, -0.17], [0.056, 0.042, 0.07], 7, 2, () => hexOf(nose));
      if (near)
        for (const [x, z] of [
          [0.024, -0.14],
          [-0.024, -0.14],
          [0.024, -0.2],
          [-0.024, -0.2],
        ] as const)
          b.tube(
            [
              [x, 0.2, z],
              [x, 0.176, z],
            ],
            [0.0065, 0.005],
            5,
            hexOf(nose),
          );
    },
    tail: (b, near) => {
      // From the tail head between the pins, hanging to the hocks in a switch.
      b.tube(
        [
          [0, 0.44, -0.318],
          [0, 0.415, -0.342],
          [0, 0.33, -0.348],
          [0, 0.235, -0.342],
        ],
        [0.013, 0.011, 0.0082, 0.0072],
        4,
        FUR,
      );
      b.loft({
        rings: [
          { p: [0, 0.24, -0.342], rx: 0.008, ry: 0.008 },
          { p: [0, 0.205, -0.341], rx: 0.019, ry: 0.019 },
          { p: [0, 0.165, -0.338], rx: 0.015, ry: 0.015 },
          { p: [0, 0.135, -0.335], rx: 0, ry: 0 },
        ],
        seg: 5,
        radial: near ? (u, a) => 1 + 0.14 * Math.cos(a * 3) * u : undefined,
        face: () => LIGHT,
      });
    },
    tailRoot: [0, 0.438, -0.318],
    head: (b, near) => {
      // The neck, forward from the shoulders, with the dewlap under it down to the brisket.
      b.loft({
        rings: [
          { p: [0, 0.34, 0.1], rx: 0.095, ry: 0.12 },
          { p: [0, 0.368, 0.19], rx: 0.082, ry: 0.104 },
          { p: [0, 0.385, 0.265], rx: 0.064, ry: 0.08 },
          { p: [0, 0.4, 0.305], rx: 0.055, ry: 0.066 },
        ],
        seg: 7,
        tint: (_n, p) => ({ t: patches(p) }),
      });
      b.loft({
        rings: [
          { p: [0, 0.325, 0.29], rx: 0, ry: 0 },
          { p: [0, 0.31, 0.262], rx: 0.02, ry: 0.03 },
          { p: [0, 0.285, 0.215], rx: 0.026, ry: 0.042 },
          { p: [0, 0.268, 0.17], rx: 0.028, ry: 0.038 },
          { p: [0, 0.265, 0.13], rx: 0, ry: 0 },
        ],
        seg: 5,
        side: [1, 0, 0],
        face: () => FUR,
      });
      // The long face: the poll, a broad flat brow at the eyes, the cheek and jaw, a wide muzzle.
      b.loft({
        rings: [
          { p: [0, 0.452, 0.302], rx: 0, ry: 0 },
          { p: [0, 0.449, 0.316], rx: 0.055, ry: 0.044 },
          { p: [0, 0.433, 0.348], rx: 0.064, ry: 0.06 },
          { p: [0, 0.406, 0.388], rx: 0.051, ry: 0.06 },
          { p: [0, 0.379, 0.426], rx: 0.041, ry: 0.052 },
          { p: [0, 0.357, 0.457], rx: 0.048, ry: 0.047 },
          { p: [0, 0.346, 0.477], rx: 0.045, ry: 0.035 },
          { p: [0, 0.341, 0.489], rx: 0, ry: 0 },
        ],
        seg: 9,
        // The brow flat, the face dished below the eyes, the jaw's round under the cheek.
        radial: (u, a) =>
          1 -
          0.08 * Math.max(0, Math.cos(a)) ** 4 * bump(u, 0.3, 0.25) -
          0.05 * Math.sin(a) ** 2 * bump(u, 0.55, 0.15) +
          0.09 * Math.max(0, -Math.cos(a)) * bump(u, 0.4, 0.2),
        face: (i) => (i >= 5 ? hexOf(nose) : undefined),
        tint: (_n, p) => ({
          t: variant === 2 ? 0 : ss(0.0, 0.03, p[0]) * ss(0.36, 0.38, p[1]) * ss(0.4, 0.37, p[2]),
        }),
      });
      // A tuft on the poll between the horns.
      b.ellipsoid([0, 0.457, 0.312], [0.04, 0.02, 0.03], 6, 2, () => LIGHT);
      for (const s of [-1, 1]) {
        leafEar(
          b,
          near,
          [s * 0.054, 0.437, 0.322],
          [s * 0.098, 0.432, 0.318],
          [s * 0.134, 0.42, 0.312],
          0.025,
          0.01,
          FUR,
          0xd9a59c,
        );
        b.tube(
          [
            [s * 0.038, 0.452, 0.316],
            [s * 0.072, 0.467, 0.322],
            [s * 0.088, 0.494, 0.334],
            [s * 0.083, 0.512, 0.35],
          ],
          [0.0122, 0.0094, 0.006, 0],
          5,
          hexOf(HORN),
        );
        eye(b, near, [s * 0.058, 0.428, 0.356], [s * 0.9, 0.28, 0.3], 0.0092);
        if (near) {
          // The brow ridge over the eye, a lash line and a nostril in the wet muzzle.
          b.ellipsoid([s * 0.054, 0.438, 0.356], [0.012, 0.006, 0.016], 5, 1, () => FUR);
          b.dome(
            [s * 0.019, 0.352, 0.48],
            unit([s * 0.35, 0.3, 1]),
            [1, 0, 0],
            0.0075,
            0.0052,
            0.0016,
            7,
            1,
            hexOf(0x9a6a64),
          );
        }
      }
    },
    legs: fourLegs(
      0.088,
      0.165,
      -0.215,
      { upper: 0.17, lower: 0.122, bend: 1, rest: [0.18, -0.12] },
      { upper: 0.19, lower: 0.115, bend: -1, rest: [-0.4, 0.22] },
    ),
    fore: leg,
    hind: leg,
    neck: [0, 0.3, 0.15],
    muzzle: [0, 0.341, 0.489],
    stride: 0.22,
    pace: 0.15,
    shadow: 0.34,
  });
}

/**
 * P11H: a cart pony: a short back, a sloped shoulder, a round croup, legs a good half of his height
 * on whole hooves; an arched neck with its crest and mane, a wedge of a head with a round jowl, a
 * flat face to a soft muzzle, the ears up; a full tail. The collar, its hames and a saddle pad.
 */
function pony(variant: number, level: AnimalLevel): AnimalArt {
  const [coat, mane] = PONY_COATS[variant % PONY_COATS.length]!;
  // The coat with a white blaze (and the dun's socks) as its light.
  const tints: Tints = { fur: coat, light: 0xf7f4ec };
  const MANE = hexOf(mane);
  const hoof = 0x2a2420;
  const leg: LimbShape = {
    top: 0.038,
    depth: 1.25,
    joint: 0.019,
    shank: 0.0112,
    foot: 'hoof',
    footColor: hoof,
    footR: 0.017,
    seg: 8,
    sock: variant === 1 ? 0.32 : undefined,
  };
  return farmArt({
    level,
    tints,
    body: (b, near) => {
      b.loft({
        rings: [
          { p: [0, 0.34, -0.252], rx: 0, ry: 0 },
          { p: [0, 0.345, -0.232], rx: 0.058, ry: 0.07 },
          { p: [0, 0.336, -0.175], rx: 0.094, ry: 0.098 },
          { p: [0, 0.318, -0.08], rx: 0.1, ry: 0.094 },
          { p: [0, 0.312, 0.03], rx: 0.1, ry: 0.093 },
          { p: [0, 0.32, 0.12], rx: 0.09, ry: 0.098 },
          { p: [0, 0.326, 0.185], rx: 0.066, ry: 0.086 },
          { p: [0, 0.318, 0.218], rx: 0, ry: 0 },
        ],
        seg: 10,
        // A round croup and quarters behind, a deep girth, the back short and a little dipped.
        radial: (u, a) =>
          (1 - 0.04 * Math.max(0, Math.cos(a)) ** 2) * (1 + 0.05 * Math.sin(a) ** 2 * bump(u, 0.22, 0.18)),
      });
      // The shoulder's slope down the side to the point of the shoulder.
      if (near)
        for (const s of [-1, 1])
          b.loft({
            rings: [
              { p: [s * 0.05, 0.4, 0.1], rx: 0, ry: 0 },
              { p: [s * 0.062, 0.37, 0.13], rx: 0.03, ry: 0.012 },
              { p: [s * 0.068, 0.31, 0.175], rx: 0.034, ry: 0.016 },
              { p: [s * 0.06, 0.27, 0.19], rx: 0, ry: 0 },
            ],
            seg: 4,
            side: [0, 0, 1],
            face: () => FUR,
          });
      // The harness collar round the base of the neck, leaning forward with it; brass hames on top.
      const at = (a: number): V3 => [
        Math.cos(a) * 0.072,
        0.418 + Math.sin(a) * 0.086,
        0.232 - Math.sin(a) * 0.04,
      ];
      const lean = unit([0, 0.04, 0.086]);
      const [n, sides, thick] = [near ? 16 : 10, near ? 6 : 4, 0.0125];
      const round = new Map<string, V3>();
      const on = (i: number, j: number): V3 => {
        const c = at((i / n) * Math.PI * 2);
        const out = unit([c[0], c[1] - 0.418, c[2] - 0.232]);
        const t = (j / sides) * Math.PI * 2;
        const d: V3 = [
          out[0] * Math.cos(t) + lean[0] * Math.sin(t),
          out[1] * Math.cos(t) + lean[1] * Math.sin(t),
          out[2] * Math.cos(t) + lean[2] * Math.sin(t),
        ];
        const p: V3 = [c[0] + d[0] * thick, c[1] + d[1] * thick, c[2] + d[2] * thick * 1.5];
        round.set(p.map((v) => v.toFixed(5)).join(','), d);
        return p;
      };
      b.shadeAs((p) => round.get(p.map((v) => v.toFixed(5)).join(',')) ?? null);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < sides; j++) {
          const [p0, p1, p2, p3] = [on(i, j), on(i + 1, j), on(i + 1, j + 1), on(i, j + 1)];
          b.quad(p0, p1, p2, p3, { hex: 0x6b4a30 }, round.get(p0.map((v) => v.toFixed(5)).join(',')));
        }
      b.shadeAs(null);
      b.ellipsoid([0, 0.51, 0.196], [0.014, 0.018, 0.014], 5, 2, () => hexOf(0xd6a73e));
      // A saddle pad over the back.
      b.loft({
        rings: [-0.07, -0.035, 0, 0.035, 0.07].map((z) => ({
          p: [0, 0.318, z] as V3,
          rx: 0.106 - Math.abs(z) * 0.06,
          ry: 0.1 - Math.abs(z) * 0.06,
        })),
        seg: 10,
        face: (_i, _j, ang) => (ang < 1.15 || ang > Math.PI * 2 - 1.15 ? hexOf(0xa8473b) : null),
      });
    },
    tail: (b, near) => {
      // A full tail from the dock, falling nearly to the hocks.
      b.loft({
        rings: [
          { p: [0, 0.395, -0.232], rx: 0.016, ry: 0.016 },
          { p: [0, 0.372, -0.268], rx: 0.03, ry: 0.028 },
          { p: [0, 0.28, -0.292], rx: 0.038, ry: 0.03 },
          { p: [0, 0.18, -0.286], rx: 0.03, ry: 0.025 },
          { p: [0, 0.13, -0.278], rx: 0, ry: 0 },
        ],
        seg: 7,
        radial: near ? (u, a) => 1 + 0.1 * Math.cos(a * 4) * u : undefined,
        face: () => MANE,
      });
    },
    tailRoot: [0, 0.392, -0.232],
    head: (b, near) => {
      // The neck, rising forward in an arch, its crest full along the top.
      b.loft({
        rings: [
          { p: [0, 0.33, 0.12], rx: 0.064, ry: 0.104 },
          { p: [0, 0.4, 0.195], rx: 0.053, ry: 0.086 },
          { p: [0, 0.47, 0.248], rx: 0.045, ry: 0.07 },
          { p: [0, 0.525, 0.282], rx: 0.039, ry: 0.056 },
          { p: [0, 0.56, 0.3], rx: 0.035, ry: 0.048 },
        ],
        seg: 9,
        radial: (u, a) => 1 + 0.1 * Math.max(0, Math.cos(a)) * Math.sin(Math.PI * u),
      });
      // The head: the poll, the brow and eyes, the round jowl, a flat face to the soft muzzle.
      b.loft({
        rings: [
          { p: [0, 0.6, 0.282], rx: 0, ry: 0 },
          { p: [0, 0.595, 0.297], rx: 0.035, ry: 0.04 },
          { p: [0, 0.576, 0.328], rx: 0.043, ry: 0.05 },
          { p: [0, 0.546, 0.363], rx: 0.038, ry: 0.054 },
          { p: [0, 0.511, 0.398], rx: 0.03, ry: 0.039 },
          { p: [0, 0.481, 0.428], rx: 0.029, ry: 0.033 },
          { p: [0, 0.463, 0.449], rx: 0.03, ry: 0.029 },
          { p: [0, 0.453, 0.461], rx: 0.024, ry: 0.021 },
          { p: [0, 0.449, 0.467], rx: 0, ry: 0 },
        ],
        seg: 10,
        radial: (u, a) =>
          1 -
          0.07 * Math.max(0, Math.cos(a)) ** 4 * bump(u, 0.45, 0.3) -
          0.05 * Math.sin(a) ** 2 * bump(u, 0.6, 0.15),
        tint: (n, p) => ({
          t: ss(0.016, 0.009, Math.abs(p[0])) * ss(0.2, 0.6, n[1] + n[2] * 0.6) * ss(0.49, 0.47, p[2]),
          shade: 1 - 0.3 * ss(0.445, 0.475, p[2]),
        }),
      });
      for (const s of [-1, 1]) {
        // The jowl, round under the cheek.
        b.ellipsoid([s * 0.021, 0.538, 0.342], [0.022, 0.036, 0.034], 6, 2, () => FUR);
        // Ears up, pointed, a little forward.
        b.tube(
          [
            [s * 0.024, 0.598, 0.3],
            [s * 0.03, 0.628, 0.298],
            [s * 0.032, 0.656, 0.304],
          ],
          [0.0125, 0.009, 0],
          5,
          FUR,
        );
        eye(b, near, [s * 0.0415, 0.573, 0.344], [s * 0.9, 0.3, 0.25], 0.0082);
        if (near)
          b.dome(
            [s * 0.018, 0.462, 0.456],
            unit([s * 0.6, 0.2, 0.8]),
            [0, 0, 1],
            0.0055,
            0.004,
            0.0012,
            6,
            1,
            hexOf(0x241c18),
          );
      }
      // The mane along the crest, and a forelock between the ears.
      b.loft({
        rings: [
          { p: [0, 0.42, 0.115], rx: 0, ry: 0 },
          { p: [0, 0.448, 0.148], rx: 0.016, ry: 0.024 },
          { p: [0, 0.505, 0.205], rx: 0.019, ry: 0.028 },
          { p: [0, 0.555, 0.252], rx: 0.017, ry: 0.026 },
          { p: [0, 0.592, 0.284], rx: 0.015, ry: 0.022 },
          { p: [0, 0.606, 0.298], rx: 0, ry: 0 },
        ],
        seg: 6,
        radial: near ? (u, a) => 1 + 0.16 * Math.cos(u * 26) * Math.max(0, Math.cos(a)) : undefined,
        face: () => MANE,
      });
      b.tube(
        [
          [0, 0.604, 0.298],
          [0, 0.592, 0.33],
          [0, 0.566, 0.352],
        ],
        [0.017, 0.013, 0],
        5,
        MANE,
      );
    },
    legs: fourLegs(
      0.064,
      0.15,
      -0.17,
      { upper: 0.15, lower: 0.126, bend: 1, rest: [0.15, -0.1] },
      { upper: 0.17, lower: 0.12, bend: -1, rest: [-0.42, 0.25] },
    ),
    fore: leg,
    hind: leg,
    neck: [0, 0.33, 0.16],
    stride: 0.3,
    pace: 0.6,
    shadow: 0.3,
  });
}

const cache = new Map<string, AnimalArt>();
const turn = new Matrix4();

/** The parts of an animal in one of its coats (variant 0 to 2) at a level (P6G), cached. */
export function animalArt(kind: AnimalKind, variant = 0, level: AnimalLevel = 'far'): AnimalArt {
  const v = variant % 3;
  const key = `${kind}:${v}:${level}`;
  let a = cache.get(key);
  if (!a) {
    a = kind === 'cow' ? cow(v, level) : kind === 'pony' ? pony(v, level) : sheep(v, level);
    cache.set(key, a);
  }
  return a;
}

/** Parts joined in one geometry with the kit attributes (the rig's own are left behind). */
function join(parts: BufferGeometry[]): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['glow', 1],
  ] as const) {
    const data: number[] = [];
    for (const p of parts) for (const v of p.getAttribute(name).array) data.push(v);
    g.setAttribute(name, new Float32BufferAttribute(data, size));
  }
  const surface: number[] = [];
  for (const p of parts) for (const v of p.getAttribute('surface').array) surface.push(v);
  g.setAttribute('surface', new Uint8BufferAttribute(Uint8Array.from(surface), 1));
  return g;
}

/** All parts merged standing still, with the head pitched by `graze` radians (down when positive). */
export function standingAnimal(
  kind: AnimalKind,
  variant: number,
  graze = 0,
  level: AnimalLevel = 'far',
): BufferGeometry {
  const a = animalArt(kind, variant, level);
  const [nx, ny, nz] = a.neck;
  const parts: BufferGeometry[] = [a.body.clone()];
  turn
    .makeTranslation(nx, ny, nz)
    .multiply(new Matrix4().makeRotationX(graze))
    .multiply(new Matrix4().makeTranslation(-nx, -ny, -nz));
  parts.push(a.head.clone().applyMatrix4(turn));
  if (a.tail) parts.push(a.tail.clone());
  if (a.quad) {
    // P11H: standing square on the jointed legs near, on the one-piece legs far.
    const { legs, limbs } = a.quad;
    const m = poseQuad(legs, limbs, quadRest(legs, 'stand'), new Matrix4(), newQuadMatrices());
    for (let i = 0; i < 4; i++)
      if (level === 'near')
        parts.push(
          (i < 2 ? limbs.upperFore : limbs.upperHind).clone().applyMatrix4(m.upper[i]!),
          limbs.lower.clone().applyMatrix4(m.lower[i]!),
        );
      else parts.push(limbs.whole.clone().applyMatrix4(m.whole[i]!));
  } else for (const [hx, hy, hz] of a.hips) parts.push(a.leg.clone().translate(hx, hy, hz));
  const g = join(parts);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function animalKit(id: AnimalKind): Kit {
  return {
    id,
    kind: 'animal',
    // P6G: `lod: 'high'` gives the near make; portraits and far views the far one.
    build: (opts) =>
      standingAnimal(
        id,
        Math.floor(opts?.seed ?? 0),
        id === 'sheep' ? 0.5 : 0,
        opts?.lod === 'high' ? 'near' : 'far',
      ),
  };
}

export const cowKit = animalKit('cow');
export const ponyKit = animalKit('pony');
export const sheepKit = animalKit('sheep');

/**
 * C5E: a wolf from the forest's edge, merged in one geometry (the agents layer trots it with its
 * instance matrix). Storybook, not menacing: a soft grey coat with a pale chest, a rounded muzzle,
 * pointed ears and a full brush of a tail. Facing +z, about 0.5 long, standing on y 0.
 */
export function wolfGeometry(variant = 0): BufferGeometry {
  const coats: [coat: number, pale: number, dark: number][] = [
    [0x8a8580, 0xd8d0c2, 0x45403b],
    [0x9a8a78, 0xe0d4c0, 0x4f4337],
    [0x6f6d6c, 0xc8c4bc, 0x34312f],
  ];
  const [coat, pale, dark] = coats[variant % coats.length]!;
  const rnd = seeded(variant * 53 + 5);
  const s = new ShapeBuilder();
  // Body and chest.
  s.blob(0, 0.2, -0.02, 0.085, 0.085, 0.19, coat, 1, rnd, 0.06, vary(coat, rnd, 0.4));
  s.blob(0, 0.2, 0.12, 0.075, 0.08, 0.07, pale, 0);
  // Head and muzzle, a little raised.
  s.blob(0, 0.3, 0.2, 0.06, 0.055, 0.06, coat, 1);
  s.blob(0, 0.28, 0.27, 0.03, 0.026, 0.045, pale, 0);
  s.blob(0, 0.288, 0.312, 0.012, 0.01, 0.009, dark, 0);
  for (const sx of [-1, 1]) {
    // Ears: two small pyramids.
    const bx = sx * 0.032;
    s.tri([bx - 0.016, 0.335, 0.2], [bx + 0.016, 0.335, 0.2], [bx, 0.385, 0.19], coat, [0, 0.2, 1]);
    s.tri([bx + 0.016, 0.335, 0.2], [bx - 0.016, 0.335, 0.2], [bx, 0.385, 0.19], dark, [0, 0.2, -1]);
    // Eyes: small dark dots.
    s.blob(sx * 0.024, 0.31, 0.25, 0.007, 0.008, 0.005, dark, 0);
  }
  // Tail: a full brush held low.
  s.blob(0, 0.17, -0.25, 0.04, 0.04, 0.09, coat, 0, rnd, 0.1);
  s.blob(0, 0.14, -0.32, 0.03, 0.03, 0.04, pale, 0);
  // Legs.
  for (const [x, z] of [
    [0.045, 0.1],
    [-0.045, 0.1],
    [0.045, -0.12],
    [-0.045, -0.12],
  ] as const) {
    s.cylinder(x, z, 0.016, 0.02, 0, 0.17, coat, 5);
    s.cylinder(x, z, 0.018, 0.016, 0, 0.025, dark, 5);
  }
  return s.build(false);
}

/**
 * P5E: a dog's parts, as the farm animals' plus a tail that wags about its root. The pets layer
 * trots, sits, flops and sleeps it with instance matrices: the body (rump down when sitting), the
 * head about the neck, one leg four times about its hip, the tail about `tailRoot`.
 */
export interface DogArt extends AnimalArt {
  tail: BufferGeometry;
  /** Where the tail joins the body. */
  tailRoot: V3;
  /** Its breed (0 terrier, 1 collie, 2 spaniel, 3 hound). */
  breed: number;
}

interface Breed {
  /** Body length, leg length and the body's half height, tiles. */
  len: number;
  leg: number;
  girth: number;
  head: number;
  snout: number;
  ears: 'prick' | 'flop' | 'long';
  tail: 'brush' | 'thin' | 'stub';
  /** Two coats: [coat, light (chest, muzzle), dark (saddle, ears, nose)]. */
  coats: [number, number, number][];
}

/** P5E: four village breeds, two coats each (DOG_VARIANTS in all). */
const BREEDS: Breed[] = [
  // A wiry little terrier, tan with a grizzled saddle, or all gray.
  {
    len: 0.2,
    leg: 0.075,
    girth: 0.042,
    head: 0.042,
    snout: 0.032,
    ears: 'prick',
    tail: 'stub',
    coats: [
      [0xc49a64, 0xe8d6b4, 0x5a4a3c],
      [0x9a948c, 0xd6d0c6, 0x4a4642],
    ],
  },
  // A sheepdog, black and white or red and white, with a full brush of a tail.
  {
    len: 0.27,
    leg: 0.1,
    girth: 0.05,
    head: 0.046,
    snout: 0.04,
    ears: 'prick',
    tail: 'brush',
    coats: [
      [0x2e2a28, 0xf3ecdc, 0x1e1a18],
      [0x9a5a34, 0xf3ecdc, 0x5a3420],
    ],
  },
  // A spaniel, liver and white or golden, ears down.
  {
    len: 0.23,
    leg: 0.085,
    girth: 0.048,
    head: 0.046,
    snout: 0.034,
    ears: 'flop',
    tail: 'thin',
    coats: [
      [0x7a4a30, 0xf1e8d8, 0x5a3424],
      [0xd9a860, 0xf3e4c4, 0x9a6a3a],
    ],
  },
  // A long-eared hound, tan with a white chest, or tricolor.
  {
    len: 0.26,
    leg: 0.105,
    girth: 0.044,
    head: 0.044,
    snout: 0.045,
    ears: 'long',
    tail: 'thin',
    coats: [
      [0xc08a4e, 0xf3ecdc, 0x7a5030],
      [0xb07a46, 0xf3ecdc, 0x2e2a28],
    ],
  },
];

/** P5E: how many dog looks there are (breeds times coats). */
export const DOG_VARIANTS = BREEDS.length * 2;

function dog(variant: number, level: AnimalLevel): DogArt {
  const breedIndex = Math.floor(variant / 2) % BREEDS.length;
  const br = BREEDS[breedIndex]!;
  const [coat, light, dark] = br.coats[variant % 2]!;
  const tints: Tints = { fur: coat, light };
  const DARK = hexOf(dark);
  const { len, leg, girth: g, head: hr, snout } = br;
  const by = leg + g * 0.95;
  const saddle = breedIndex === 0 || breedIndex === 3;
  const collie = breedIndex === 1;
  const body = part(level, tints, (b) => {
    b.loft({
      rings: [
        { p: [0, by + g * 0.1, -len * 0.53], rx: 0, ry: 0 },
        { p: [0, by + g * 0.08, -len * 0.44], rx: g * 0.72, ry: g * 0.78 },
        { p: [0, by, -len * 0.22], rx: g * 0.92, ry: g * 0.92 },
        { p: [0, by + g * 0.1, 0], rx: g * 0.84, ry: g * 0.84 },
        { p: [0, by - g * 0.06, len * 0.27], rx: g * 0.96, ry: g * 1.08 },
        { p: [0, by + g * 0.04, len * 0.44], rx: g * 0.78, ry: g * 0.92 },
        { p: [0, by + g * 0.16, len * 0.55], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => {
        // A pale chest and belly; a sheepdog's white ruff; a terrier's or a hound's darker saddle.
        const chest = ss(len * 0.2, len * 0.42, p[2]) * ss(0.35, -0.3, n[1]);
        const belly = ss(-0.45, -0.85, n[1]);
        const ruff = collie ? ss(len * 0.26, len * 0.36, p[2]) : 0;
        const back = saddle
          ? ss(0.25, 0.7, n[1]) * ss(len * 0.34, len * 0.2, Math.abs(p[2] + len * 0.05))
          : 0;
        return { t: Math.max(chest, belly, ruff), shade: 1 - 0.42 * back };
      },
    });
  });
  const hy = by + g * 1.7;
  const hz = len * 0.5 + hr * 0.45;
  const head = part(level, tints, (b, near) => {
    // The neck, up from the shoulders.
    b.loft({
      rings: [
        { p: [0, by + g * 0.35, len * 0.36], rx: g * 0.7, ry: g * 0.8 },
        { p: [0, by + g * 1.0, len * 0.47], rx: g * 0.6, ry: g * 0.68 },
        { p: [0, hy - hr * 0.2, hz - hr * 0.2], rx: hr * 0.72, ry: hr * 0.7 },
      ],
      seg: 8,
      tint: (n) => ({ t: collie ? 1 : ss(0.3, 0.8, n[2]) * ss(0.4, -0.2, n[1]) }),
    });
    // The skull and the muzzle, pale to the nose.
    b.loft({
      rings: [
        { p: [0, hy, hz - hr * 1.02], rx: 0, ry: 0 },
        { p: [0, hy, hz - hr * 0.72], rx: hr * 0.74, ry: hr * 0.7 },
        { p: [0, hy + hr * 0.02, hz], rx: hr, ry: hr * 0.95 },
        { p: [0, hy - hr * 0.14, hz + hr * 0.7], rx: hr * 0.68, ry: hr * 0.66 },
        { p: [0, hy - hr * 0.3, hz + hr * 0.72 + snout * 0.55], rx: hr * 0.47, ry: hr * 0.42 },
        { p: [0, hy - hr * 0.32, hz + hr * 0.7 + snout], rx: hr * 0.38, ry: hr * 0.34 },
        { p: [0, hy - hr * 0.32, hz + hr * 0.82 + snout], rx: 0, ry: 0 },
      ],
      seg: 9,
      tint: (n, p) => ({
        t: Math.max(
          ss(hz + hr * 0.55, hz + hr * 0.85, p[2]),
          // A sheepdog's blaze up the brow.
          collie ? ss(hr * 0.3, hr * 0.12, Math.abs(p[0])) * ss(0.1, 0.6, n[1] + n[2]) : 0,
        ),
      }),
    });
    const nose: V3 = [0, hy - hr * 0.2, hz + hr * 0.74 + snout];
    b.ellipsoid(nose, [hr * 0.2, hr * 0.17, hr * 0.16], 6, 3, () => hexOf(0x231c18));
    if (near)
      b.dome(
        [nose[0] + hr * 0.03, nose[1] + hr * 0.13, nose[2] + hr * 0.1],
        unit([0.1, 0.8, 0.55]),
        [1, 0, 0],
        hr * 0.08,
        hr * 0.05,
        hr * 0.015,
        6,
        1,
        hexOf(0x857770),
      );
    for (const s of [-1, 1]) {
      eye(b, near, [s * hr * 0.47, hy + hr * 0.24, hz + hr * 0.72], [s * 0.5, 0.3, 0.8], hr * 0.15);
      if (br.ears === 'prick') {
        b.tube(
          [
            [s * hr * 0.55, hy + hr * 0.55, hz - hr * 0.15],
            [s * hr * 0.66, hy + hr * 1.1, hz - hr * 0.2],
            [s * hr * 0.72, hy + hr * 1.5, hz - hr * 0.26],
          ],
          [hr * 0.36, hr * 0.26, 0],
          5,
          DARK,
        );
        if (near)
          b.tube(
            [
              [s * hr * 0.56, hy + hr * 0.68, hz + hr * 0.02],
              [s * hr * 0.68, hy + hr * 1.3, hz - hr * 0.12],
            ],
            [hr * 0.17, 0],
            4,
            hexOf(0xc99b8e),
          );
      } else {
        // An ear that hangs: a soft leaf down the side of the head.
        const long = br.ears === 'long' ? 1.5 : 1;
        b.loft({
          rings: [
            { p: [s * hr * 0.74, hy + hr * 0.6, hz - hr * 0.12], rx: hr * 0.26, ry: hr * 0.1 },
            { p: [s * hr * 1.04, hy + hr * 0.1, hz - hr * 0.1], rx: hr * 0.44, ry: hr * 0.14 },
            { p: [s * hr * 1.02, hy - hr * 0.55 * long, hz - hr * 0.02], rx: hr * 0.4, ry: hr * 0.13 },
            { p: [s * hr * 0.94, hy - hr * 0.98 * long, hz + hr * 0.04], rx: 0, ry: 0 },
          ],
          seg: 6,
          side: [0, 0, 1],
          face: () => DARK,
        });
      }
    }
  });
  const tail = part(level, tints, (b) => {
    if (br.tail === 'brush') {
      b.loft({
        rings: [
          { p: [0, 0, 0.004], rx: 0.011, ry: 0.012 },
          { p: [0, 0.012, -0.05], rx: 0.021, ry: 0.025 },
          { p: [0, -0.004, -0.098], rx: 0.017, ry: 0.019 },
          { p: [0, -0.014, -0.128], rx: 0, ry: 0 },
        ],
        seg: 7,
        tint: (_n, p) => ({ t: ss(-0.078, -0.104, p[2]) }),
      });
    } else if (br.tail === 'thin') {
      b.tube(
        [
          [0, -0.004, 0],
          [0, 0.05, -0.008],
          [0, 0.092, -0.002],
        ],
        [0.0105, 0.0075, 0.0045],
        5,
        (i) => (breedIndex === 3 && i === 1 ? LIGHT : FUR),
      );
      b.ellipsoid([0, 0.094, -0.002], [0.0055, 0.008, 0.0055], 5, 2, () => (breedIndex === 3 ? LIGHT : FUR));
    } else {
      b.tube(
        [
          [0, -0.004, 0],
          [0, 0.03, 0],
          [0, 0.05, 0],
        ],
        [0.012, 0.0095, 0],
        5,
        FUR,
      );
    }
  });
  const hipY = leg;
  const hx = g * 0.55;
  const hz2 = len * 0.33;
  return {
    body,
    head,
    leg: legPart(level, tints, leg, 0.011 + g * 0.07, light, true),
    tail,
    hips: [
      [hx, hipY, hz2],
      [-hx, hipY, hz2],
      [hx, hipY, -hz2],
      [-hx, hipY, -hz2],
    ],
    neck: [0, by + g * 0.8, len * 0.42],
    tailRoot: [0, by + g * 0.55, -len * 0.48],
    stride: len * 0.9,
    pace: 0.5,
    shadow: len * 0.6,
    breed: breedIndex,
  };
}

const dogs = new Map<string, DogArt>();

/** P5E: a dog's parts in one of its looks (0 to DOG_VARIANTS - 1) at a level (P6G), cached. */
export function dogArt(variant: number, level: AnimalLevel = 'far'): DogArt {
  const v = ((Math.floor(variant) % DOG_VARIANTS) + DOG_VARIANTS) % DOG_VARIANTS;
  const key = `${v}:${level}`;
  let a = dogs.get(key);
  if (!a) {
    a = dog(v, level);
    dogs.set(key, a);
  }
  return a;
}

/** P6G: a dog standing still, all its parts in one geometry (the gallery and portraits). */
export function standingDog(variant: number, level: AnimalLevel = 'far'): BufferGeometry {
  const a = dogArt(variant, level);
  const parts: BufferGeometry[] = [a.body.clone(), a.head.clone()];
  for (const [hx, hy, hz] of a.hips) parts.push(a.leg.clone().translate(hx, hy, hz));
  parts.push(a.tail.clone().translate(a.tailRoot[0], a.tailRoot[1], a.tailRoot[2]));
  const g = join(parts);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
