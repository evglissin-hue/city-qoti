// The jointed leg every four-legged animal stands on, and the matrices that pose it.
//
// A leg is two parts from the rigged builder, each hanging straight down from its own pivot: the
// upper from the shoulder or hip (its top buried in the body, so no open end shows as it swings) to
// a ball at the joint, and the lower from a ball at the joint (a knee or a hock, with a knob behind)
// down a fine cannon and fetlock to a hoof (whole or cloven) or a paw with toes, its sole on the
// bone's end. The balls make the joint close at any bend. `whole` is one leg in its standing shape
// for far away. Bones, angles and ranges are quadGait.ts's `QuadLeg`s; the shape is a `LimbShape`.
//
// The one call: `quadLimbs(level, tints, legs, fore, hind)` gives the parts; then each frame
// `poseQuad(legs, limbs, quadGait(legs, 'walk', phase, stride), base, out)` writes the body's, the
// head's and the parts' matrices. Pools: upperFore, upperHind and lower (four times) near; far, one
// upper for all four (scaled to each bone), the lower, and `whole` past the jointed distance.
import { Matrix4, type BufferGeometry } from 'three';
import { clearFlex, flexMatrix, newFlex, setJoint, type Flex } from '../flex';
import type { V3 } from '../geometry';
import { PAINT, type Channel, type LatheRow, type RigBuilder } from '../rig';
import {
  quadCenter,
  quadPivot,
  restFoot,
  type QV,
  type QuadLeg,
  type QuadLegs,
  type QuadPose,
} from '../quadGait';
import { hexOf, part, ss, type AnimalLevel, type Tints } from './animals';
import { Hide, type Mark, type Paint } from './coat';

/** How a leg looks (tiles). The bones' lengths come from its `QuadLeg`. */
export interface LimbShape {
  /** The upper part's radius at its top (a haunch, a forearm's muscle), at the joint's ball, and the cannon's. */
  top: number;
  joint: number;
  shank: number;
  /** The upper's depth front to back over its width at the top (a haunch is deep and flat): 1 round. */
  depth?: number;
  /** How far the upper reaches up above the pivot, inside the body. Default twice `top`. */
  bury?: number;
  foot: 'hoof' | 'cloven' | 'paw';
  /** The hoof's or paw's color, and its radius (default 1.25 times the cannon's). */
  footColor: number;
  footR?: number;
  /** The share of the upper from its top in the coat's light (a sheep's wool, a pony's paler stocking is `sock`). */
  light?: number;
  /** The share of the lower from the foot up in the light coat (white socks). */
  sock?: number;
  /** The near make's slices round a leg (default 10), and the far make's (default 5). */
  seg?: number;
  farSeg?: number;
  /** The knob behind the joint at the near make (default true). */
  knob?: boolean;
}

/** How the parts are shared. `shareUpper`: one upper for all four legs at the near make too (one pool fewer). */
export interface QuadLimbOptions {
  shareUpper?: boolean;
}

/** The parts of an animal's legs at one make, and the bone lengths each was built for. */
export interface QuadLimbs {
  upperFore: BufferGeometry;
  /** The same geometry as `upperFore` at the far make (one pool for all four uppers). */
  upperHind: BufferGeometry;
  lower: BufferGeometry;
  /** One leg in its standing shape from the pivot to the ground, for far away (all four, scaled). */
  whole: BufferGeometry;
  built: { upperFore: number; upperHind: number; lower: number; whole: number };
  /** Where the lower part turns above its foot (a fetlock, a pastern): how high over the sole, and how softly (tiles). None: the foot is fixed to its bone. */
  fetlock?: { up: number; band: number };
}

/**
 * Where a head's own mesh (the neck and the head) turns a second time: at the poll, `at` (y, z), everything past it the
 * way `way` points (radians in the yz plane, from +z up), eased in over `band` tiles either side.
 */
export interface Poll {
  at: [y: number, z: number];
  way: number;
  band: number;
}

const FUR_SOFT: Channel = { hex: 0xffffff, paint: PAINT.fur, soft: true };

function upperPart(b: RigBuilder, near: boolean, len: number, s: LimbShape): void {
  const top = s.top;
  const j = s.joint;
  const d = s.depth ?? 1;
  const bury = s.bury ?? top * 2;
  // From a round top inside the body, the muscle's fullness in its upper half, tapering to the ball.
  const rows: [number, number, number][] = near
    ? [
        [bury, 0, 0],
        [bury * 0.7, top * 0.75, top * 0.75 * d],
        [0, top, top * d],
        [-len * 0.3, top * 0.96, top * 0.98 * d],
        [-len * 0.6, (top + j) * 0.5, (top * d + j) * 0.5],
        [-len * 0.85, j * 1.02, j * 1.05],
        [-len, j, j],
        [-len - j * 0.7, j * 0.72, j * 0.72],
        [-len - j, 0, 0],
      ]
    : [
        [bury, 0, 0],
        [0, top, top * d],
        [-len * 0.55, (top + j) * 0.5, (top * d + j) * 0.5],
        [-len, j, j],
        [-len - j, 0, 0],
      ];
  b.fine = 1;
  b.lathe({
    rows: rows.map(([y, rx, rz]) => ({ y, rx, rz })),
    seg: near ? (s.seg ?? 10) : (s.farSeg ?? 5),
    tint: s.light
      ? (_n, p) => ({ t: ss(-len * (s.light! + 0.12), -len * (s.light! - 0.12), p[1]) })
      : undefined,
  });
}

function lowerPart(b: RigBuilder, near: boolean, len: number, s: LimbShape): void {
  const j = s.joint;
  const k = s.shank;
  const fr = s.footR ?? k * 1.25;
  const paw = s.foot === 'paw';
  const sole = -len;
  const footTop = sole + fr * (paw ? 1.1 : 1.3);
  const sock = s.sock ?? 0;
  const tint = sock
    ? (_n: V3, p: V3) => ({ t: ss(sole + len * (sock + 0.08), sole + len * (sock - 0.08), p[1]) })
    : undefined;
  // The ball at the joint, the cannon fine and straight, the fetlock's knob, the pastern.
  const rows: [number, number, number][] = near
    ? [
        [j, 0, 0],
        [j * 0.7, j * 0.72, j * 0.72],
        [0, j * 1.02, j * 1.06],
        [-len * 0.16, k * 1.2, k * 1.3],
        [-len * 0.32, k, k * 1.12],
        [(footTop + -len * 0.32) / 2, k * 0.96, k * 1.06],
        [footTop + fr * 0.55, k * 1.22, k * 1.25],
        [footTop + fr * 0.1, k * 1.02, k * 1.02],
        [footTop - fr * 0.2, 0, 0],
      ]
    : [
        [j, 0, 0],
        [0, j, j],
        [-len * 0.35, k, k * 1.1],
        [footTop + fr * 0.4, k * 1.12, k * 1.15],
        [footTop - fr * 0.2, 0, 0],
      ];
  b.fine = 1;
  b.lathe({
    rows: rows.map(([y, rx, rz]) => ({ y, rx, rz })),
    seg: near ? (s.seg ?? 10) : (s.farSeg ?? 5),
    tint,
  });
  // A knob behind the joint (the point of the hock, the back of the knee).
  if (near && s.knob !== false)
    b.ellipsoid([0, j * 0.35, -j * 0.72], [j * 0.55, j * 0.7, j * 0.5], 6, 3, () => FUR_SOFT);
  foot(b, near, sole, footTop, fr, s);
}

function foot(b: RigBuilder, near: boolean, sole: number, top: number, fr: number, s: LimbShape): void {
  const ch = hexOf(s.footColor);
  const h = top - sole;
  if (s.foot === 'paw') {
    // A soft pad a little longer than wide, and at the near make four toes along its front.
    const rows: LatheRow[] = [
      { y: top, rx: 0, rz: 0 },
      { y: top - h * 0.25, rx: fr * 0.8, rz: fr * 0.9 },
      { y: sole + h * 0.3, rx: fr, rz: fr * 1.12 },
      { y: sole, rx: fr * 0.85, rz: fr },
      { y: sole, rx: 0, rz: 0 },
    ];
    b.lathe({ rows, seg: near ? (s.seg ?? 10) : (s.farSeg ?? 5), cz: fr * 0.25 });
    if (near)
      for (const x of [-0.55, -0.19, 0.19, 0.55])
        b.ellipsoid(
          [x * fr, sole + h * 0.3, fr * (1.05 - 0.25 * Math.abs(x))],
          [fr * 0.3, h * 0.32, fr * 0.36],
          6,
          3,
          () => ch,
        );
    return;
  }
  // A hoof: a short cone, its toe forward of the cannon, its sole flat. Cloven: two toes and a cleft.
  const hoof = (cx: number, r: number): void => {
    b.lathe({
      rows: [
        { y: top + h * 0.12, rx: 0, rz: 0 },
        { y: top, rx: r * 0.74, rz: r * 0.76 },
        { y: sole + h * 0.35, rx: r * 0.95, rz: r * 1.05 },
        { y: sole, rx: r, rz: r * 1.12 },
        { y: sole, rx: 0, rz: 0 },
      ],
      seg: near ? (s.seg ?? 10) : (s.farSeg ?? 5),
      cx,
      cz: fr * 0.18,
      face: () => ch,
    });
  };
  if (s.foot === 'cloven' && near) {
    hoof(-fr * 0.47, fr * 0.56);
    hoof(fr * 0.47, fr * 0.56);
    // The coronet over the cleft, so no gap shows between the claws from the side.
    b.lathe({
      rows: [
        { y: top + h * 0.15, rx: 0, rz: 0 },
        { y: top, rx: fr * 0.74, rz: fr * 0.72 },
        { y: top - h * 0.3, rx: fr * 0.86, rz: fr * 0.84 },
        { y: top - h * 0.3, rx: 0, rz: 0 },
      ],
      seg: s.seg ?? 10,
      cz: fr * 0.12,
      face: () => ch,
    });
  } else hoof(0, fr);
}

/** One leg in its standing shape: the upper and the lower at their rest angles, from the pivot to the ground. */
function wholePart(b: RigBuilder, leg: QuadLeg, s: LimbShape): void {
  const [a, c] = leg.rest;
  const jz = leg.upper * Math.sin(a);
  const jy = -leg.upper * Math.cos(a);
  const fy = jy - leg.lower * Math.cos(c);
  const fz = jz + leg.lower * Math.sin(c);
  const fr = s.footR ?? s.shank * 1.25;
  b.fine = 1;
  b.tube(
    [
      [0, s.bury ?? s.top * 2, 0],
      [0, 0, 0],
      [0, jy, jz],
      [0, fy + fr * 1.2, fz],
      [0, fy, fz],
    ],
    [0.0001, s.top, s.joint, s.shank, fr],
    5,
    (i) => (i >= 3 ? hexOf(s.footColor) : FUR_SOFT),
  );
}

/** The leg parts at a make. The lower is the foreleg's, used for all four (scaled to each bone). */
export function quadLimbs(
  level: AnimalLevel,
  tints: Tints,
  legs: QuadLegs,
  fore: LimbShape,
  hind: LimbShape,
  opts: QuadLimbOptions = {},
): QuadLimbs {
  const [fl, , hl] = legs;
  const own = level === 'near' && !opts.shareUpper;
  const upperFore = part(level, tints, (b, near) => upperPart(b, near, fl.upper, fore));
  const upperHind = own ? part(level, tints, (b, near) => upperPart(b, near, hl.upper, hind)) : upperFore;
  const lower = part(level, tints, (b, near) => lowerPart(b, near, fl.lower, fore));
  const whole = part('far', tints, (b) => wholePart(b, fl, fore));
  return {
    upperFore,
    upperHind,
    lower,
    whole,
    built: {
      upperFore: fl.upper,
      upperHind: own ? hl.upper : fl.upper,
      lower: fl.lower,
      whole: fl.pivot[1],
    },
  };
}

/** How a leg is painted and shaped where its coat is laid with the brushes of kits/coat.ts (tiles, as `LimbShape`). */
export interface PaintedLimb {
  top: number;
  joint: number;
  shank: number;
  depth?: number;
  /** How far the upper reaches up above the pivot, inside the body. Default 1.5 times `top`. */
  bury?: number;
  foot: 'hoof' | 'cloven' | 'paw';
  footR: number;
  upper: Paint;
  lower: Paint;
  hoof: Paint;
  /** Markings on the lower leg (white socks, a stocking), in its own frame: the joint at y 0, the sole at -length. */
  marks?: readonly Mark[];
  /** Markings on the upper leg, the pivot at y 0 and the joint at -length (where a shorn sheep's wool gives out). */
  upperMarks?: readonly Mark[];
  /** Whatever hangs on the lower leg up close: the feather over a carthorse's hooves. */
  dress?: (h: Hide, length: number) => void;
  /** Slices round a near leg (default 5). */
  seg?: number;
}

/**
 * The leg parts of a beast painted with kits/coat.ts: the same pivots, balls and bone ends as `quadLimbs`, so
 * they pose alike, in a third of its triangles (about 100 a leg near, 18 far). One upper and one
 * lower serve all four.
 */
export function paintedLimbs(level: AnimalLevel, legs: QuadLegs, s: PaintedLimb): QuadLimbs {
  const near = level === 'near';
  const [fl] = legs;
  const seg = near ? (s.seg ?? 5) : 3;
  const tall = fl.pivot[1];
  const down = (y: number): V3 => [0, y, 0];
  const depth = s.depth ?? 1;
  const j = s.joint;
  const upper = new Hide(tall * 1.6, tall);
  const U = fl.upper;
  upper.skin({
    rings: near
      ? [
          { p: down(s.bury ?? s.top * 1.5), rx: s.top * 0.7, ry: s.top * 0.7 * depth },
          { p: down(-U * 0.12), rx: s.top, ry: s.top * depth },
          { p: down(-U * 0.55), rx: (s.top + j) * 0.52, ry: (s.top * depth + j) * 0.52 },
          { p: down(-U), rx: j, ry: j * 1.05 },
          { p: down(-U - j * 0.9), rx: 0, ry: 0 },
        ]
      : [
          { p: down(s.bury ?? s.top), rx: s.top * 0.9, ry: s.top * 0.95 * depth },
          { p: down(-U), rx: j * 1.1, ry: j * 1.15 },
        ],
    seg,
    up: [0, 0, 1],
    turn: 0.5,
    paint: s.upper,
    marks: s.upperMarks,
  });
  const L = fl.lower;
  const fr = s.footR;
  const paw = s.foot === 'paw';
  const cuff = -L + fr * (paw ? 0.95 : 1.15);
  const lower = new Hide(tall * 1.6, L);
  lower.skin({
    rings: near
      ? [
          { p: down(j * 0.9), rx: 0, ry: 0 },
          { p: down(0), rx: j * 1.02, ry: j * 1.08 },
          { p: down(-L * 0.34), rx: s.shank, ry: s.shank * 1.12 },
          { p: down(cuff + fr * 0.55), rx: s.shank * 1.22, ry: s.shank * 1.3 },
          { p: down(cuff), rx: s.shank * 0.98, ry: s.shank * 1.05 },
        ]
      : [
          { p: down(j * 0.6), rx: j * 0.9, ry: j },
          { p: down(cuff), rx: s.shank * 1.15, ry: s.shank * 1.25 },
        ],
    seg,
    up: [0, 0, 1],
    turn: 0.5,
    paint: s.lower,
    marks: s.marks,
  });
  // The foot: a hoof flaring to a flat sole with its toe ahead of the shank, a cleft pinched into a cloven one, or a low paw.
  const foot = (y: number, r: number, z: number): { p: V3; rx: number; ry: number } => ({
    p: [0, y, z],
    rx: r,
    ry: r * (paw ? 1.35 : 1.12),
  });
  lower.skin({
    rings: paw
      ? [
          foot(cuff + fr * 0.2, near ? fr * 0.7 : fr * 0.8, 0),
          ...(near ? [foot(-L + fr * 0.45, fr, fr * 0.35)] : []),
          foot(-L, fr * 0.92, fr * 0.4),
          { p: down(-L), rx: 0, ry: 0 },
        ]
      : [
          foot(cuff + fr * 0.06, fr * 0.78, fr * 0.02),
          foot(-L, fr, fr * 0.2),
          ...(near ? [{ p: down(-L), rx: 0, ry: 0 }] : []),
        ],
    seg,
    up: [0, 0, 1],
    turn: near && s.foot === 'cloven' ? 0 : 0.5,
    // (A spine running down has its `up` toward the toe: slice 0 is the front.)
    shape: near && s.foot === 'cloven' ? (_u, a) => (a < 0.01 || a > 6.27 ? 0.72 : 1) : undefined,
    paint: s.hoof,
  });
  if (near) s.dress?.(lower, L);
  const whole = new Hide(tall * 1.6, tall);
  const [a, c] = fl.rest;
  const knee: V3 = [0, -U * Math.cos(a), U * Math.sin(a)];
  const heel: V3 = [0, knee[1] - L * Math.cos(c), knee[2] + L * Math.sin(c)];
  // One stroke from the body to the ground, its last band the hoof's.
  whole.skin({
    rings: [
      { p: down(s.top), rx: s.top * 0.9, ry: s.top * depth * 0.9 },
      { p: knee, rx: j * 1.05, ry: j * 1.1 },
      { p: heel, rx: s.shank * 1.25, ry: s.shank * 1.3 },
    ],
    seg: 3,
    up: [0, 0, 1],
    turn: 0.5,
    paint: s.upper,
  });
  const top = upper.build();
  return {
    upperFore: top,
    upperHind: top,
    lower: lower.build(),
    whole: whole.build(),
    built: { upperFore: U, upperHind: U, lower: L, whole: tall },
  };
}

/** The matrices of a posed animal: the body, the head (about its neck), and each leg's parts; and how each part bends (flex.ts). */
export interface QuadMatrices {
  bend: { body: Flex; head: Flex; lower: [Flex, Flex, Flex, Flex] };
  body: Matrix4;
  head: Matrix4;
  upper: [Matrix4, Matrix4, Matrix4, Matrix4];
  lower: [Matrix4, Matrix4, Matrix4, Matrix4];
  whole: [Matrix4, Matrix4, Matrix4, Matrix4];
}

export function newQuadMatrices(): QuadMatrices {
  const four = (): [Matrix4, Matrix4, Matrix4, Matrix4] => [
    new Matrix4(),
    new Matrix4(),
    new Matrix4(),
    new Matrix4(),
  ];
  return {
    bend: { body: newFlex(), head: newFlex(), lower: [newFlex(), newFlex(), newFlex(), newFlex()] },
    body: new Matrix4(),
    head: new Matrix4(),
    upper: four(),
    lower: four(),
    whole: four(),
  };
}

const mA = new Matrix4();
const mB = new Matrix4();
const legM = new Matrix4();
const piv: QV = [0, 0, 0];

/**
 * Writes a pose's matrices on top of `base` (the animal's place on the ground, facing its heading):
 * the body, the head turned about `neck` by the pose's nod plus `headPitch` (+ down) and `headYaw`,
 * the upper and lower parts of each leg, and the whole legs (for far away). Scales each part to its
 * bone when it was built for another (the far make's one upper, the hind legs' lower).
 */
export function poseQuad(
  legs: QuadLegs,
  limbs: QuadLimbs,
  pose: QuadPose,
  base: Matrix4,
  out: QuadMatrices,
  neck: V3 = [0, 0, 0],
  headPitch = 0,
  headYaw = 0,
  /** The head's second joint, and how it turns there beside the pose's own `poll` (rad: pitch + down, yaw + to its left). */
  poll?: Poll,
  pollPitch = 0,
  pollYaw = 0,
): QuadMatrices {
  const c = quadCenter(legs);
  // T(sway, rise) T(c) Rx(pitch) Rz(roll) T(-c), as quadGait's `bodyToTravel`.
  out.body
    .copy(base)
    .multiply(mA.makeTranslation(pose.sway + c[0], pose.rise + c[1], c[2]))
    .multiply(mA.makeRotationX(pose.pitch))
    .multiply(mA.makeRotationZ(pose.roll))
    .multiply(mA.makeTranslation(-c[0], -c[1], -c[2]));
  copyFlex(pose.flex, out.bend.body);
  if (poll)
    setJoint(
      out.bend.head,
      poll.at[0],
      poll.at[1],
      poll.band,
      poll.way,
      pose.poll + pollPitch,
      pollYaw,
    );
  else clearFlex(out.bend.head);
  out.head
    .copy(out.body)
    .multiply(flexMatrix(pose.flex, neck, mB))
    .multiply(mA.makeTranslation(neck[0], neck[1], neck[2]))
    .multiply(mA.makeRotationY(headYaw))
    .multiply(mA.makeRotationX(pose.nod + headPitch))
    .multiply(mA.makeTranslation(-neck[0], -neck[1], -neck[2]));
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    const a = pose.upper[i]!;
    const b = pose.lower[i]!;
    const p = quadPivot(leg, pose, i, piv);
    legM
      .copy(out.body)
      .multiply(mA.makeTranslation(p[0], p[1], p[2]))
      .multiply(mA.makeRotationZ(pose.splay[i]!));
    const builtUpper = i < 2 ? limbs.built.upperFore : limbs.built.upperHind;
    // A bone hanging down turned by -a about x swings its tip forward by a.
    out.upper[i]!.copy(legM)
      .multiply(mA.makeRotationX(-a))
      .multiply(mB.makeScale(1, leg.upper / builtUpper, 1));
    out.lower[i]!.copy(legM)
      .multiply(mA.makeTranslation(0, -leg.upper * Math.cos(a), leg.upper * Math.sin(a)))
      .multiply(mA.makeRotationX(-b))
      .multiply(mB.makeScale(1, leg.lower / limbs.built.lower, 1));
    const f0 = limbs.fetlock;
    // (Past the fetlock is down the leg.)
    if (f0)
      setJoint(
        out.bend.lower[i]!,
        f0.up - limbs.built.lower,
        0,
        f0.band,
        -Math.PI / 2,
        pose.hoof[i]!,
      );
    else clearFlex(out.bend.lower[i]!);
    // The whole leg turned rigidly from its standing line to the foot's line now.
    const f = restFoot(leg);
    const restLine = Math.atan2(f[2] - leg.pivot[2], leg.pivot[1] - f[1]);
    const dn = leg.upper * Math.cos(a) + leg.lower * Math.cos(b);
    const fz = leg.upper * Math.sin(a) + leg.lower * Math.sin(b);
    const nowLine = Math.atan2(fz, dn);
    out.whole[i]!.copy(legM)
      .multiply(mA.makeRotationX(-(nowLine - restLine)))
      .multiply(mB.makeScale(1, p[1] / limbs.built.whole, 1));
  }
  return out;
}

function copyFlex(from: Readonly<Flex>, to: Flex): void {
  for (let k = 0; k < 4; k++) {
    to.f[k] = from.f[k]!;
    to.at[k] = from.at[k]!;
  }
}

/**
 * A tail hung from `root` on the body's matrix: `swing` to the side (rad, + toward +x) and
 * `lift` out from the breech (rad, + up and back). For a tail drawn as a part of its own.
 */
export function poseTail(
  body: Matrix4,
  root: V3,
  swing: number,
  lift: number,
  out: Matrix4,
  /** The back it hangs from, when that is bent. */
  back?: Readonly<Flex>,
): Matrix4 {
  out.copy(body);
  if (back) out.multiply(flexMatrix(back as Flex, root, mB));
  return out
    .multiply(mA.makeTranslation(root[0], root[1], root[2]))
    .multiply(mB.makeRotationZ(-swing))
    .multiply(mA.makeRotationX(lift))
    .multiply(mB.makeTranslation(-root[0], -root[1], -root[2]));
}
