// The forms a villager is made of, and the words the rest of the figure is written in: the paints, a form and the
// sculpt that lays a lathe on it, the trunk, the arms, the legs and the shoes with where their surfaces are. The body
// (figureBody.ts), the head (figureHead.ts) and all that is worn (wardrobe.ts) are cut on these.
import { type V3 } from '../geometry';
import {
  type Channel,
  ELBOW_BAND,
  ELBOW_Y,
  FIGURE,
  KNEE_BAND,
  KNEE_Y,
  type LatheRow,
  PAINT,
  PALM_R,
  refine,
  type Rig,
  RigBuilder,
} from '../rig';
import { SURFACE } from '../surface';
import { type ArmPose } from '../walk';
import { type Beard } from './people';
import { type ResidentDetail } from './residents';
import { type BufferGeometry } from 'three';

export const INK = 0x2a221c;

// The paints. Skin is the first tint; the second is hair on a head and the legs' cloth on a body.
export const skin: Channel = { hex: 0xffffff, paint: PAINT.fur };

export const hair: Channel = { hex: 0xffffff, paint: PAINT.furLight };

export const hairTint = hair;

// Clothes carry the cloth surface id (the resident material reads it later).
export const cloth: Channel = { hex: 0xffffff, paint: PAINT.cloth, surface: SURFACE.cloth };

export const fixed = (hex: number, rig?: Rig): Channel => ({ hex, ...(rig !== undefined ? { rig } : {}) });

export const onRig = (ch: Channel, rig: Rig): Channel => ({ ...ch, rig });

export const shaded = (ch: Channel, shade: number): Channel => ({ ...ch, shade: (ch.shade ?? 1) * shade });

export const SHOE = 0x4a3627;

export const BELT = 0x5a3f2a;

export const BRASS = 0xc9a24a;

export const BONE = 0xefe6d2;

// ------------------------------------------------------------------------ The human figure
// Figure space: feet at y 0, facing +z, +x the figure's left. An adult stands 0.2685 to the crown of
// the skull (as the folk always did, so doors, benches and props keep their fit) and is about six and
// a half heads tall: chin 0.227, shoulders 0.214, elbows 0.172, wrists 0.134, hips 0.138, knees
// 0.074. The landmarks are `FIGURE` and the joints `RIG_PIVOTS` (rig.ts); the shader's copies are
// written from the same constants.

export const HIP_X = FIGURE.hipX;

/** The crown of the skull (hair and hats sit on it) and the underside of the chin. */
export const CROWN_Y = FIGURE.crown;

export const CHIN_Y = FIGURE.chin;

/**
 * A form: the rings of a sculpted part from the top down, each its height, its half width, how far
 * it reaches in front of its middle and behind it, the power of its outline (2 an ellipse, more a
 * squarer one: a chest flat in front and round at the sides) and its middle's x and z. `formAt` reads
 * a form at any height on a smooth curve through its rings, so the full level's few rings and the
 * near level's many lie on one surface, and what is worn or painted on a part can ask where it is.
 */
export type FormRow = [y: number, rx: number, zf: number, zb: number, n: number, cx: number, cz: number];

export interface Form {
  rows: FormRow[];
  fine: number[][];
}

export function form(rows: FormRow[]): Form {
  return { rows, fine: refine(rows, 4) };
}

/** A form's ring at a height: [y, rx, zf, zb, n, cx, cz]. Above its top or below its foot, the end ring. */
export function formAt(f: Form, y: number): number[] {
  const t = f.fine;
  if (y >= t[0]![0]!) return t[0]!;
  for (let i = 0; i < t.length - 1; i++) {
    const hi = t[i]!;
    const lo = t[i + 1]!;
    if (y >= lo[0]!) {
      const u = (y - lo[0]!) / Math.max(hi[0]! - lo[0]!, 1e-9);
      return lo.map((v, c) => v + (hi[c]! - v) * u);
    }
  }
  return t[t.length - 1]!;
}

const power = (v: number, n: number): number => Math.sign(v) * Math.abs(v) ** (2 / n);

/** The point of a form's ring at an angle from the front: `m` of the way out from its middle, `lift` outside it. */
export function ringPoint(r: readonly number[], a: number, m = 1, lift = 0): V3 {
  const s = Math.sin(a);
  const c = Math.cos(a);
  const x = (r[1]! + lift) * power(s, r[4]!);
  const z = ((c >= 0 ? r[2]! : r[3]!) + lift) * power(c, r[4]!);
  return [r[5]! + x * m, r[0]!, r[6]! + z * m];
}

/** A lathe's rows for a form: unit rings at the form's heights, which `sculpt` lays on the form. */
export const formRows = (f: Form, from = 0, to = f.rows.length - 1): LatheRow[] =>
  f.rows.slice(from, to + 1).map((r) => ({ y: r[0], rx: 1, rz: 1 }));

export const apex = (y: number): LatheRow => ({ y, rx: 0, rz: 0 });

/**
 * A lathe's `warp` that lays its unit rings on a form (a pole on the form's middle), then `more`, a
 * sculpt of the part's own by place (given the point and its angle from the front). `out` sets the
 * rings that far out from the form's middle (see `coarse`).
 */
export const sculpt =
  (f: Form, more?: (p: V3, a: number) => V3, out = 1) =>
  (p: V3): V3 => {
    const a = Math.atan2(p[0], p[2]);
    const r = formAt(f, p[1]);
    const q = ringPoint(r, a, Math.hypot(p[0], p[2]) * out);
    q[1] = p[1];
    return more ? more(q, a) : q;
  };

/**
 * How far out a ring of few sides is set so that it is as thick as the round it stands for (its
 * corners outside the round as far as its flats are inside): a limb of six sides at the full level
 * would otherwise be an eighth thinner across its flats than the same limb at the near level.
 */
export const coarse = (seg: number): number => 2 / (1 + Math.cos(Math.PI / seg));

export const bump = (d: number): number => Math.exp(-d * d);

export const ease = (a: number, b: number, x: number): number => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** The torso's slices (a face square to the front, as what is worn on it has). */
export const TORSO_SEG = 10;

/**
 * The torso from under the jaw to the fork: a neck, shoulders that slope to the joints, a chest
 * flatter in front and behind than at the sides, a waist, hips and a seat. The arms' caps sit on the
 * joints at its upper corners; the thighs come out from under the seat, flush with the hips.
 */
export const TORSO: Form = form([
  [0.2305, 0.0074, 0.0062, 0.009, 2, 0, 0],
  [0.2215, 0.0082, 0.0064, 0.0096, 2, 0, 0],
  [0.2204, 0.0132, 0.0083, 0.0112, 2.1, 0, 0],
  [0.2186, 0.0212, 0.0108, 0.0128, 2.3, 0, 0],
  [0.2162, 0.0272, 0.014, 0.0142, 2.5, 0, 0],
  [0.2, 0.0274, 0.0178, 0.015, 2.6, 0, 0],
  [0.188, 0.0257, 0.0172, 0.0137, 2.5, 0, 0],
  [0.176, 0.0235, 0.0158, 0.0119, 2.35, 0, 0],
  [0.1665, 0.0225, 0.0149, 0.0111, 2.2, 0, 0],
  [0.1605, 0.023, 0.0149, 0.0118, 2.2, 0, 0],
  [0.15, 0.0253, 0.0149, 0.0152, 2.3, 0, 0],
  [0.14, 0.0269, 0.015, 0.0176, 2.45, 0, 0],
  // The seat ends at the fork, open (`body` closes it with a flat underside): the thighs come out
  // from under it, so the join is one level line and not a rim round each leg.
  [FIGURE.fork, 0.0267, 0.0147, 0.017, 2.6, 0, 0],
]);

/**
 * The seat's relief: toward the fork its front and back draw in at the middle, where the two thighs
 * part under it, so the seat's edge follows them instead of standing proud between them.
 */
export function seatSculpt(p: V3): V3 {
  const low = 1 - ease(FIGURE.fork, 0.147, p[1]);
  if (low <= 0) return p;
  const mid = bump(p[0] / 0.0075) * low;
  return [p[0], p[1], p[2] > 0 ? p[2] - 0.0052 * mid : p[2] + 0.0036 * mid];
}

/** The torso's rings by what they are (indices into `TORSO.rows`): the belt lies between the last two. */
export const TORSO_BELT = 8;

/** The waist: shirts end and trousers, skirts and aprons begin. */
export const WAIST_Y = FIGURE.waist;

/** A point on the body's trunk at an angle from the front and a height, `lift` outside it. */
export function onBody(ang: number, y: number, lift = 0): V3 {
  const p = ringPoint(formAt(TORSO, y), ang, 1, lift);
  p[1] = y;
  return p;
}

/** The trunk's outward normal at a point on or just off it. */
export function bodyNormal(p: V3): V3 {
  const r = formAt(TORSO, p[1]);
  const a = Math.atan2(p[0] / r[1]!, p[2] / (p[2] >= 0 ? r[2]! : r[3]!));
  const e = 0.001;
  const u0 = onBody(a - 0.05, p[1]);
  const u1 = onBody(a + 0.05, p[1]);
  const v0 = onBody(a, p[1] - e);
  const v1 = onBody(a, p[1] + e);
  const n = cross([v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]], [u1[0] - u0[0], 0, u1[2] - u0[2]]);
  const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  return [-n[0] / l, -n[1] / l, -n[2] / l];
}

/**
 * How far outside the trunk a point is at its height, along the line from the trunk's middle
 * (0 on it, negative inside). Tests ask it where a strap or a bundle lies against the body.
 */
export function trunkLift(p: Readonly<V3>): number {
  const r = formAt(TORSO, Math.min(TORSO.rows[0]![0], Math.max(FIGURE.fork, p[1])));
  const x = p[0] - r[5]!;
  const z = p[2] - r[6]!;
  const d = Math.hypot(x, z);
  if (d < 1e-9) return -Math.min(r[1]!, r[2]!, r[3]!);
  const n = r[4]!;
  const ring = (Math.abs(x / d / r[1]!) ** n + Math.abs(z / d / (z >= 0 ? r[2]! : r[3]!)) ** n) ** (-1 / n);
  return d - ring;
}

/** The middle of the left arm as it hangs, by height: a little out from the shoulder and forward at the hand. */
const ARM_LINE: [number, number, number][] = [
  [FIGURE.shoulderY, FIGURE.shoulderX, 0.0004],
  [FIGURE.elbow, FIGURE.elbowX, 0.0002],
  [FIGURE.wrist, FIGURE.wristX, 0.0009],
  [FIGURE.palm, FIGURE.palmX, 0.0015],
  [FIGURE.fingertips, FIGURE.palmX - 0.0002, 0.002],
];

export function armLine(y: number): [number, number] {
  const t = ARM_LINE;
  if (y >= t[0]![0]) return [t[0]![1], t[0]![2]];
  for (let i = 0; i < t.length - 1; i++) {
    const [y0, x0, z0] = t[i]!;
    const [y1, x1, z1] = t[i + 1]!;
    if (y >= y1) {
      const u = (y0 - y) / (y0 - y1);
      return [x0 + (x1 - x0) * u, z0 + (z1 - z0) * u];
    }
  }
  const e = t[t.length - 1]!;
  return [e[1], e[2]];
}

/** The top of the shoulder's cap and the fingertips. */
export const ARM_TOP = 0.2152;

export const ARM_TIP = FIGURE.fingertips;

/**
 * The arm's rings: [y, half width, half depth, power]. A cap rounded over the joint, the upper arm,
 * three rings through the elbow (`ELBOW_BAND`), a forearm that tapers to the wrist, and the hand: a
 * palm broad front to back and thin, turned to the thigh, the fingers one mitt.
 */
export const ARM_RINGS: [number, number, number, number][] = [
  [0.2139, 0.0058, 0.0062, 2],
  [0.2104, 0.0072, 0.0079, 2],
  [0.19, 0.0068, 0.0076, 2],
  [ELBOW_Y + ELBOW_BAND / 2, 0.0064, 0.0068, 2],
  [ELBOW_Y, 0.0062, 0.0065, 2],
  [ELBOW_Y - ELBOW_BAND / 2, 0.0062, 0.0066, 2],
  [0.156, 0.006, 0.0066, 2],
  [0.141, 0.0051, 0.0054, 2],
  [FIGURE.wrist, 0.0048, 0.0051, 2],
  [0.1215, 0.0035, 0.0066, 2.4],
  [0.1135, 0.0032, 0.0059, 2.4],
  [0.108, 0.0026, 0.0044, 2.2],
];

/** The arm's rings by what they are: the sleeve ends at the elbow's lowest ring, the hand begins at the wrist. */
export const ARM_SLEEVE = 5;

export const ARM_WRIST = 8;

const armForm = (s: number): Form =>
  form(
    ARM_RINGS.map(([y, rx, rz, n]) => {
      const [x, z] = armLine(y);
      return [y, rx, rz, rz, n, s * x, z];
    }),
  );

export const ARMS: Record<1 | -1, Form> = { 1: armForm(1), [-1]: armForm(-1) };

/**
 * The leg's rings: [y, half width, front, back, power]. The top is a ball inside the seat (the thigh
 * turns in it like a ball in a socket, and no swing opens it), a step out at the fork (`LEG_STEP`),
 * then a thigh fuller in front, three
 * rings through the knee (`KNEE_BAND`), a calf behind the shin's line, an ankle, and the trouser hem.
 */
export const LEG_TOP = 0.1495;

/**
 * The thigh is cut at the fork: it comes to the seat's edge there at its full size, and what is of it
 * above (the ball it turns on) is drawn in by a step this high, well clear of the seat's walls. A
 * thigh that ran on up at its full size lay against those walls from inside and broke through them in
 * teeth, the more as a leg eased forward.
 */
const LEG_STEP = 0.0008;

export const LEG_HEM = 0.019;

export const LEG_RINGS: [number, number, number, number, number][] = [
  [0.1465, 0.0066, 0.0066, 0.0072, 2],
  [FIGURE.hipY, 0.0098, 0.0092, 0.0104, 2],
  [FIGURE.fork + LEG_STEP, 0.0102, 0.0096, 0.011, 2.2],
  [FIGURE.fork, 0.0128, 0.0125, 0.0138, 2.2],
  [0.106, 0.0118, 0.0128, 0.013, 2.1],
  [KNEE_Y + KNEE_BAND / 2, 0.0102, 0.0112, 0.0106, 2],
  [KNEE_Y, 0.0098, 0.011, 0.0102, 2],
  [KNEE_Y - KNEE_BAND / 2, 0.0096, 0.0106, 0.0104, 2],
  [0.05, 0.0093, 0.0094, 0.0118, 2],
  [0.03, 0.0084, 0.0088, 0.0094, 2],
  [LEG_HEM, 0.0086, 0.0092, 0.0096, 2],
];

const legForm = (s: number): Form =>
  form(LEG_RINGS.map(([y, rx, zf, zb, n]) => [y, rx, zf, zb, n, s * HIP_X, 0]));

export const LEGS: Record<1 | -1, Form> = { 1: legForm(1), [-1]: legForm(-1) };

/**
 * The shoe: a collar up inside the trouser hem, an instep that slopes to a toe box, a heel, and a
 * welt standing a little proud of a dark sole. `FIGURE` has its heel, ball and toe.
 */
const SHOE_RINGS: [number, number, number, number, number][] = [
  [0.0205, 0.006, 0.0055, 0.0085, 2],
  [0.014, 0.0066, 0.0095, 0.0088, 2],
  [0.0085, 0.0074, 0.0195, 0.0108, 2.2],
  [0.0028, 0.0082, FIGURE.toeZ, -FIGURE.heelZ, 2.3],
  [0, 0.0078, FIGURE.toeZ - 0.0006, -FIGURE.heelZ - 0.0005, 2.3],
];

const shoeForm = (s: number): Form =>
  form(SHOE_RINGS.map(([y, rx, zf, zb, n]) => [y, rx, zf, zb, n, s * HIP_X, 0]));

export const SHOES: Record<1 | -1, Form> = { 1: shoeForm(1), [-1]: shoeForm(-1) };

export const SOLE = 0x2f241b;

/** Set while a near piece is built (a sleeping baby's shut eyes are little boxes this close). */
export const making = { near: false };

export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** How a figure is made: at the near level's finer make, and as the game's parts or one whole figure. */
export interface Make {
  near: boolean;
  /**
   * The game's body and heads: the legs in the second tint, the switched paints (a sleeve, a
   * waistcoat; a beard, a mustache, the crown's hair). False for one whole figure, whose second tint
   * is its hair: its legs are its shirt's cloth a good deal darker, its sleeves are rolled, and it
   * wears what `beard` and `bald` say.
   */
  parts: boolean;
  beard: Beard;
  bald: boolean;
  /** One whole figure with its tints baked in, for a material that moves nothing. */
  still?: boolean;
}

export const lerpAt = (t: readonly number[], i: number): number => {
  const i0 = Math.min(t.length - 1, Math.max(0, Math.floor(i)));
  const i1 = Math.min(t.length - 1, i0 + 1);
  return t[i0]! + (t[i1]! - t[i0]!) * (i - i0);
};

function builder(detail: ResidentDetail): RigBuilder {
  const b = new RigBuilder();
  if (detail === 'near') b.fine = 2;
  return b;
}

/** Tints to bake into a still figure (see RigBuilder.build). */
export type Tints = { cloth: number; fur: number; furLight: number };

export function made(detail: ResidentDetail, make: (b: RigBuilder) => void, tints?: Tints): BufferGeometry {
  const b = builder(detail);
  making.near = detail === 'near';
  try {
    make(b);
  } finally {
    making.near = false;
  }
  return b.build(0.3, tints);
}

// ------------------------------------------------------------ The wardrobe, cut for the figure
// Every garment is cut on the figure's own forms: what wraps the trunk is laid on `TORSO` (its ring
// at a height, so far outside it), a skirt hangs from a waistband and flares, what rides the head is
// cut round the skull and its hair at the hat's band, and what a hand holds is built from the hand's
// own place in its pose (`armPoint`, `HAND_R`, `HAND_UP`).

/** The rig's poses for reading a paper, holding a thing on both palms and reaching up to a line (materials.ts). */
// The right arm's mirror of `HELD.read` (armPoses.ts): elbows by the ribs, the paper before the chest.
export const READ_POSE: ArmPose = { ax: -0.154, ay: -0.176, az: 0.06, elbow: 1.502 };

export const HOLD_POSE: ArmPose = { ax: -0.49, ay: 0.07, az: 0, elbow: 0.71 };

export const REACH_POSE: ArmPose = { ax: -2.17, ay: 0.25, az: -0.1, elbow: 0.35 };

export const CHILD_HEAD = 1.3;

/** A child's head is a little rounder: wider and deeper for its height. */
export const CHILD_HEAD_ROUND = 1.08;

/**
 * Where the right hand holds things at rest, in the figure's frame: the middle of the mitten's
 * palm as the arm hangs.
 */
export const HAND_R: V3 = PALM_R;
