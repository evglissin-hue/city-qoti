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
import {
  clearFlex,
  flexMatrix,
  flexPoint,
  newFlex,
  setBack,
  setHide,
  setJoint,
  setLimb,
  setNeck,
  type Flex,
} from '../flex';
import type { V3 } from '../geometry';
import type { Steps } from '../making';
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
import { add, Hide, tone, type Mark, type Paint } from './coat';
import { both, casting, egg, form, fromBone, hung, laying, limb, spine, type Field, type Mass } from './form';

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
  /**
   * Where the upper parts go on above their pivot (a shoulder over an elbow, a thigh over a stifle): the point of the
   * trunk each stays on, and how softly it turns there. Such an upper is built where it is on the beast at rest (but
   * for its side), not hanging from nought. None: the upper is one stiff piece, hanging from its pivot.
   */
  tops?: { fore: LimbTop; hind: LimbTop };
}

/** What the part of a limb over its pivot holds on to: a point of the trunk at rest (y, z), and the bend's softness (tiles). */
export interface LimbTop {
  at: [y: number, z: number];
  band: number;
}

/**
 * Where a head's own mesh (the neck and the head) turns a second time: at the poll, `at` (y, z), everything past it the
 * way `way` points (radians in the yz plane, from +z up), eased in over `band` tiles either side.
 */
export interface Poll {
  at: [y: number, z: number];
  way: number;
  band: number;
  /** A neck that bends at its root too (flex.ts, `setNeck`): its run, packed by `neckRun`. Then `at`, `way` and `band` are its own. */
  run?: number;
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

/** The measures of a hoofed beast's leg (tiles): its bones come from its `QuadLeg`s. */
export interface LegMeasures {
  /** Half the depth of the forearm under the elbow, of the knee, of the cannon. */
  arm: number;
  knee: number;
  shank: number;
  /** Half the depth of the gaskin under the stifle, and of the hock. */
  gaskin: number;
  hock: number;
  /** The hoof's half width and how high the fetlock stands over the sole. */
  hoof: number;
  fetlock: number;
  cloven: boolean;
  /** How thick a leg is to the side over its depth (default 0.78). */
  flat?: number;
}

export interface FormedLimb {
  measures: LegMeasures;
  /** What the thigh and the shoulder are made of over the leg's pivots, near: in the body's place at rest, the left side's, their middles over the pivot's own. */
  thigh?: readonly Mass[];
  shoulder?: readonly Mass[];
  /** Where those stay on the trunk (y, z). */
  hip: [number, number];
  blade: [number, number];
  /** The whole beast's field, for the light. */
  light: Field;
  /** The paint of the upper legs (in the body's place at rest) and of the lower (the joint at y 0, the sole at -length). */
  upper: Paint;
  lower: Paint;
  lowerMarks?: readonly Mark[];
  hoofPaint: number;
  /** What the hair is: lying down (`hide`) as it is, a pied hide's islands over it for the uppers. */
  pied?: boolean;
  coat?: 'fleece' | 'fur' | 'hair' | 'hide' | 'warm';
  /** Whatever hangs on the lower leg up close (a carthorse's feather), and from what share of it down that hides the leg. */
  dress?: (h: Hide, length: number) => void;
  hidden?: number;
}

/** A leg's upper as masses in its bone's own frame (the pivot at nought, the bone hanging down -y, + z ahead). */
function foreMasses(U: number, m: LegMeasures): Mass[] {
  const f = m.flat ?? 0.78;
  const [a, k] = [m.arm, m.knee];
  return [
    limb([0, 0, 0], [0, -U, 0], a * 0.72, k * 0.82, 0.01, f),
    // The forearm's muscle: a full front, a leaner back, both spent well over the knee.
    limb([0, a * 0.4, a * 0.34], [0, -U * 0.5, a * 0.14], a * 0.8, k * 0.62, a * 0.6, f),
    limb([0, a * 0.2, -a * 0.46], [0, -U * 0.52, -a * 0.12], a * 0.66, k * 0.5, a * 0.6, f),
    // The knee: broad and flat in front, a small bone behind it.
    egg([0, -U, 0], [k * 0.96, k * 0.98, k * 0.96], k * 0.6),
    egg([0, -U + k * 0.55, k * 0.16], [k * 0.86, k * 0.9, k * 0.8], k * 0.8),
    egg([0, -U + k * 0.55, -k * 0.72], [k * 0.34, k * 0.56, k * 0.34], k * 0.7),
  ];
}

function hindMasses(U: number, m: LegMeasures): Mass[] {
  const f = m.flat ?? 0.78;
  const [g, h] = [m.gaskin, m.hock];
  return [
    limb([0, 0, 0], [0, -U, 0], g * 0.72, h * 0.62, 0.01, f),
    limb([0, g * 0.4, g * 0.36], [0, -U * 0.6, h * 0.1], g * 0.76, h * 0.56, g * 0.6, f),
    limb([0, g * 0.2, -g * 0.52], [0, -U * 0.52, -h * 0.6], g * 0.7, h * 0.4, g * 0.6, f),
    // The hock: deep from front to back, the cord behind the leg running down to its point.
    limb([0, -U * 0.4, -h * 0.74], [0, -U + h * 0.7, -h * 1.08], h * 0.36, h * 0.32, h * 0.5, f),
    egg([0, -U, 0], [h * 0.84, h * 0.88, h * 0.84], h * 0.6),
    egg([0, -U + h * 0.6, h * 0.05], [h * 0.76, h * 0.85, h * 0.8], h * 0.8),
    egg([0, -U + h * 0.72, -h * 0.98], [h * 0.4, h * 0.66, h * 0.42], h * 0.55),
  ];
}

function shinMasses(L: number, m: LegMeasures): Mass[] {
  const s = m.shank;
  const f = m.flat ?? 0.78;
  const top = Math.min(m.knee, m.hock * 0.84);
  const y = -L + m.fetlock;
  const toe = -L + m.hoof * 1.1;
  return [
    egg([0, 0, 0], [top * 0.96, top * 0.98, top * 0.96], 0.01),
    limb([0, 0, 0], [0, y, s * 0.06], s * 0.98, s * 0.86, top * 0.4, f),
    limb([0, 0, 0], [0, -L * 0.36, 0], top * 0.92, s * 0.62, top * 0.6, 0.94),
    // The cord down the back of the cannon, and the knob it runs over.
    limb([0, -L * 0.12, -s * 0.66], [0, y, -s * 0.72], s * 0.5, s * 0.5, s * 0.6, f),
    egg([0, y, -s * 0.16], [s * 1.06, s * 1.25, s * 1.3], s),
    limb([0, y, 0], [0, toe, m.hoof * 0.4], s * 0.8, m.hoof * 0.66, s * 0.5, 0.94),
  ];
}

/** A hoof: the horn flaring to a flat sole, its toe ahead of the leg; a cloven one is two claws. */
function hoofOf(h: Hide, L: number, m: LegMeasures, near: boolean, paint: number): void {
  const r = m.hoof;
  const top = -L + r * 1.12;
  const pale = tone(paint, 0xd8c4a8, 0.28);
  const claw = (x: number, w: number, seg: number): void => {
    const ring = (
      y: number,
      z: number,
      rx: number,
      rz: number,
      at = x,
    ): { p: V3; rx: number; ry: number } => ({
      p: [at, y, z],
      rx,
      ry: rz,
    });
    // (Its top is inside the leg above it, all round: an open one is a hole with the grass showing through.)
    h.skin({
      rings: near
        ? [
            ring(top + r * 0.14, r * 0.3, w * 0.5, r * 0.46, x * 0.5),
            ring(top - r * 0.08, r * 0.33, w * 0.86, r * 0.88),
            ring(-L + r * 0.32, r * 0.44, w * 0.98, r * 1.1),
            ring(-L, r * 0.5, w, r * 1.2),
            ring(-L, r * 0.5, 0, 0),
          ]
        : [
            ring(top + r * 0.12, r * 0.32, w * 0.54, r * 0.56),
            ring(-L, r * 0.48, w, r * 1.16),
            ring(-L, r * 0.5, 0, 0),
          ],
      seg,
      up: [0, 0, 1],
      paint: near
        ? (p) => tone(paint, pale, Math.min(1, Math.max(0, (p[1] - top + r * 0.35) / (r * 0.4))))
        : paint,
    });
  };
  h.wear('warm');
  if (m.cloven && near) {
    claw(-r * 0.5, r * 0.5, 8);
    claw(r * 0.5, r * 0.5, 8);
    // The two small claws that never reach the ground.
    for (const s of [-1, 1])
      h.bar(
        [
          [s * r * 0.42, -L + m.fetlock * 0.92, -m.shank * 1.05],
          [s * r * 0.46, -L + m.fetlock * 0.62, -m.shank * 1.42],
        ],
        [r * 0.26, r * 0.07],
        4,
        paint,
      );
  } else claw(0, r, near ? 10 : 5);
}

/**
 * The legs of a hoofed beast as they are, pressed from masses on its bones: a forearm, a knee, a fine cannon with its
 * cord, a fetlock and a sloping pastern; behind, a gaskin and a hock whose point stands out. Near, the fore and the
 * hind upper are each their own and go on over their pivots into a shoulder and a thigh, which stay on the trunk
 * (`tops`) while the leg goes; far, one upper serves all four, and the trunk has the haunch. One lower serves all.
 */
export function* formedLimbs(level: AnimalLevel, legs: QuadLegs, s: FormedLimb): Steps<QuadLimbs> {
  const near = level === 'near';
  const [fl, , hl] = legs;
  const m = s.measures;
  const tall = fl.pivot[1];
  const uppers = function* (
    leg: QuadLeg,
    own: readonly Mass[],
    more?: readonly Mass[],
  ): Steps<BufferGeometry> {
    const U = leg.upper;
    const fore = leg.bend > 0;
    const [px, py, pz] = leg.pivot;
    const [c, n] = [Math.cos(leg.rest[0]), Math.sin(leg.rest[0])];
    // From the bone's own frame (the pivot at nought, the bone hanging down) to the body's at rest.
    const out = (x: number, y: number, z: number): V3 => [px + x, py + y * c + z * n, pz - y * n + z * c];
    // (One piece serves the left leg and the right one, so it is the same on both sides of its own middle: what a
    // thigh is outward, `|x|`, it is inward too, where the trunk hides it.)
    const f = form([...own, ...(more ?? []).map((q): Mass => ({ ...q, d: fromBone(q.d, leg.pivot, c, n) }))]);
    const joint = fore ? m.knee : m.hock;
    const [ty, tz] = fore ? s.blade : s.hip;
    const top: V3 = [0, (ty - py) * c - (tz - pz) * n, (ty - py) * n + (tz - pz) * c];
    const over = (k: number): V3 => (more ? [0, top[1] * k, top[2] * k] : [0, joint * 1.6 * k, 0]);
    const down = (y: number): V3 => [0, y, 0];
    const run = near
      ? [
          ...[0.35, -0.2, -0.85, -1.6].map((k) => down(-U - joint * k)),
          ...[0.62, 0.42, 0.24, 0.07].map((k) => down(-U * k)),
          ...(more ? [0.16, 0.4, 0.68] : [0.5]).map(over),
        ]
      : [down(-U), down(-U + joint * 1.8), down(-U * 0.45), down(0), over(0.8)];
    const ends = [near ? [0.8, Math.PI / 2] : [], near ? [0.6, 1.15, Math.PI / 2] : []] as const;
    const skin = yield* casting(f, spine(run, ...ends), {
      seg: near ? 10 : 5,
      turn: near ? 0 : 0.5,
      light: fromBone(s.light, leg.pivot, c, n),
    });
    yield;
    const paint: Paint =
      typeof s.upper === 'number' ? s.upper : (p, w) => (s.upper as (p: V3, n: V3) => number)(place(p), w);
    // Near it is built where it is on the beast (but for its side), so a pied hide runs on over it from the trunk.
    const place = (p: V3): V3 => (near ? [p[0] + px, p[1], p[2]] : out(p[0], p[1], p[2]));
    const h = new Hide(tall * 1.6, near ? 0 : tall).wear(s.coat ?? 'hide', s.pied);
    if (near)
      for (const row of skin)
        for (const q of row) {
          const p = out(q.p[0], q.p[1], q.p[2]);
          q.p = [p[0] - px, p[1], p[2]];
          q.n = [q.n[0], q.n[1] * c + q.n[2] * n, -q.n[1] * n + q.n[2] * c];
        }
    // (On a shoulder and a thigh the hair lies back as the trunk's does; down the leg it lies down.)
    yield* laying(h, skin, paint, undefined, undefined, (p) => {
      if (more) h.wear(p[1] > py - U * 0.6 ? 'hair' : (s.coat ?? 'hide'), s.pied);
    });
    return h.build();
  };
  const upperFore = yield* uppers(fl, foreMasses(fl.upper, m), near ? s.shoulder : undefined);
  yield;
  const upperHind = near ? yield* uppers(hl, hindMasses(hl.upper, m), s.thigh) : upperFore;
  yield;

  const L = fl.lower;
  const shin = form(shinMasses(L, m));
  const y = -L + m.fetlock;
  const toe = -L + m.hoof * 1.1;
  const lower = new Hide(tall * 1.6, L).wear(s.coat === 'fleece' ? 'hide' : (s.coat ?? 'hide'));
  const run: V3[] = near
    ? [
        [0, 0, 0],
        [0, -m.knee * 0.7, 0],
        [0, -m.knee * 1.5, 0],
        [0, -L * 0.4, 0],
        [0, y + m.shank * 2.1, 0],
        [0, y + m.shank * 0.9, 0],
        [0, y, 0],
        [0, y - m.shank * 0.9, m.hoof * 0.1],
        [0, toe, m.hoof * 0.36],
      ]
    : [
        [0, m.knee * 0.3, 0],
        [0, -m.knee * 1.2, 0],
        [0, y + m.shank * 1.6, 0],
        [0, y, 0],
        [0, toe, m.hoof * 0.3],
      ];
  // (Lit as the leg stands, so the knee's round and the cannon's top are one form.)
  const stood = legField(fl, m);
  const [cl, nl] = [Math.cos(fl.rest[1]), Math.sin(fl.rest[1])];
  const [jx, jy, jz] = [
    fl.pivot[0],
    fl.pivot[1] - fl.upper * Math.cos(fl.rest[0]),
    fl.pivot[2] + fl.upper * Math.sin(fl.rest[0]),
  ];
  // (Closed on top: looked down on, an open knee is a hole with the grass showing through it.)
  const shank = yield* casting(shin, spine(run, near ? [0.7, Math.PI / 2] : [Math.PI / 2], []), {
    seg: near ? 9 : 5,
    turn: near ? 0 : 0.5,
    light: (x, y, z) => stood(jx + x, jy + y * cl + z * nl, jz - y * nl + z * cl),
  });
  yield* laying(
    lower,
    shank,
    s.lower,
    near ? s.lowerMarks : undefined,
    near && s.hidden ? (p) => p[1] < -L * s.hidden! : undefined,
  );
  hoofOf(lower, L, m, near, s.hoofPaint);
  if (near && s.dress) {
    yield;
    s.dress(lower, L);
  }
  yield;

  const whole = new Hide(tall * 1.6, tall).wear(s.coat ?? 'hide');
  const [a, c] = fl.rest;
  const knee: V3 = [0, -fl.upper * Math.cos(a), fl.upper * Math.sin(a)];
  const heel: V3 = [0, knee[1] - L * Math.cos(c), knee[2] + L * Math.sin(c)];
  // (Its paint is the upper's, asked where each point stands on the beast.)
  const [, py, pz] = fl.pivot;
  whole.skin({
    rings: [
      { p: [0, m.arm, 0], rx: m.arm * 0.7, ry: m.arm },
      { p: knee, rx: m.knee * 0.9, ry: m.knee },
      { p: heel, rx: m.hoof, ry: m.hoof * 1.15 },
    ],
    seg: 3,
    up: [0, 0, 1],
    turn: 0.5,
    paint:
      typeof s.upper === 'number'
        ? s.upper
        : (p, n) => (s.upper as (p: V3, n: V3) => number)(add(p, [0, py, pz]), n),
  });
  return {
    upperFore,
    upperHind,
    lower: lower.build(),
    whole: whole.build(),
    built: { upperFore: fl.upper, upperHind: near ? hl.upper : fl.upper, lower: L, whole: tall },
    fetlock: { up: m.fetlock, band: m.fetlock * 0.42 },
    tops: near
      ? { fore: { at: s.blade, band: m.arm * 1.1 }, hind: { at: s.hip, band: m.gaskin * 1.1 } }
      : undefined,
  };
}

/** One leg as it stands, whole, in the body's place at rest. */
function legField(leg: QuadLeg, m: LegMeasures): Field {
  const upper = form(leg.bend > 0 ? foreMasses(leg.upper, m) : hindMasses(leg.upper, m));
  const shin = form(shinMasses(leg.lower, m));
  const [px, py, pz] = leg.pivot;
  const [c, n] = [Math.cos(leg.rest[0]), Math.sin(leg.rest[0])];
  const knee: V3 = [px, py - leg.upper * c, pz + leg.upper * n];
  return form([
    { k: 0, d: hung(upper, leg.pivot, c, n) },
    { k: m.knee, d: hung(shin, knee, Math.cos(leg.rest[1]), Math.sin(leg.rest[1])) },
  ]);
}

/** The masses of all four legs in the body's place at rest, for the light on the rest of the beast. */
export const legMasses = (legs: QuadLegs, m: LegMeasures): Mass[] =>
  [legs[0], legs[2]].map((leg) => both({ k: 0.02, d: legField(leg, m) }));

/** The matrices of a posed animal: the body, the head (about its neck), and each leg's parts; and how each part bends (flex.ts). */
export interface QuadMatrices {
  bend: { body: Flex; head: Flex; upper: [Flex, Flex, Flex, Flex]; lower: [Flex, Flex, Flex, Flex] };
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
    bend: {
      body: newFlex(),
      head: newFlex(),
      upper: [newFlex(), newFlex(), newFlex(), newFlex()],
      lower: [newFlex(), newFlex(), newFlex(), newFlex()],
    },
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
const hold: V3 = [0, 0, 0];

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
  out.head.copy(out.body).multiply(flexMatrix(pose.flex, neck, mB));
  if (poll?.run) {
    // It stays where it grows from the shoulders, and bends there and at the poll.
    const [y, z] = [neck[1], neck[2]];
    setNeck(out.bend.head, y, z, poll.run, pose.nod + headPitch, pose.poll + pollPitch, headYaw + pollYaw);
  } else {
    if (poll)
      setJoint(out.bend.head, poll.at[0], poll.at[1], poll.band, poll.way, pose.poll + pollPitch, pollYaw);
    else clearFlex(out.bend.head);
    out.head
      .multiply(mA.makeTranslation(neck[0], neck[1], neck[2]))
      .multiply(mA.makeRotationY(headYaw))
      .multiply(mA.makeRotationX(pose.nod + headPitch))
      .multiply(mA.makeTranslation(-neck[0], -neck[1], -neck[2]));
  }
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
    out.upper[i]!.copy(legM);
    const top = limbs.tops && (i < 2 ? limbs.tops.fore : limbs.tops.hind);
    if (top) {
      const [, y0, z0] = leg.pivot;
      out.upper[i]!.multiply(mA.makeRotationX(leg.rest[0] - a)).multiply(mB.makeTranslation(0, -y0, -z0));
      // What is over the pivot holds on to its place on the (bent) trunk, however the bone below it goes.
      const [hy, hz] = top.at;
      hold[0] = leg.pivot[0];
      hold[1] = hy;
      hold[2] = hz;
      const h = flexPoint(pose.flex, hold, hold);
      const lean = Math.atan2(h[2] - p[2], h[1] - p[1]) - Math.atan2(hz - z0, hy - y0);
      const along = pose.flex.at[2] > 0 ? (hz - pose.flex.at[1]) / pose.flex.at[2] : 0;
      setLimb(
        out.bend.upper[i]!,
        y0,
        z0,
        top.band,
        leg.pivot[0],
        lean + a - leg.rest[0],
        pose.flex.f[1] * along,
        pose.flex.f[2] * along - pose.splay[i]!,
      );
    } else {
      out.upper[i]!.multiply(mA.makeRotationX(-a)).multiply(mB.makeScale(1, leg.upper / builtUpper, 1));
      clearFlex(out.bend.upper[i]!);
    }
    out.lower[i]!.copy(legM)
      .multiply(mA.makeTranslation(0, -leg.upper * Math.cos(a), leg.upper * Math.sin(a)))
      .multiply(mA.makeRotationX(-b))
      .multiply(mB.makeScale(1, leg.lower / limbs.built.lower, 1));
    const f0 = limbs.fetlock;
    // (Past the fetlock is down the leg.)
    if (f0) setJoint(out.bend.lower[i]!, f0.up - limbs.built.lower, 0, f0.band, -Math.PI / 2, pose.hoof[i]!);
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

/** Says which map a pied hide wears on every part of a posed animal that has one (coatPaint.ts). */
export function wearMap(out: QuadMatrices, map: number): void {
  // (A back at rest is a back too, else it has nowhere to carry the number.)
  if (out.bend.body.at[3] < 0.5) setBack(out.bend.body, 0, 0, 1, 0, 0, 0, 1);
  setHide(out.bend.body, map);
  for (const x of out.bend.upper) if (x.at[3] > 0.5) setHide(x, map);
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
