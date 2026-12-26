// How a dog (and the wolf) moves and rests, as plain sums on the shared four-legged gait
// (quadGait.ts). The pets layer and the gallery's beasts page both ask this module, so what the page
// shows is what the valley does. No Three here; kits/dogs.ts turns a pose and a look into matrices.
//
// - `DOG_GAITS`: a dog's walk, trot and rotary gallop (its own timings on the shared sums).
// - `dogStride(legs, speed)`: which gait and how long a stride for a speed, so that a dog lengthens
//   its stride as it goes faster and changes up a gait before its feet would patter.
// - `dogRest(legs, rest, t)`: the still poses on the same bones: stand, sit, down (a sphinx), flop
//   (on its side in the sun), curl (asleep), bow (the stretch's play bow) and scratch (sitting, a
//   hind foot at its ear).
// - `blendQuadPose`: one pose eased toward another (sitting down, lying down, a gait changing).
// - `DogLook`: what rides on the body: the head's pitch and turn, the ears, the tail's lift and wag,
//   the hips' wag.
import { clearFlex, mixFlex } from './flex';
import {
  bodyToTravel,
  newQuadPose,
  QUAD_GAITS,
  quadCenter,
  quadGait,
  quadHeight,
  quadPivot,
  quadRest,
  quadSolve,
  restFoot,
  type QuadGaitDef,
  type QuadLegs,
  type QuadPose,
  type QV,
} from './quadGait';

export type DogGait = 'walk' | 'trot' | 'gallop';
export type DogRest = 'stand' | 'sit' | 'down' | 'flop' | 'curl' | 'bow' | 'scratch';

/**
 * A dog's gaits. The walk and the trot are the shared ones with a dog's timing (a longer reach, the
 * trot a touch more airborne); the gallop is the rotary one dogs use (hind left, hind right, fore
 * right, fore left), with a flight after the forefeet leave.
 */
export const DOG_GAITS: Record<DogGait, QuadGaitDef> = {
  walk: { ...QUAD_GAITS.walk, duty: [0.62, 0.62], lift: [0.22, 0.18], nod: [0.05, 0.25, 2] },
  trot: {
    ...QUAD_GAITS.trot,
    duty: [0.4, 0.4],
    lift: [0.3, 0.26],
    rise: [0.025, 0.46, 2],
    pitch: [0.012, 0.2, 2],
    nod: [0.02, 0.2, 2],
  },
  gallop: {
    strike: [0.52, 0.44, 0, 0.08],
    duty: [0.27, 0.3],
    lift: [0.34, 0.3],
    freq: 2.3,
    rise: [0.05, 0.82, 1],
    pitch: [-0.08, 0.1, 1],
    roll: [0.01, 0.3, 1],
    sway: [0.01, 0.3, 1],
    nod: [-0.1, 0.12, 1],
    hindAhead: 0.04,
    hindOut: 0.1,
    pace: 14,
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

/** `a` eased toward `b` by `k` (0 to 1), into `out` (which may be `a`). Angles are near enough to blend straight. */
export function blendQuadPose(a: QuadPose, b: QuadPose, k: number, out: QuadPose = newQuadPose()): QuadPose {
  const m = (x: number, y: number): number => x + (y - x) * k;
  out.rise = m(a.rise, b.rise);
  out.sway = m(a.sway, b.sway);
  out.pitch = m(a.pitch, b.pitch);
  out.roll = m(a.roll, b.roll);
  out.nod = m(a.nod, b.nod);
  out.poll = m(a.poll, b.poll);
  mixFlex(a.flex, b.flex, k, out.flex);
  for (let i = 0; i < 4; i++) {
    out.hoof[i] = m(a.hoof[i]!, b.hoof[i]!);
    out.upper[i] = m(a.upper[i]!, b.upper[i]!);
    out.lower[i] = m(a.lower[i]!, b.lower[i]!);
    out.splay[i] = m(a.splay[i]!, b.splay[i]!);
    out.shift[i] = m(a.shift[i]!, b.shift[i]!);
    out.planted[i] = k < 0.5 ? a.planted[i]! : b.planted[i]!;
    const fa = a.feet[i]!;
    const fb = b.feet[i]!;
    const fo = out.feet[i]!;
    for (let c = 0; c < 3; c++) fo[c] = m(fa[c]!, fb[c]!);
  }
  out.miss = Math.max(a.miss, b.miss);
  return out;
}

const tmp: QV = [0, 0, 0];
const tmp2: QV = [0, 0, 0];

/** Sets the body's pitch and roll, then lifts or lowers it so the hind pivots stand `hipY` over the ground. */
function placeBody(legs: QuadLegs, out: QuadPose, pitch: number, roll: number, hipY: number): void {
  out.pitch = pitch;
  out.roll = roll;
  out.sway = 0;
  out.rise = 0;
  for (let i = 0; i < 4; i++) out.shift[i] = 0;
  const a = bodyToTravel(legs, out, quadPivot(legs[2], out, 2, tmp), tmp2)[1];
  const b = bodyToTravel(legs, out, quadPivot(legs[3], out, 3, tmp), tmp)[1];
  out.rise = hipY - (a + b) / 2;
}

/** Leg `i`'s pivot where the body now puts it (travel frame). */
function pivotAt(legs: QuadLegs, out: QuadPose, i: number, to: QV): QV {
  return bodyToTravel(legs, out, quadPivot(legs[i]!, out, i, tmp), to);
}

/** Sets leg `i`'s bones directly (radians from the body's down, + tip forward; the lower by its fold). */
function bend(legs: QuadLegs, out: QuadPose, i: number, upper: number, fold: number): void {
  const leg = legs[i]!;
  out.upper[i] = upper;
  out.lower[i] = upper - leg.bend * fold;
  out.splay[i] = 0;
  out.planted[i] = false;
}

/**
 * A still pose. `t` runs 0 to 1 through a breath (and, for `scratch`, the foot's quick strokes ride
 * on it at seven a breath). The forefeet of `sit` and `bow` and every foot of `stand` are planted
 * and reach (`miss` 0); the lying poses set their bones outright.
 */
export function dogRest(legs: QuadLegs, rest: DogRest, t = 0, out: QuadPose = newQuadPose()): QuadPose {
  if (rest === 'stand') return quadRest(legs, 'stand', t, out);
  const h = quadHeight(legs);
  const breath = Math.sin(Math.PI * 2 * t);
  out.nod = breath * 0.01;
  out.poll = 0;
  clearFlex(out.flex);
  out.hoof.fill(0);
  const fl = legs[0];
  const hl = legs[2];
  const zSpan = fl.pivot[2] - hl.pivot[2];
  const foreLen = fl.upper + fl.lower;
  if (rest === 'sit' || rest === 'scratch') {
    // The haunches on the ground, the forelegs a little ahead of the chest: the pitch that stands them.
    const hipY = 0.3 * h;
    const s = Math.min(0.95, (foreLen * 0.9 - hipY) / zSpan);
    placeBody(legs, out, -Math.asin(s) + 0.02 * breath, 0, hipY + 0.004 * h * breath);
    for (let i = 0; i < 2; i++) {
      const p = pivotAt(legs, out, i, out.feet[i]!);
      p[1] = 0;
      p[2] += 0.2 * h;
      out.planted[i] = true;
    }
    // The hind legs folded forward along the ground beside the belly, the paws a little out.
    for (let i = 2; i < 4; i++) {
      const p = pivotAt(legs, out, i, out.feet[i]!);
      p[0] *= 1.35;
      p[1] = 0.02 * h;
      p[2] += 0.72 * h;
      out.planted[i] = false;
    }
    if (rest === 'scratch') {
      // The left hind foot up at the left ear, raking quickly.
      const f = out.feet[2]!;
      const k = Math.sin(Math.PI * 2 * 7 * t);
      const p = pivotAt(legs, out, 2, tmp2);
      f[0] = p[0] * 2.1;
      f[1] = p[1] + 0.55 * h + 0.07 * h * k;
      f[2] = p[2] + 0.75 * h + 0.05 * h * k;
      out.roll = -0.06;
    }
    return quadSolve(legs, out);
  }
  if (rest === 'bow') {
    // The play bow: the elbows down and the forearms flat ahead, the rump up on straight hind legs.
    const hipY = (hl.upper * Math.cos(hl.rest[0]) + hl.lower) * 0.99;
    const foreY = 0.2 * h;
    const pitch = Math.asin(Math.min(0.9, (hipY - foreY) / zSpan));
    placeBody(legs, out, pitch, 0, hipY);
    for (let i = 0; i < 2; i++) {
      const p = pivotAt(legs, out, i, out.feet[i]!);
      p[1] = 0;
      p[2] += foreLen * 0.93;
      out.planted[i] = true;
    }
    for (let i = 2; i < 4; i++) {
      const f = restFoot(legs[i]!);
      const o = out.feet[i]!;
      o[0] = f[0];
      o[1] = 0;
      o[2] = f[2];
      out.planted[i] = true;
    }
    return quadSolve(legs, out);
  }
  const c = quadCenter(legs);
  if (rest === 'down') {
    // A sphinx: the chest on the ground, the forelegs flat out in front, the hind legs folded beside.
    placeBody(legs, out, -0.06, 0.02, 0.26 * h + 0.004 * h * breath);
    for (let i = 0; i < 2; i++) {
      const p = pivotAt(legs, out, i, out.feet[i]!);
      p[1] = 0;
      p[2] += foreLen * 0.98;
      out.planted[i] = false;
    }
    for (let i = 2; i < 4; i++) {
      const p = pivotAt(legs, out, i, out.feet[i]!);
      p[0] *= 1.6;
      p[1] = 0.02 * h;
      p[2] += 0.75 * h;
      out.planted[i] = false;
    }
    quadSolve(legs, out);
    out.miss = 0;
    return out;
  }
  // On its side (+ roll: the left side up): flopped with the legs out, or curled with them tucked.
  const side = 1;
  const curl = rest === 'curl';
  out.roll = side * (curl ? 1.2 : 1.42);
  out.pitch = curl ? 0.04 : 0;
  out.sway = 0;
  for (let i = 0; i < 4; i++) out.shift[i] = 0;
  // The body's middle rests about its half width over the ground, the far side down.
  out.rise = -c[1] + Math.abs(fl.pivot[0]) * (curl ? 2.6 : 2.0) + 0.006 * h * breath;
  if (curl) {
    bend(legs, out, 0, 1.15, 1.9);
    bend(legs, out, 1, 1.0, 2.1);
    bend(legs, out, 2, 1.25, 0.7);
    bend(legs, out, 3, 1.1, 0.9);
  } else {
    bend(legs, out, 0, 0.45, 0.25);
    bend(legs, out, 1, 0.2, 0.4);
    bend(legs, out, 2, -0.35, 0.15);
    bend(legs, out, 3, -0.15, 0.35);
  }
  out.miss = 0;
  return out;
}

/** What rides on the body: the head, the ears, the tail and the hips. */
export interface DogLook {
  /** The head about its neck: pitch (+ down) and turn (+ to its left). */
  headPitch: number;
  headYaw: number;
  /** The ears about their roots: + forward and up (pricked, alert), - back (flat, content). */
  ears: number;
  /** The tail about its root: lift (+ up) and its turn this moment (+ to the left). */
  tailLift: number;
  tailYaw: number;
  /** The hips swung about the shoulders (+ rump to the left): a wag of the whole back end. */
  hips: number;
}

export function newDogLook(): DogLook {
  return { headPitch: 0, headYaw: 0, ears: 0, tailLift: 0, tailYaw: 0, hips: 0 };
}

/** The stand with a shake running through it (`t` 0 to 1 over the shake): the coat thrown side to side, head first. */
export function dogShake(legs: QuadLegs, t: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', 0, out);
  const env = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  out.roll = 0.28 * env * Math.sin(Math.PI * 2 * 4.5 * t);
  return out;
}

/** The gait at `phase`: a convenience over quadGait with the dog's own gait definitions. */
export function dogGait(
  legs: QuadLegs,
  gait: DogGait,
  phase: number,
  stride: number,
  out: QuadPose = newQuadPose(),
): QuadPose {
  return quadGait(legs, DOG_GAITS[gait], phase, stride, out);
}

const stretchStand = newQuadPose();
const stretchBow = newQuadPose();

/** The stretch on getting up (`t` 0 to 1): down into the play bow, held a moment, and up again. */
export function dogStretch(legs: QuadLegs, t: number, out: QuadPose = newQuadPose()): QuadPose {
  const k = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  quadRest(legs, 'stand', 0, stretchStand);
  dogRest(legs, 'bow', 0, stretchBow);
  return blendQuadPose(stretchStand, stretchBow, Math.min(1, k * 1.25), out);
}

/**
 * The look that goes with a motion or a pose (its name as `dogStride`, `dogRest` or the acts call
 * it), `t` 0 to 1 through it: the head, the ears, the tail's carriage and wag, the hips. The pets
 * layer starts from this and turns the head toward whoever the dog is watching.
 */
export function dogLookFor(motion: string, t: number, out: DogLook = newDogLook()): DogLook {
  const wave = (n: number, at = 0): number => Math.sin(Math.PI * 2 * (n * t + at));
  out.headPitch = 0.05;
  out.headYaw = 0;
  out.ears = 0.2;
  out.tailLift = 0;
  out.tailYaw = 0;
  out.hips = 0;
  switch (motion) {
    case 'walk':
      out.tailYaw = 0.35 * wave(1);
      out.hips = -0.04 * wave(1);
      out.tailLift = 0.1;
      break;
    case 'trot':
      out.headPitch = 0.02;
      out.ears = -0.1;
      out.tailYaw = 0.15 * wave(1);
      break;
    case 'gallop':
      out.headPitch = 0.12;
      out.ears = -0.7;
      out.tailLift = -0.15;
      break;
    case 'stand':
      out.ears = 0.35;
      out.tailYaw = 0.25 * wave(1);
      out.hips = -0.03 * wave(1);
      break;
    case 'sit':
      out.headPitch = 0.3;
      out.ears = 0.6;
      out.tailLift = -0.45;
      out.tailYaw = 0.5 * wave(1);
      break;
    case 'down':
      out.ears = 0.1;
      out.tailLift = -0.55;
      out.tailYaw = 0.3;
      break;
    case 'flop':
      out.headPitch = 0.25;
      out.ears = -0.4;
      out.tailLift = -0.65;
      break;
    case 'curl':
      // On its side, so the nose and the tail come round toward the belly by pitch and lift, not by yaw.
      out.headPitch = 0.95;
      out.headYaw = -0.35;
      out.ears = -0.6;
      out.tailLift = -0.9;
      out.tailYaw = -0.4;
      break;
    case 'bow':
    case 'stretch':
      out.headPitch = -0.2 * Math.sin(Math.PI * t);
      out.ears = 0.5;
      out.tailLift = 0.35;
      out.tailYaw = 0.45 * wave(3);
      break;
    case 'shake': {
      const env = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
      out.headYaw = 0.45 * env * wave(4.5, 0.08);
      out.ears = 0.9 * env * wave(9);
      out.tailYaw = 0.5 * env * wave(4.5, 0.5);
      break;
    }
    case 'scratch':
      out.headPitch = 0.45;
      out.headYaw = 0.45;
      out.ears = -0.2;
      out.tailLift = -0.4;
      break;
    case 'sniff':
      out.headPitch = 0.95;
      out.ears = 0;
      out.tailLift = 0.2;
      out.tailYaw = 0.2 * wave(1);
      break;
  }
  return out;
}
