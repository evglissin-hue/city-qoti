// The parts are smooth skins from the rigged builder (lofts along a spine, lathes for the legs),
// at two makes from the same forms: `far`, and `near` at twice the rings and slices with a face (eyes
// with a catchlight, nostrils, the inside of an ear), so coming close changes the make, not the animal.
// Sheep, cows and ponies, as parts the renderer animates with instance matrices: a body, a
// head that swings about the neck (grazing, looking up), and one leg geometry used four times, each
// swinging about its hip. Facing +z, standing on y 0, in tile units: a sheep is about 0.4 long, a cow
// 0.7, a pony 0.6. Three coats each. The `sheep`, `cow` and `pony` kits assemble them standing still
// for the gallery and picker portraits.
import { BufferGeometry, Float32BufferAttribute, Matrix4, Uint8BufferAttribute } from 'three';
import type { V3 } from '../geometry';
import { PAINT, RigBuilder, type Channel, type LatheRow } from '../rig';
import { newQuadMatrices, poseQuad, quadLimbs, type LimbShape, type QuadLimbs } from './limbs';
import { quadLeg, quadRest, type QuadLegInit, type QuadLegs } from '../quadGait';
import { COW_MAPS, cowArt } from './cattle';
import { sheepArt, type SheepGuise } from './sheep';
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
  /** The jointed legs (kits/limbs.ts) on their bones (quadGait.ts), where the animal has them. */
  quad?: { legs: QuadLegs; limbs: QuadLimbs };
  /** The tail at the near make, a part of its own hanging from `tailRoot` (far, it is the body's). */
  tail?: BufferGeometry;
  tailRoot?: V3;
  /** The head's pitch about `neck` (+ down) that brings the muzzle to the grass. */
  graze?: number;
}

/** An animal's two makes: `far` as the camera's opening view sees it, `near` the same forms finer, with a face. */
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
 * One part of an animal from the rigged builder's smooth skins, its coat baked into the vertex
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

const PONY_COATS: [coat: number, mane: number][] = [
  [0x8a5a3a, 0x3b2a20],
  [0xd9c8a8, 0x8a7a64],
  [0x755d4a, 0x2a2420],
];

/** A bump along a loft's length: 1 at `at`, falling to 0 a `w` either side. */
const bump = (u: number, at: number, w: number): number => Math.max(0, 1 - ((u - at) / w) * ((u - at) / w));

/**
 * The head's pitch (+ down) about the neck that brings the muzzle to the grass, within reason
 * (a beast that cannot reach stops at 1.25 radians and is drawn with its head as low as it goes).
 */
export function grazeAngle(neck: V3, muzzle: V3): number {
  const y = muzzle[1] - neck[1];
  const z = muzzle[2] - neck[2];
  const r = Math.hypot(y, z);
  const want = 0.014 - neck[1];
  // Turned by t about x the muzzle's height is r cos(t + f) with f = atan2(z, y).
  const t = Math.acos(Math.max(-1, Math.min(1, want / r))) - Math.atan2(z, y);
  return Math.min(1.25, Math.max(0.3, t));
}

/** The parts every farm animal shares: the jointed legs on their bones, the tail as its own part near. */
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
 * A cart pony: a short back, a sloped shoulder, a round croup, legs a good half of his height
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
        face: (_i, _j, ang) => (ang < 1.15 || ang > Math.PI * 2 - 1.15 ? hexOf(0xc05f4c) : null),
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

/** What a beast is wearing or how old it is, beyond its breed (sheep.ts, cattle.ts): plain when absent. */
export type AnimalGuise = SheepGuise | 'calf';

const cache = new Map<string, AnimalArt>();
const turn = new Matrix4();

/**
 * The parts of an animal of one of its breeds (variant 0 to 2) at a level, in a guise it has, cached.
 * `coat` tells beasts of one breed apart where the breed is patched (a cow's map): only the bodies differ, so the
 * rest of a herd stays in the batches it is in.
 */
export function animalArt(
  kind: AnimalKind,
  variant = 0,
  level: AnimalLevel = 'far',
  guise?: AnimalGuise,
  coat = 0,
): AnimalArt {
  const v = variant % 3;
  const map = kind === 'cow' ? coat % COW_MAPS : 0;
  const key = `${kind}:${v}:${level}:${guise ?? (kind === 'sheep' ? 'fleece' : '')}:${map}`;
  let a = cache.get(key);
  if (!a) {
    if (kind === 'cow') {
      a = cowArt(v, level, map, guise === 'calf');
      if (map) {
        const first = animalArt(kind, v, level, guise);
        a = { ...first, body: a.body };
      }
    } else a = kind === 'pony' ? pony(v, level) : sheepArt(v, level, guise as SheepGuise | undefined);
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
  guise?: AnimalGuise,
): BufferGeometry {
  const a = animalArt(kind, variant, level, guise);
  const [nx, ny, nz] = a.neck;
  const parts: BufferGeometry[] = [a.body.clone()];
  turn
    .makeTranslation(nx, ny, nz)
    .multiply(new Matrix4().makeRotationX(graze))
    .multiply(new Matrix4().makeTranslation(-nx, -ny, -nz));
  parts.push(a.head.clone().applyMatrix4(turn));
  if (a.tail) parts.push(a.tail.clone());
  if (a.quad) {
    // Standing square on the jointed legs near, on the one-piece legs far.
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
    // `lod: 'high'` gives the near make; portraits and far views the far one.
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
