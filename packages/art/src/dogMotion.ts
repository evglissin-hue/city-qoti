// How a dog (and the wolf) moves and rests, as plain sums. The pets layer and the gallery's beasts page both ask this
// module, so what the page shows is what the valley does. No Three here; kits/dogs.ts turns a pose and a look into
// matrices and bends.
//
// A dog's leg has three joints that show: an elbow or a stifle, a wrist or a hock, and the toes. So a leg here is the
// shared two-bone one (its pivot, its place, quadGait.ts) with a dog's own bones in it (`DogLeg`), and a pose has the
// middle bone's angle too (`DogPose.mid`). A pose is first *aimed*: where the body is, where each foot is, how each
// pastern leans and how its paw is turned. `dogSolve` then finds the two bones above, last of all and once a frame
// (kits/dogs.ts `poseDog` does it), so two poses can be blended (sitting down, a gait changing) and a planted paw is
// still planted, flat, where it was.
//
// - `DOG_GAITS`: a dog's walk, trot and rotary gallop: when each foot is down, how the back works (it swings from
//   the hips in the walk, springs in the trot, and in the gallop bunches as the legs gather and hollows as they reach).
// - `dogStride(legs, speed)`: which gait and how long a stride for a speed, so that a dog lengthens
//   its stride as it goes faster and changes up a gait before its feet would patter.
// - `dogRest(legs, rest, t)`: the still poses: stand, sit, down (a sphinx), flop (on its side in the sun), curl
//   (asleep), bow (the stretch's play bow) and scratch (sitting, a hind foot at its neck).
// - `dogStretch`, `dogShake`, `dogScratch`: the short acts, from one of these poses and back to it.
// - `blendQuadPose`: one pose eased toward another.
// - `DogLook`: what rides on the body: the neck and head, the ears, the tail from its root to its tip, the hips' wag.
import { clearFlex, flexPoint, mixFlex } from './flex';
import {
  bendBack,
  bodyToTravel,
  newQuadPose,
  QUAD_GAITS,
  quadCenter,
  quadHeight,
  quadPivot,
  type QuadGaitDef,
  type QuadLeg,
  type QuadLegs,
  type QuadPose,
  type QV,
  type Wave,
} from './quadGait';

export type DogGait = 'walk' | 'trot' | 'gallop';
export type DogRest = 'stand' | 'sit' | 'down' | 'flop' | 'curl' | 'bow' | 'scratch';

/** A dog's leg: its pivot is the shoulder joint or the hip, and it has three bones from there to the toes. */
export interface DogLeg extends QuadLeg {
  /** Upper arm or thigh, forearm or shin, pastern (from the wrist or the hock to the toes' joint), tiles. */
  bones: readonly [number, number, number];
  /** How each stands, radians from straight down, + its lower end forward. */
  stand: readonly [number, number, number];
  /** The toes' joint over the sole, and the sole's middle ahead of it (tiles). */
  toe: readonly [up: number, ahead: number];
  /** 1: the middle joint points forward (a stifle); -1: it points back (an elbow). */
  knee: 1 | -1;
}
export type DogLegs = readonly [DogLeg, DogLeg, DogLeg, DogLeg];

/** A leg from where its joints are as it stands: [height, place along] of the pivot, elbow or stifle, wrist or hock, and toes. */
export function dogLeg(o: {
  x: number;
  joints: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ];
  ahead: number;
  knee: 1 | -1;
  slide: number;
}): DogLeg {
  const [p, e, w, t] = o.joints;
  const bone = (a: readonly [number, number], b: readonly [number, number]): [number, number] => [
    Math.hypot(b[0] - a[0], b[1] - a[1]),
    Math.atan2(b[1] - a[1], a[0] - b[0]),
  ];
  const [b0, b1, b2] = [bone(p, e), bone(e, w), bone(w, t)];
  // (The shared leg: straight from the pivot to the wrist and from there to the sole.)
  const [upper, lower] = [bone(p, w), bone(w, [0, t[1] + o.ahead])];
  return {
    pivot: [o.x, p[0], p[1]],
    upper: upper[0],
    lower: lower[0],
    bend: o.knee > 0 ? -1 : 1,
    rest: [upper[1], lower[1]],
    swing: [-1.6, 1.8],
    fold: [-0.5, 2.9],
    slide: o.slide,
    bones: [b0[0], b1[0], b2[0]],
    stand: [b0[1], b1[1], b2[1]],
    toe: [t[0], o.ahead],
    knee: o.knee,
  };
}

/** A pose of a dog: the shared pose, with the middle bone's angle of each leg (`upper`, `mid`, `lower`, then `hoof` at the toes). */
export interface DogPose extends QuadPose {
  mid: [number, number, number, number];
  /** How much of its weight each leg takes: 1 planted, 0 in the air, eased as it comes down and as it leaves (the body gives to meet it). */
  load: [number, number, number, number];
  /**
   * The legs the pose has put in place itself: their bones' angles are in it already, and so is the turn of the plane they
   * bend in (a scratch turns the leg out at the hip). `dogSolve` leaves these alone; the others swing straight, splayed.
   */
  set: [boolean, boolean, boolean, boolean];
  turn: [Turn, Turn, Turn, Turn];
}
/** A turn as a quaternion. */
export type Turn = [x: number, y: number, z: number, w: number];
export const newDogPose = (): DogPose => ({
  ...newQuadPose(),
  mid: [0, 0, 0, 0],
  load: [0, 0, 0, 0],
  set: [false, false, false, false],
  turn: [
    [0, 0, 0, 1],
    [0, 0, 0, 1],
    [0, 0, 0, 1],
    [0, 0, 0, 1],
  ],
});

/** A gait of a dog's own: the shared timings and waves, and how the feet are carried. */
export interface DogGaitDef extends QuadGaitDef {
  /** The pastern's lean as the foot comes down and as it leaves the ground, over how it stands (rad, + the toes ahead), fore and hind. */
  land: readonly [fore: number, hind: number];
  leave: readonly [fore: number, hind: number];
  /** How far it folds back in the air (rad), and the paw at the toes. */
  tuck: readonly [fore: number, hind: number];
  /** How far ahead of where they stand the feet are set down and drawn back from (shares of the legs' height). */
  ahead: readonly [fore: number, hind: number];
  /** The body carried this share of the legs' height lower than it stands. */
  low: number;
}

/**
 * The walk: four beats, the hips swinging over the hind foot they stand on and the shoulders answering. The trot:
 * diagonal pairs, a short flight and a back that gives and springs with each. The gallop is the rotary one dogs use (hind
 * left, hind right, fore right, fore left), with a flight after the forefeet leave: the legs gathered under a rounded
 * back, which then hollows and lengthens as the hind feet drive.
 */
export const DOG_GAITS: Record<DogGait, DogGaitDef> = {
  walk: {
    ...QUAD_GAITS.walk,
    duty: [0.62, 0.62],
    lift: [0.15, 0.12],
    rise: [0.01, 0.12, 2],
    roll: [-0.035, 0.45, 1],
    sway: [0.1, 0.45, 1],
    nod: [0.045, 0.28, 2],
    poll: [-0.02, 0.3, 2],
    arch: [0.035, 0.1, 2],
    side: [0.12, 0.2, 1],
    twist: [0.1, 0.32, 1],
    stretch: [0.008, 0.1, 2],
    land: [0.26, 0.26],
    leave: [-0.5, -0.66],
    tuck: [0.75, 0.42],
    ahead: [0.14, 0.05],
    low: 0.012,
  },
  trot: {
    ...QUAD_GAITS.trot,
    duty: [0.4, 0.4],
    lift: [0.24, 0.19],
    rise: [0.034, 0.46, 2],
    pitch: [0.012, 0.2, 2],
    roll: [0.022, 0.0, 1],
    sway: [0.03, 0.0, 1],
    nod: [0.035, 0.24, 2],
    poll: [-0.02, 0.24, 2],
    arch: [0.055, 0.42, 2],
    side: [0.05, 0.0, 1],
    twist: [0.06, 0.1, 1],
    stretch: [0.01, 0.0, 2],
    land: [0.3, 0.3],
    leave: [-0.6, -0.85],
    tuck: [1.1, 0.62],
    ahead: [0.15, 0.05],
    low: 0.035,
  },
  gallop: {
    strike: [0.52, 0.44, 0, 0.08],
    duty: [0.2, 0.22],
    lift: [0.34, 0.26],
    freq: 2.3,
    rise: [0.05, 0.84, 1],
    pitch: [-0.1, 0.13, 1],
    roll: [0.015, 0.3, 1],
    sway: [0.02, 0.3, 1],
    nod: [-0.05, 0.12, 1],
    hindAhead: 0,
    hindOut: 0.12,
    pace: 14,
    arch: [0.4, 0.93, 1],
    side: [0.04, 0.2, 1],
    twist: [0.05, 0.1, 1],
    stretch: [-0.055, 0.93, 1],
    land: [0.42, 0.34],
    leave: [-0.8, -1.0],
    tuck: [1.35, 0.85],
    ahead: [0.17, 0.06],
    low: 0.09,
  },
};

/**
 * Each gait's speeds (in leg heights a second: `quadHeight`) and the stride it takes across them (in
 * leg heights): from the low speed to the high one the stride grows from the first to the second as
 * the square root of the way, so the cadence rises gently; past the last gait's high speed the
 * stride stays and the cadence takes the rest.
 */
export const DOG_STRIDES: Record<DogGait, { speeds: [number, number]; strides: [number, number] }> = {
  walk: { speeds: [0, 3.5], strides: [1.0, 1.7] },
  trot: { speeds: [3.5, 11], strides: [1.8, 3.0] },
  gallop: { speeds: [11, 24], strides: [3.5, 5.2] },
};

const ORDER: DogGait[] = ['walk', 'trot', 'gallop'];

/** The gait and stride (tiles a cycle) for a speed (tiles a second). */
export function dogStride(legs: QuadLegs, speed: number): { gait: DogGait; stride: number } {
  const h = quadHeight(legs);
  const r = speed / h;
  let gait: DogGait = 'gallop';
  for (const g of ORDER)
    if (r < DOG_STRIDES[g].speeds[1]) {
      gait = g;
      break;
    }
  const { speeds, strides } = DOG_STRIDES[gait];
  const u = Math.min(1, Math.max(0, (r - speeds[0]) / (speeds[1] - speeds[0])));
  return { gait, stride: h * (strides[0] + (strides[1] - strides[0]) * Math.sqrt(u)) };
}

/** A stride for a gait at a speed (tiles a second), within that gait's range of strides. */
function strideIn(legs: QuadLegs, gait: DogGait, speed: number): number {
  const h = quadHeight(legs);
  const { speeds, strides } = DOG_STRIDES[gait];
  const u = Math.min(1, Math.max(0, (speed / h - speeds[0]) / (speeds[1] - speeds[0])));
  return h * (strides[0] + (strides[1] - strides[0]) * Math.sqrt(u));
}

/**
 * The gait, stride and cadence (cycles a second) for a speed, no faster than `top` unless the
 * cadence would pass its cap: then it goes up a gait (walk, trot, gallop) before the stride is let
 * outrun the feet, so the feet only slide past the gallop's own cap.
 */
export function dogGaitFor(
  legs: QuadLegs,
  speed: number,
  cadence: Record<DogGait, number>,
  top: DogGait = 'gallop',
): { gait: DogGait; stride: number; rate: number } {
  let { gait, stride } = dogStride(legs, speed);
  if (ORDER.indexOf(gait) > ORDER.indexOf(top)) {
    gait = top;
    stride = strideIn(legs, gait, speed);
  }
  while (speed / stride > cadence[gait] && gait !== 'gallop') {
    gait = ORDER[ORDER.indexOf(gait) + 1]!;
    stride = Math.max(stride, strideIn(legs, gait, speed));
  }
  return { gait, stride, rate: Math.min(speed / stride, cadence[gait]) };
}

/** `a` eased toward `b` by `k` (0 to 1), into `out` (which may be `a`): where the body and the feet are. The bones are found after. */
export function blendQuadPose(a: DogPose, b: DogPose, k: number, out: DogPose = newDogPose()): DogPose {
  const m = (x: number, y: number): number => x + (y - x) * k;
  out.rise = m(a.rise, b.rise);
  out.sway = m(a.sway, b.sway);
  out.pitch = m(a.pitch, b.pitch);
  out.roll = m(a.roll, b.roll);
  out.nod = m(a.nod, b.nod);
  out.poll = m(a.poll, b.poll);
  mixFlex(a.flex, b.flex, k, out.flex);
  const nearer = k < 0.5 ? a : b;
  for (let i = 0; i < 4; i++) {
    // (A leg one of them has put in place itself goes with the nearer of the two.)
    const [lower, hoof] = [nearer.lower[i]!, nearer.hoof[i]!];
    out.hoof[i] = m(a.hoof[i]!, b.hoof[i]!);
    out.lower[i] = m(a.lower[i]!, b.lower[i]!);
    out.shift[i] = m(a.shift[i]!, b.shift[i]!);
    out.load[i] = m(a.load[i]!, b.load[i]!);
    out.planted[i] = nearer.planted[i]!;
    if ((out.set[i] = nearer.set[i]!)) {
      [out.lower[i], out.hoof[i]] = [lower, hoof];
      [out.upper[i], out.mid[i]] = [nearer.upper[i]!, nearer.mid[i]!];
      for (let c = 0; c < 4; c++) out.turn[i]![c] = nearer.turn[i]![c]!;
    }
    const fa = a.feet[i]!;
    const fb = b.feet[i]!;
    const fo = out.feet[i]!;
    for (let c = 0; c < 3; c++) fo[c] = m(fa[c]!, fb[c]!);
  }
  return out;
}

const TAU = Math.PI * 2;
const frac = (x: number): number => x - Math.floor(x);
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wave = (w: Wave | undefined, phase: number): number =>
  w ? w[0] * Math.cos(TAU * w[2] * (phase - w[1])) : 0;
/** A cubic from p0 to p1 over 0..1 with slopes m0 and m1 at its ends. */
const hermite = (p0: number, p1: number, m0: number, m1: number, t: number): number => {
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * p1 + (t3 - t2) * m1;
};

const tmp: QV = [0, 0, 0];
const tmp2: QV = [0, 0, 0];

/** Where leg `i`'s paw stands: the sole's middle, in the body's frame. */
const standFoot = (leg: DogLeg): QV => [
  leg.pivot[0],
  0,
  leg.pivot[2] + leg.upper * Math.sin(leg.rest[0]) + leg.lower * Math.sin(leg.rest[1]),
];

/** The paw flat on level ground: its turn at the toes for a pastern's angle and the body's pitch. */
const flatPaw = (leg: DogLeg, pose: DogPose, i: number): number => pose.lower[i]! - leg.stand[2] - pose.pitch;

/** Aims leg `i` at a place in the world, its pastern leaning `lean` from straight down there (+ the toes ahead), its paw flat or tipped (`tip` + the toes down). */
function aim(leg: DogLeg, out: DogPose, i: number, at: QV, lean: number, planted: boolean, tip = 0): void {
  const f = out.feet[i]!;
  f[0] = at[0];
  f[1] = at[1];
  f[2] = at[2];
  out.lower[i] = lean + out.pitch;
  out.hoof[i] = flatPaw(leg, out, i) + tip;
  out.planted[i] = planted;
  out.load[i] = planted ? 1 : 0;
}

/** Bends a pose round into a turn, before it is solved: the head and the rump both toward the way it is going (`side`, rad at either end, + to its left), leaning in. */
export function dogTurn(pose: DogPose, side: number): DogPose {
  if (pose.flex.at[3]) pose.flex.f[1] += side;
  pose.roll -= 0.3 * side;
  return pose;
}

/** The body's frame in the world and back: T(sway, rise) T(c) Rx(pitch) Rz(roll) T(-c), as quadGait.ts has it. */
const fr = { cp: 1, sp: 0, cr: 1, sr: 0, c: [0, 0, 0] as QV };
function enter(legs: QuadLegs, pose: QuadPose): void {
  fr.cp = Math.cos(pose.pitch);
  fr.sp = Math.sin(pose.pitch);
  fr.cr = Math.cos(pose.roll);
  fr.sr = Math.sin(pose.roll);
  fr.c = quadCenter(legs);
}
function toBody(pose: QuadPose, p: QV, out: QV): QV {
  const c = fr.c;
  const x = p[0] - pose.sway - c[0];
  const y = p[1] - pose.rise - c[1];
  const z = p[2] - c[2];
  const y1 = y * fr.cp + z * fr.sp;
  out[0] = x * fr.cr + y1 * fr.sr + c[0];
  out[1] = -x * fr.sr + y1 * fr.cr + c[1];
  out[2] = -y * fr.sp + z * fr.cp + c[2];
  return out;
}

const REACH = 0.992;

/** How far short of the toes' joint leg `i` falls with the pastern drawn in line (0: it reaches), and how much lowering the body closes it. */
function short(legs: DogLegs, pose: DogPose, i: number): number {
  const leg = legs[i]!;
  const hip = bodyToTravel(legs, pose, quadPivot(leg, pose, i, tmp), tmp2);
  const f = pose.feet[i]!;
  const [up, ahead] = leg.toe;
  const tip = pose.hoof[i]! - (pose.lower[i]! - leg.stand[2]) + pose.pitch;
  const [ct, st] = [Math.cos(tip), Math.sin(tip)];
  const dx = f[0] - hip[0];
  const dy = f[1] + up * ct + ahead * st - hip[1];
  const dz = f[2] + up * st - ahead * ct - hip[2];
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const [a, b, c] = leg.bones;
  return ((d - (a + b + c) * REACH) * d) / Math.max(1e-4, Math.abs(dy));
}

/**
 * Finds the bones above each pastern, for a pose whose body and feet are where they are to be: the body lowered first until every
 * foot that carries it is in reach, a heel lifted where a leg is drawn out long. Records the largest miss of a planted paw.
 */
export function dogSolve(legs: DogLegs, pose: DogPose): DogPose {
  for (let k = 0; k < 4; k++) {
    let worst = 0;
    for (let i = 0; i < 4; i++)
      if (pose.load[i]) worst = Math.max(worst, short(legs, pose, i) * pose.load[i]!);
    if (worst <= 1e-6) break;
    pose.rise -= worst * 1.02;
  }
  enter(legs, pose);
  let miss = 0;
  for (let i = 0; i < 4; i++) if (!pose.set[i]) miss = Math.max(miss, solveLeg(legs[i]!, pose, i));
  pose.miss = miss;
  return pose;
}

function solveLeg(leg: DogLeg, pose: DogPose, i: number): number {
  const t = toBody(pose, pose.feet[i]!, tmp2);
  const p = quadPivot(leg, pose, i, tmp);
  const [dx, dy, dz] = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
  // The leg swings in a plane through its pivot, splayed to where the foot is.
  const wide = clamp(Math.atan2(dx, Math.max(1e-4, -dy)), -0.75, 0.75);
  pose.splay[i] = wide;
  return bend(leg, pose, i, dx * Math.sin(wide) - dy * Math.cos(wide), dz);
}

/** A way in the world as the body has it, whichever way it is tipped (after `enter`). */
const inBody = ([x, y, z]: Readonly<QV>): QV => {
  const y1 = y * fr.cp + z * fr.sp;
  return [x * fr.cr + y1 * fr.sr, y1 * fr.cr - x * fr.sr, z * fr.cp - y * fr.sp];
};

/** The turn of a leg whose own way ahead is `f` (a unit) and whose foot is at `d` from its pivot, and how far down and ahead that is. */
function lay(d: Readonly<QV>, f: Readonly<QV>, out: Turn): [down: number, ahead: number] {
  const ahead = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  const u: QV = [ahead * f[0] - d[0], ahead * f[1] - d[1], ahead * f[2] - d[2]];
  const down = Math.hypot(...u);
  for (const c of [0, 1, 2] as const) u[c] /= down;
  turnOf([u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]], u, f, out);
  return [down, ahead];
}

/**
 * A leg turned out at the hip and drawn up beside the body, its foot where the pose has it. What is ahead for such a leg is
 * out from the flank, so its stifle points there and none of it is inside the body; what is down is on toward its foot.
 */
function turnOut(leg: DogLeg, pose: DogPose, i: number): void {
  const t = toBody(pose, pose.feet[i]!, tmp2);
  const p = quadPivot(leg, pose, i, tmp);
  const f = inBody([0.796 * Math.sign(leg.pivot[0]), -0.1, 0.597]);
  const [down, ahead] = lay([t[0] - p[0], t[1] - p[1], t[2] - p[2]], f, pose.turn[i]!);
  pose.set[i] = true;
  bend(leg, pose, i, down, ahead);
}

/** The turn that lays the axes on these three. */
function turnOf(x: Readonly<QV>, y: Readonly<QV>, z: Readonly<QV>, out: Turn): void {
  const [xx, yy, zz] = [x[0], y[1], z[2]];
  // From the largest of the four, or a half turn is lost in rounding.
  const by = [1 + xx - yy - zz, 1 - xx + yy - zz, 1 - xx - yy + zz, 1 + xx + yy + zz];
  const most = by.indexOf(Math.max(...by));
  const s = 2 * Math.sqrt(by[most]!);
  const [a, b, c] = [y[2] - z[1], z[0] - x[2], x[1] - y[0]];
  const [d, e, f] = [x[1] + y[0], x[2] + z[0], y[2] + z[1]];
  const q = (
    [
      [s / 4, d / s, e / s, a / s],
      [d / s, s / 4, f / s, b / s],
      [e / s, f / s, s / 4, c / s],
      [a / s, b / s, c / s, s / 4],
    ] as const
  )[most]!;
  for (let k = 0; k < 4; k++) out[k] = q[k]!;
}

/** From one turn to another, evenly and the short way. */
function between(a: Readonly<Turn>, b: Readonly<Turn>, k: number, out: Turn): void {
  let dot = 0;
  for (let c = 0; c < 4; c++) dot += a[c]! * b[c]!;
  const way = Math.sign(dot) || 1;
  const angle = Math.acos(Math.min(1, Math.abs(dot)));
  const [ka, kb] =
    angle < 1e-3
      ? [1 - k, k]
      : [Math.sin((1 - k) * angle) / Math.sin(angle), Math.sin(k * angle) / Math.sin(angle)];
  for (let c = 0; c < 4; c++) out[c] = a[c]! * ka + b[c]! * kb * way;
}

/** The two bones above the pastern in the plane a leg bends in, its foot `down` from its pivot and `dz` ahead. Returns how far short it falls. */
function bend(leg: DogLeg, pose: DogPose, i: number, down: number, dz: number): number {
  const [U, V, M] = leg.bones;
  const [up, ahead] = leg.toe;
  // The toes' joint: over the sole and behind its middle, as the paw is turned.
  let low = pose.lower[i]!;
  const turn = pose.hoof[i]! - (low - leg.stand[2]);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const td = down - (up * c + ahead * s);
  const tz = dz + up * s - ahead * c;
  const most = (U + V) * REACH;
  const far = (a: number): number => Math.hypot(td - M * Math.cos(a), tz - M * Math.sin(a));
  if (far(low) > most) {
    // Out of reach as it leans: the heel comes up, no more than it must.
    const line = Math.atan2(tz, td);
    let [lo, hi] = [0, 1];
    for (let k = 0; k < 7; k++) {
      const m = (lo + hi) / 2;
      if (far(low + (line - low) * m) > most) lo = m;
      else hi = m;
    }
    low += (line - low) * hi;
    pose.lower[i] = low;
    pose.hoof[i] = turn + low - leg.stand[2];
  }
  const wd = td - M * Math.cos(low);
  const wz = tz - M * Math.sin(low);
  const r = clamp(Math.hypot(wd, wz), Math.abs(U - V) * 1.06, U + V - 1e-6);
  const inner = Math.acos(clamp((U * U + r * r - V * V) / (2 * U * r), -1, 1));
  const upper = Math.atan2(wz, wd) + leg.knee * inner;
  pose.upper[i] = upper;
  pose.mid[i] = Math.atan2(wz - U * Math.sin(upper), wd - U * Math.cos(upper));
  if (!pose.planted[i]) return 0;
  const [ed, ez] = [
    U * Math.cos(upper) + V * Math.cos(pose.mid[i]!),
    U * Math.sin(upper) + V * Math.sin(pose.mid[i]!),
  ];
  return Math.hypot(ed - wd, ez - wz);
}

/**
 * The dog at `phase` (0 to 1) of a gait's cycle, covering `stride` tiles a cycle: the body and the feet, still to be
 * solved. The travel frame moves forward `stride * phase` through the cycle; a planted foot then stays put.
 */
export function dogGait(
  legs: DogLegs,
  gait: DogGait,
  phase: number,
  stride: number,
  out: DogPose = newDogPose(),
): DogPose {
  const g = DOG_GAITS[gait];
  const ph = frac(phase);
  const h = quadHeight(legs);
  const half = Math.abs(legs[0].pivot[0]) || 0.05;
  out.set.fill(false);
  out.rise = (wave(g.rise, ph) - g.low) * h;
  out.pitch = wave(g.pitch, ph);
  out.roll = wave(g.roll, ph);
  out.sway = wave(g.sway, ph) * half;
  out.nod = wave(g.nod, ph);
  out.poll = wave(g.poll, ph);
  out.miss = 0;
  bendBack(legs, out, wave(g.arch, ph), wave(g.side, ph), wave(g.twist, ph), 1 + wave(g.stretch, ph));
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    const hind = i >= 2 ? 1 : 0;
    const duty = g.duty[hind];
    const len = stride * duty;
    const rest = standFoot(leg);
    const x = rest[0] * (1 + (hind ? g.hindOut : 0));
    const mid = rest[2] + g.ahead[hind] * h;
    const u = frac(ph - g.strike[i]!);
    const [land, leave] = [g.land[hind], g.leave[hind]];
    if (u < duty) {
      // Down: back under the body at the ground's speed, the heel coming up as the leg is drawn out behind.
      const s = u / duty;
      const q = 1 - 2 * s;
      const lean = leg.stand[2] + (q > 0 ? land * q : leave * q * q);
      aim(leg, out, i, [x, 0, mid + len / 2 - stride * u], lean, true, 0.7 * smooth(0.72, 1, s));
    } else {
      const sw = 1 - duty;
      const w = (u - duty) / sw;
      const z = mid + hermite(-len / 2, len / 2, -stride * sw, -stride * sw, w);
      const y = g.lift[hind] * h * Math.sin(Math.PI * (w + 0.42 * w * (1 - w)));
      // Folded as it comes through (most of it early), and set out again to land.
      const fold = Math.sin(Math.PI * w ** 0.82) ** 1.15;
      const lean = leg.stand[2] + leave + (land - leave) * smooth(0.12, 1, w) - g.tuck[hind] * fold;
      aim(leg, out, i, [x, y, z], lean, false, 0.7 * (1 - smooth(0, 0.35, w)));
      out.load[i] = smooth(0.74, 1, w) + 1 - smooth(0, 0.26, w);
      // The paw hangs from the wrist in the air.
      out.hoof[i] = out.hoof[i]! * (1 - fold) + (hind ? 0.55 : 0.85) * fold;
    }
    // (The shoulder blade rides forward and back over the ribs with its leg; a hip hardly moves.)
    const most = leg.slide * h * 0.62;
    out.shift[i] = most * Math.tanh((leg.slide * (out.feet[i]![2] - rest[2])) / most);
  }
  return out;
}

/** The body set down with its hip joints `hipY` over the ground and its shoulder joints `foreY`, the back bent as it is, rolled by `roll`. */
function seat(legs: DogLegs, out: DogPose, hipY: number, foreY: number, roll = 0): void {
  out.roll = roll;
  out.sway = 0;
  out.rise = 0;
  out.shift.fill(0);
  const height = (i: number): number => {
    const a = bodyToTravel(legs, out, flexPoint(out.flex, legs[i]!.pivot, tmp), tmp2)[1];
    return (a + bodyToTravel(legs, out, flexPoint(out.flex, legs[i + 1]!.pivot, tmp), tmp2)[1]) / 2;
  };
  const span = legs[0].pivot[2] - legs[2].pivot[2];
  out.pitch = 0;
  for (let k = 0; k < 5; k++) out.pitch += clamp((height(0) - height(2) - (foreY - hipY)) / span, -0.5, 0.5);
  out.rise = hipY - height(2);
}

/** Where the body has leg `i`'s pivot now, in the world. */
const pivotAt = (legs: DogLegs, out: DogPose, i: number): QV => [
  ...bodyToTravel(legs, out, quadPivot(legs[i]!, out, i, tmp), tmp2),
];

/** A leg folded beside the body as a dog sits or lies: the shin along the ground, the paw under the stifle. */
function foldHind(legs: DogLegs, out: DogPose, i: number, h: number, ahead: number, wide: number): void {
  const p = pivotAt(legs, out, i);
  aim(legs[i]!, out, i, [p[0] * wide, 0.004 * h, p[2] + ahead * h], 1.46, false);
}

/**
 * A still pose, still to be solved. `t` runs 0 to 1 through a breath (and, for `scratch`, the foot's quick strokes ride
 * on it at seven a breath).
 */
export function dogRest(legs: DogLegs, rest: DogRest, t = 0, out: DogPose = newDogPose()): DogPose {
  const h = quadHeight(legs);
  const breath = Math.sin(TAU * t);
  const [fl, , hl] = legs;
  out.nod = breath * 0.012;
  out.poll = 0;
  out.rise = breath * 0.004 * h;
  out.pitch = out.roll = out.sway = out.miss = 0;
  clearFlex(out.flex);
  out.shift.fill(0);
  out.set.fill(false);
  if (rest === 'stand') {
    bendBack(legs, out, 0.012 * breath);
    for (let i = 0; i < 4; i++) aim(legs[i]!, out, i, standFoot(legs[i]!), legs[i]!.stand[2], true);
    return out;
  }
  if (rest === 'sit' || rest === 'scratch') {
    // The rump on the ground and the pelvis under it, the back rounding up from there to straight forelegs.
    const scratch = rest === 'scratch';
    const k = scratch ? Math.sin(TAU * 7 * t) : 0;
    bendBack(legs, out, 0.42 + 0.02 * breath, scratch ? -0.3 : 0, scratch ? -0.12 + 0.03 * k : 0);
    seat(legs, out, 0.33 * h, 0.95 * h + 0.004 * h * breath, scratch ? 0.16 : 0);
    for (let i = 0; i < 2; i++) {
      const p = pivotAt(legs, out, i);
      aim(legs[i]!, out, i, [p[0] * 0.92, 0, p[2] - 0.02 * h], fl.stand[2] + 0.06, true);
    }
    foldHind(legs, out, 3, h, 0.5, 1.45);
    if (scratch) {
      // The left hind foot up at the side of the neck, raking quickly.
      const p = pivotAt(legs, out, 0);
      const at: QV = [p[0] + 0.17 * h, p[1] + (0.12 + 0.07 * k) * h, p[2] - (0.02 - 0.05 * k) * h];
      aim(hl, out, 2, at, 0, false);
      out.lower[2] = -0.3;
      out.hoof[2] = 0.35 + 0.25 * k;
      enter(legs, out);
      turnOut(hl, out, 2);
    } else foldHind(legs, out, 2, h, 0.5, 1.45);
    return out;
  }
  if (rest === 'bow') {
    // The play bow: the elbows down and the forearms flat ahead, the rump up on straight hind legs, the back hollow between.
    bendBack(legs, out, -0.34);
    seat(legs, out, hl.pivot[1] * 1.0, 0.36 * h);
    for (let i = 0; i < 2; i++) {
      const p = pivotAt(legs, out, i);
      aim(legs[i]!, out, i, [p[0], 0, p[2] + 0.74 * h], 1.42, true);
    }
    for (let i = 2; i < 4; i++) aim(legs[i]!, out, i, standFoot(legs[i]!), hl.stand[2], true);
    return out;
  }
  if (rest === 'down') {
    // A sphinx: the chest on the ground, the forelegs flat out in front, the hind legs folded beside.
    bendBack(legs, out, 0.16 + 0.015 * breath, 0.05);
    seat(legs, out, 0.3 * h, 0.35 * h + 0.004 * h * breath, 0.03);
    for (let i = 0; i < 2; i++) {
      const p = pivotAt(legs, out, i);
      aim(legs[i]!, out, i, [p[0] * 0.95, 0.004 * h, p[2] + 0.72 * h], 1.46, false);
    }
    foldHind(legs, out, 2, h, 0.5, 1.5);
    foldHind(legs, out, 3, h, 0.46, 1.5);
    return out;
  }
  // On its side (+ roll: the left side up): flopped with the legs out, or curled round with them tucked.
  const curl = rest === 'curl';
  bendBack(legs, out, curl ? 1.12 + 0.02 * breath : -0.06, 0, 0);
  out.roll = curl ? 1.24 : 1.44;
  out.pitch = curl ? 0.02 : 0;
  // The body's middle about its half width over the ground, the far side down.
  out.rise = -quadCenter(legs)[1] + Math.abs(fl.pivot[0]) * (curl ? 1.9 : 1.62) + 0.006 * h * breath;
  // (Lying down it is easier to say how a leg lies on the body: down and ahead of its pivot, in the body's own frame.)
  const lay = (i: number, down: number, ahead: number, lean: number, off: number): void => {
    const p = quadPivot(legs[i]!, out, i, tmp);
    const f = bodyToTravel(legs, out, [p[0] + off * h, p[1] - down * h, p[2] + ahead * h], [0, 0, 0]);
    aim(legs[i]!, out, i, f, lean - out.pitch, false);
    out.hoof[i] = 0.25;
  };
  if (curl) {
    lay(0, 0.42, 0.18, 0.2, -0.1);
    lay(1, 0.36, 0.28, 0.1, 0.02);
    lay(2, 0.42, 0.42, 0.9, -0.12);
    lay(3, 0.36, 0.5, 1.0, 0.02);
  } else {
    lay(0, 0.8, 0.26, 0.15, -0.16);
    lay(1, 0.84, 0.05, 0.1, 0.02);
    lay(2, 0.86, 0.02, -0.1, -0.16);
    lay(3, 0.88, -0.2, -0.3, 0.02);
  }
  return out;
}

/** What rides on the body: the neck and head, the ears, the tail and the hips. Angles in the world, whatever the body does under them. */
export interface DogLook {
  /** The neck's droop from how it stands (+ down), and the head's own pitch (+ the nose down). */
  neck: number;
  headPitch: number;
  /** The head turned (+ to its left) and tilted to a side (+ its left ear up). */
  headYaw: number;
  headTilt: number;
  /** The ears about their roots: + forward and up (pricked, alert), - back (flat, content); and how they swing, their tips after their roots. */
  ears: number;
  earSwing: number;
  /** The tail about its root: lift (+ up) and its turn this moment (+ to the left); and how it bends on from there: up, and round. */
  tailLift: number;
  tailYaw: number;
  tailCurl: number;
  tailWave: number;
  /** The hips swung about the shoulders (+ rump to the left): a wag of the whole back end. */
  hips: number;
}

/** One look eased toward another (`u` 0 to 1). */
export function mixDogLook(a: Readonly<DogLook>, b: Readonly<DogLook>, u: number, out: DogLook): DogLook {
  const m = (x: number, y: number): number => x + (y - x) * u;
  out.neck = m(a.neck, b.neck);
  out.headPitch = m(a.headPitch, b.headPitch);
  out.headYaw = m(a.headYaw, b.headYaw);
  out.headTilt = m(a.headTilt, b.headTilt);
  out.ears = m(a.ears, b.ears);
  out.earSwing = m(a.earSwing, b.earSwing);
  out.tailLift = m(a.tailLift, b.tailLift);
  out.tailYaw = m(a.tailYaw, b.tailYaw);
  out.tailCurl = m(a.tailCurl, b.tailCurl);
  out.tailWave = m(a.tailWave, b.tailWave);
  out.hips = m(a.hips, b.hips);
  return out;
}

/**
 * A wag on top of a look: `amp` (rad at the tail's root) at `turn` of its swing (cycles). It starts at the hips (`hips`, how much
 * of the dog is in it) and runs down the tail, each part a little after the last.
 */
export function dogWag(look: DogLook, turn: number, amp: number, hips = 1): DogLook {
  const sin = (at: number): number => Math.sin(TAU * (turn + at));
  look.hips += 0.11 * amp * hips * sin(0.12);
  look.tailYaw += amp * sin(0);
  look.tailWave += 1.1 * amp * sin(-0.17);
  return look;
}

export function newDogLook(): DogLook {
  return {
    neck: 0,
    headPitch: 0,
    headYaw: 0,
    headTilt: 0,
    ears: 0,
    earSwing: 0,
    tailLift: 0,
    tailYaw: 0,
    tailCurl: 0,
    tailWave: 0,
    hips: 0,
  };
}

/** The stand with a shake running through it (`t` 0 to 1 over the shake): the head throws it first and it runs down the back to the tail. */
export function dogShake(legs: DogLegs, t: number, out: DogPose = newDogPose()): DogPose {
  dogRest(legs, 'stand', 0, out);
  const env = Math.sin(Math.PI * clamp(t, 0, 1));
  const a = TAU * 4.5 * t;
  out.roll = 0.1 * env * Math.sin(a - 0.5);
  out.sway = 0.18 * env * Math.sin(a - 0.5) * Math.abs(legs[0].pivot[0]);
  out.rise -= 0.05 * env * quadHeight(legs);
  bendBack(legs, out, 0.05 * env, 0.14 * env * Math.sin(a - 0.9), 0.42 * env * Math.sin(a - 0.3));
  return out;
}

const stretchStand = newDogPose();
const stretchBow = newDogPose();

/** The stretch on getting up (`t` 0 to 1): down into the play bow, held a moment, and up again. */
export function dogStretch(legs: DogLegs, t: number, out: DogPose = newDogPose()): DogPose {
  const k = smooth(0, 1, Math.sin(Math.PI * clamp(t, 0, 1)) * 1.2);
  dogRest(legs, 'stand', 0, stretchStand);
  dogRest(legs, 'bow', 0, stretchBow);
  return blendQuadPose(stretchStand, stretchBow, k, out);
}

const seated = newDogPose();
const raking = newDogPose();
const [folded, aside, going, coming] = [0, 1, 2, 3].map((): Turn => [0, 0, 0, 1]) as [Turn, Turn, Turn, Turn];

/**
 * The scratch (`t` 0 to 1 over it), from sitting and back: the left hind leg turns out at the hip as it comes up beside the
 * body, its foot rakes at the neck, and it goes down again the same way.
 */
export function dogScratch(legs: DogLegs, t: number, out: DogPose = newDogPose()): DogPose {
  const k = smooth(0, 0.22, t) * (1 - smooth(0.8, 1, t));
  dogRest(legs, 'sit', t, seated);
  dogRest(legs, 'scratch', 1.1 * t, raking);
  // The leg goes by its joints, round by its side: a foot drawn straight from the ground to the neck goes through the ribs.
  lay(inBody([0.9, 0, 0.44]), inBody([0, 1, 0]), aside);
  enter(legs, seated);
  solveLeg(legs[2], seated, 2);
  folded[2] = Math.sin(seated.splay[2] / 2);
  folded[3] = Math.cos(seated.splay[2] / 2);
  between(folded, aside, k, going);
  between(aside, raking.turn[2], k, coming);
  blendQuadPose(seated, raking, k, out);
  for (const bone of ['upper', 'mid', 'lower', 'hoof'] as const)
    out[bone][2] = seated[bone][2] + (raking[bone][2] - seated[bone][2]) * k;
  between(going, coming, k, out.turn[2]);
  out.set[2] = true;
  return out;
}

/**
 * The look that goes with a motion or a pose (its name as `dogStride`, `dogRest` or the acts call
 * it), `t` 0 to 1 through it: the head, the ears, the tail's carriage and wag, the hips. The pets layer starts from
 * this and turns the head toward whoever the dog is watching.
 */
export function dogLookFor(motion: string, t: number, out: DogLook = newDogLook()): DogLook {
  const sin = (n: number, at = 0): number => Math.sin(TAU * (n * t + at));
  Object.assign(out, NO_LOOK);
  const wag = (amp: number, n: number, k = 1): void => void dogWag(out, n * t, amp, k);
  switch (motion) {
    case 'walk':
      out.neck = 0.12;
      out.headPitch = 0.04;
      wag(0.3, 1, 0.4);
      out.tailLift = 0.08 + 0.05 * sin(2, 0.2);
      out.earSwing = 0.12 * sin(2, 0.1);
      break;
    case 'trot':
      out.neck = 0.16;
      out.headPitch = 0.02;
      out.ears = -0.12;
      wag(0.16, 1, 0.5);
      out.tailLift = 0.2 + 0.1 * sin(2, 0.12);
      out.tailCurl = 0.16 * sin(2, -0.08);
      out.earSwing = 0.42 * sin(2, -0.1);
      break;
    case 'gallop':
      out.neck = 0.42;
      out.headPitch = 0.06;
      out.ears = -0.6;
      out.tailLift = 0.42 + 0.2 * sin(1, 0.35);
      out.tailCurl = 0.3 * sin(1, 0.15);
      out.earSwing = 0.5 + 0.55 * sin(1, 0.05);
      break;
    case 'stand':
      out.ears = 0.35;
      wag(0.2, 1);
      break;
    case 'sit':
      out.headPitch = 0.02;
      out.neck = -0.05;
      out.ears = 0.6;
      out.tailLift = -0.35;
      wag(0.24, 1, 0.15);
      break;
    case 'down':
      out.neck = -0.12;
      out.headPitch = 0.05;
      out.ears = 0.15;
      out.tailLift = -0.4;
      out.tailYaw = 0.25;
      out.tailWave = 0.6;
      break;
    case 'flop':
      out.neck = 0.55;
      out.headPitch = 0.1;
      out.headYaw = -0.5;
      out.ears = -0.3;
      out.tailLift = 0.1;
      out.tailWave = -0.3;
      break;
    case 'curl':
      // On its side, so the nose and the tail come round toward the belly by pitch and lift, not by yaw.
      out.neck = 1.35;
      out.headPitch = 2.1;
      out.headYaw = -0.35;
      out.ears = -0.4;
      out.tailLift = -0.5;
      out.tailCurl = -1.7;
      break;
    case 'bow':
    case 'stretch': {
      const k = Math.sin(Math.PI * t);
      out.neck = -0.35 * k;
      out.headPitch = -0.1 * k;
      out.ears = 0.3 - 0.6 * k;
      out.tailLift = 0.3 * k;
      out.tailCurl = 0.35 * k;
      out.tailYaw = 0.25 * k * sin(3);
      out.tailWave = 0.35 * k * sin(3, -0.17);
      break;
    }
    case 'shake': {
      const env = Math.sin(Math.PI * clamp(t, 0, 1));
      out.neck = 0.3 * env;
      out.headPitch = 0.25 * env;
      out.headYaw = 0.22 * env * sin(4.5, 0.14);
      out.headTilt = 0.75 * env * sin(4.5, 0.1);
      out.ears = -0.3 * env;
      out.earSwing = 0.7 * env * sin(9, 0.1);
      out.tailYaw = 0.35 * env * sin(4.5, -0.2);
      out.tailWave = 0.8 * env * sin(4.5, -0.38);
      break;
    }
    case 'scratch':
      out.neck = 0.3;
      out.headPitch = 0.35;
      out.headYaw = 0.55;
      out.headTilt = -0.4 + 0.05 * sin(7);
      out.ears = -0.25;
      out.earSwing = 0.2 * sin(7, 0.2);
      out.tailLift = -0.35;
      out.tailYaw = -0.3;
      break;
    case 'sniff':
      out.neck = 1.45;
      out.headPitch = 0.5 + 0.06 * sin(6);
      out.headYaw = 0.16 * sin(1, 0.2);
      out.earSwing = 0.1 * sin(6);
      out.tailLift = 0.25;
      wag(0.24, 2, 0.6);
      break;
  }
  return out;
}
const NO_LOOK: Readonly<DogLook> = newDogLook();
