// How the wild ones move, and the matrices that pose their parts (kits/wildlife.ts). Pure sums
// on a few scratch objects, shared by the client's wildlife layer and the gallery's beasts page.
//
// Each kind has a pose (a few numbers and the feet's targets) made by its clips, blended between
// clips, then turned into instance matrices by its `pose*` call, written into a `WildFrame`: a list of
// (geometry, matrix, tint) the caller draws, one instanced draw per geometry. The legs are solved to
// their feet (two bones each) so a planted foot stays where it landed.
//
// - rabbit: `rabbitRest` (sit, nibble, up, wash, freeze), `rabbitHop` (hop and bolt: push, stretch,
//   land on the forefeet, gather the hind feet outside and ahead), `blendRabbit`, `poseRabbit`.
// - deer: quadGait.ts's walk, trot and bound and its rests; `poseDeer` (ears, antlers, a fawn's spots).
// - fox: quadGait.ts's walk and trot, `foxPaw` (a forepaw raised to look), `foxPounce`; `poseFox`.
// - heron: `heronStand` (hunched, alert), `heronStalk` (a slow step at a time), `heronStrike`,
//   `heronFly`; `poseHeron`.
import { Color, Matrix4, Vector3 } from 'three';
import type { V3 } from '../geometry';
import {
  newQuadPose,
  quadPivot,
  quadRest,
  quadSolve,
  type QV,
  type QuadLegs,
  type QuadPose,
} from '../quadGait';
import { newQuadMatrices, poseQuad, poseTail } from './limbs';
import {
  bendLast,
  clamp,
  drift,
  emit,
  frac,
  hump as bump,
  lerp,
  smooth,
  stickM,
  twoBone,
  type WildFrame,
} from './wildFrame';
import { DEER, DEER_SPOTS, FOX, HERON, wildStick, type WildArt } from './wildlife';

export { newWildFrame, type WildFrame } from './wildFrame';
export {
  blendRabbit,
  newRabbitPose,
  poseRabbit,
  rabbitHop,
  rabbitMiss,
  rabbitRest,
  type RabbitDo,
  type RabbitPose,
} from './rabbit';

// Scratch vectors and matrices.
const vA = new Vector3();
const vB = new Vector3();
const vC = new Vector3();
const mBody = new Matrix4();
const mHead = new Matrix4();
const bodyW = new Matrix4();
const mT = new Matrix4();
const mR = new Matrix4();
const scratchM = new Matrix4();
const kneeV = new Vector3();
const elV = new Vector3();
const pawV = new Vector3();
const fwdV = new Vector3();
const sideV = new Vector3();
/** The fox's forearm: its coat darkening into the stocking. */
const foxMid = new Color(FOX.thigh).lerp(new Color(FOX.stocking), 0.45);
const TAU = Math.PI * 2;
/** A Hermite ease from 0 to 1 with no speed at either end. */
const ease = (u: number): number => u * u * (3 - 2 * u);

// ---------------------------------------------------------------- the deer

export interface DeerLook {
  /** The head's pitch (+ down: grazing near 0.9) and yaw, on top of the gait's nod. */
  headPitch: number;
  headYaw: number;
  /** Each ear's flick (0 at rest, 1 turned back sharp) and how far both are pricked (0 easy, 1 forward). */
  flick: [number, number];
  prick: number;
  /**
   * How far a buck's antlers are grown (0 none, 1 whole) and whether they are still in velvet
   * (`buckAntlers` says when); a fawn wears its spots (spring and summer).
   */
  antlers: number;
  velvet: boolean;
  spots: boolean;
  /** A tint over the coat (white: the coat of the season is in the art itself, `wildArt('deer', level, coat)`). */
  coat: Color;
}

export function newDeerLook(): DeerLook {
  return {
    headPitch: 0.1,
    headYaw: 0,
    flick: [0, 0],
    prick: 0.5,
    antlers: 0,
    velvet: false,
    spots: false,
    coat: new Color(1, 1, 1),
  };
}

/**
 * A roe buck's antlers by the season (0 spring to 3 winter) and the day of it (1 to 6): grown in velvet through
 * the winter, cleaned in spring, whole all summer, cast in late autumn.
 */
export function buckAntlers(season: number, day: number): { grown: number; velvet: boolean } {
  if (season === 0) return { grown: Math.min(1, 0.72 + day * 0.09), velvet: day < 3 };
  if (season === 1) return { grown: 1, velvet: false };
  if (season === 2) return { grown: day < 4 ? 1 : 0, velvet: false };
  return { grown: Math.min(0.75, day * 0.13), velvet: true };
}

/** The roe's coat: red from late spring, gray from the middle of autumn. */
export function deerCoat(season: number, day: number): 'summer' | 'winter' {
  return season === 1 || (season === 0 && day >= 4) || (season === 2 && day <= 3) ? 'summer' : 'winter';
}

const qm = newQuadMatrices();
const spotA = new Vector3();
const spotB = new Vector3();

/** Writes a deer's parts into `frame` from a quadGait.ts pose. */
export function poseDeer(art: WildArt, q: QuadPose, base: Matrix4, look: DeerLook, frame: WildFrame): void {
  const D = DEER;
  const parts = art.parts;
  poseQuad(art.legs!, art.limbs!, q, base, qm, D.neck, look.headPitch, look.headYaw);
  emit(frame, parts.body, look.coat).copy(qm.body);
  bendLast(frame, qm.bend.body);
  emit(frame, parts.head, look.coat).copy(qm.head);
  bendLast(frame, qm.bend.head);
  for (let i = 0; i < 4; i++) {
    emit(frame, i < 2 ? parts.upper : parts.upperHind, look.coat).copy(qm.upper[i]!);
    emit(frame, parts.lower, look.coat).copy(qm.lower[i]!);
    bendLast(frame, qm.bend.lower[i]!);
  }
  for (const s of parts.ear ? [0, 1] : []) {
    const sx = s === 0 ? 1 : -1;
    const f = look.flick[s]!;
    // A roe's big ears out to the side and a little back; pricked forward when it listens.
    emit(frame, parts.ear, look.coat)
      .copy(qm.head)
      .multiply(mT.makeTranslation(sx * D.ear[0], D.ear[1], D.ear[2]))
      .multiply(mR.makeRotationY(sx * (0.55 - 0.35 * look.prick + 1.1 * f)))
      .multiply(mR.makeRotationZ(-sx * (0.95 - 0.2 * look.prick + 0.25 * f)))
      .multiply(mR.makeRotationX(-(0.15 + 0.3 * f)))
      .multiply(mT.makeScale(2.6, 1.5, 1.8));
  }
  if (look.antlers > 0) {
    // A roe's: a rough burr, a beam with a kick back in it, a tine forward and one behind near the top. In velvet they
    // are short, thick and brown; cleaned, slim and dark with pale points. Sticks (the far make's, they are
    // small) on the head; far away the beam alone.
    const stick = wildStick('far');
    const g = look.antlers;
    const thick = look.velvet ? 1.75 : 1;
    const color = look.velvet ? 0x8d7862 : D.antlerColor;
    const [ax, ay, az] = D.antler;
    sideV.set(1, 0, 0).transformDirection(qm.head);
    for (const s of [0, 1]) {
      const sx = s === 0 ? 1 : -1;
      const at = (v: Vector3, x: number, y: number, z: number): Vector3 =>
        v.set(sx * (ax + x * g), ay + y * g, az + z * g).applyMatrix4(qm.head);
      at(vA, 0, 0, 0);
      at(vB, 0.008, 0.041, -0.001);
      at(vC, 0.013, 0.078, -0.013);
      emit(frame, stick, color).copy(stickM(scratchM, vA, art.near ? vB : vC, 0.0044 * thick, sideV));
      if (!art.near) continue;
      emit(frame, stick, color).copy(stickM(scratchM, vB, vC, 0.0032 * thick, sideV));
      if (g < 0.6) continue;
      const point = look.velvet ? color : 0xc9b591;
      emit(frame, stick, point).copy(
        stickM(scratchM, vB, at(vA, 0.009, 0.062, 0.021), 0.0026 * thick, sideV),
      );
      at(vB, 0.0115, 0.062, -0.0075);
      emit(frame, stick, point).copy(
        stickM(scratchM, vB, at(vA, 0.011, 0.076, -0.031), 0.0024 * thick, sideV),
      );
    }
  }
  if (look.spots && art.near) {
    // A fawn's white spots in rows along its back: flat stubs of the far stick on the coat.
    const far = wildStick('far');
    sideV.set(1, 0, 0).transformDirection(qm.body);
    for (const [pt, n] of DEER_SPOTS) {
      spotA.set(pt[0] + n[0] * 0.0012, pt[1] + n[1] * 0.0012, pt[2] + n[2] * 0.0012).applyMatrix4(qm.body);
      spotB.set(pt[0] - n[0] * 0.002, pt[1] - n[1] * 0.002, pt[2] - n[2] * 0.002).applyMatrix4(qm.body);
      emit(frame, far, 0xf4efe4).copy(stickM(scratchM, spotA, spotB, 0.0062, sideV, 0.0048));
    }
  }
}

/** Writes a beast built as the farm's are (the badger, `art.stock`) into `frame` from a pose, its head and tail turned. */
export function poseStock(
  art: WildArt,
  q: QuadPose,
  base: Matrix4,
  headPitch: number,
  headYaw: number,
  tailSwing: number,
  frame: WildFrame,
): void {
  const a = art.stock!;
  const limbs = a.quad!.limbs;
  poseQuad(a.quad!.legs, limbs, q, base, qm, a.neck, headPitch, headYaw);
  emit(frame, a.body).copy(qm.body);
  bendLast(frame, qm.bend.body);
  emit(frame, a.head).copy(qm.head);
  bendLast(frame, qm.bend.head);
  if (a.tail) poseTail(qm.body, a.tailRoot!, tailSwing, 0, emit(frame, a.tail), q.flex);
  for (let i = 0; i < 4; i++) {
    emit(frame, i < 2 ? limbs.upperFore : limbs.upperHind).copy(qm.upper[i]!);
    emit(frame, limbs.lower).copy(qm.lower[i]!);
    bendLast(frame, qm.bend.lower[i]!);
  }
}

/** One drawn whole (a hedgehog, a squirrel, an otter), doing the one thing or the `other`. */
export function poseWhole(art: WildArt, other: boolean, base: Matrix4, frame: WildFrame): void {
  emit(frame, other ? art.parts.other : art.parts.body).copy(base);
}

/**
 * The deer grazing (`down` 0 to 1 how far): its stand with the forehand lowered and the body tipped
 * nose-down a little, so the muzzle reaches the grass (add `DEER_GRAZE` times `down` to the head's pitch).
 */
export function deerGraze(legs: QuadLegs, down: number, t: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', t, out);
  out.pitch = 0.17 * down;
  out.rise -= 0.012 * down;
  return quadSolve(legs, out);
}

/** The head's pitch (+ down) that brings a grazing deer's muzzle to the grass. */
export const DEER_GRAZE = 1.38;

// ---------------------------------------------------------------- the fox

export interface FoxLook {
  headPitch: number;
  headYaw: number;
  /** The brush raised (rad, + up) and swung (rad, + to its left). */
  brushLift: number;
  brushSway: number;
}

export function newFoxLook(): FoxLook {
  return { headPitch: 0.05, headYaw: 0, brushLift: 0, brushSway: 0 };
}

const foxPiv: QV = [0, 0, 0];
const legW = new Matrix4();

/** Writes a fox's parts into `frame` from a quadGait.ts pose on `art.legs`. */
export function poseFox(art: WildArt, q: QuadPose, base: Matrix4, look: FoxLook, frame: WildFrame): void {
  const F = FOX;
  const parts = art.parts;
  const legs = art.legs!;
  quadBody(legs, q, base, bodyW);
  emit(frame, parts.body).copy(bodyW);
  bendLast(frame, q.flex);
  const [nx, ny, nz] = F.neck;
  mHead
    .copy(bodyW)
    .multiply(mT.makeTranslation(nx, ny, nz))
    .multiply(mR.makeRotationY(look.headYaw))
    .multiply(mR.makeRotationX(q.nod * 0.6 + look.headPitch))
    .multiply(mT.makeTranslation(-nx, -ny, -nz));
  emit(frame, parts.head).copy(mHead);
  const [tx, ty, tz] = F.tail;
  emit(frame, parts.brush)
    .copy(bodyW)
    .multiply(mT.makeTranslation(tx, ty, tz))
    .multiply(mR.makeRotationY(look.brushSway))
    .multiply(mR.makeRotationX(look.brushLift));
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    quadPivot(leg, q, i, foxPiv);
    legW
      .copy(bodyW)
      .multiply(mT.makeTranslation(foxPiv[0], foxPiv[1], foxPiv[2]))
      .multiply(mR.makeRotationZ(q.splay[i]!));
    const a = q.upper[i]!;
    const b = q.lower[i]!;
    vA.set(0, 0, 0).applyMatrix4(legW);
    elV.set(0, -leg.upper * Math.cos(a), leg.upper * Math.sin(a));
    pawV.set(0, elV.y - leg.lower * Math.cos(b), elV.z + leg.lower * Math.sin(b)).applyMatrix4(legW);
    elV.applyMatrix4(legW);
    sideV.set(1, 0, 0).transformDirection(legW);
    const hind = i >= 2;
    // Limbs with mass. The upper: the shoulder and arm, or the thigh, in the coat.
    stickM(scratchM, vA, elV, hind ? 0.0165 : 0.013, sideV, hind ? 0.024 : 0.017);
    emit(frame, parts.stick, hind ? F.thigh : F.fur).copy(scratchM);
    if (!art.near) {
      // Far away the lower leg is one bone, its color between the coat and the stocking.
      stickM(scratchM, elV, pawV, 0.0078, sideV, 0.0085);
      emit(frame, parts.stick, hind ? F.stocking : foxMid).copy(scratchM);
      continue;
    }
    if (hind) {
      // The hock down in the stocking.
      stickM(scratchM, elV, pawV, 0.0085, sideV, 0.0095);
      emit(frame, parts.stick, F.stocking).copy(scratchM);
    } else {
      // The elbow in the coat, and the stocking from just under it.
      vB.lerpVectors(elV, pawV, 0.3);
      stickM(scratchM, elV, vB, 0.0095, sideV, 0.0105);
      emit(frame, parts.stick, foxMid).copy(scratchM);
      stickM(scratchM, vB, pawV, 0.0068, sideV, 0.0074);
      emit(frame, parts.stick, F.stocking).copy(scratchM);
    }
    // A neat paw, forward from the foot.
    fwdV.set(0, 0, 1).transformDirection(bodyW).setY(0).normalize();
    vB.copy(pawV).addScaledVector(fwdV, 0.012);
    vB.y = pawV.y;
    stickM(scratchM, vB, pawV, 0.0062, sideV, 0.0046);
    emit(frame, parts.stick, F.stocking).copy(scratchM);
  }
}

/** The body's matrix as poseQuad's: T(sway, rise) T(c) Rx(pitch) Rz(roll) T(-c), on `base`. */
function quadBody(legs: QuadLegs, q: QuadPose, base: Matrix4, out: Matrix4): Matrix4 {
  let cy = 0;
  let cz = 0;
  for (const l of legs) {
    cy += l.pivot[1] / 4;
    cz += l.pivot[2] / 4;
  }
  return out
    .copy(base)
    .multiply(mT.makeTranslation(q.sway, q.rise + cy, cz))
    .multiply(mR.makeRotationX(q.pitch))
    .multiply(mR.makeRotationZ(q.roll))
    .multiply(mT.makeTranslation(0, -cy, -cz));
}

/**
 * The fox stopped to look, a forepaw raised (`t` 0 to 1 how far up): its stand with the front left
 * leg folded at the wrist and lifted, the weight on the other three.
 */
export function foxPaw(legs: QuadLegs, t: number, breath: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', breath, out);
  const leg = legs[0];
  const a = leg.rest[0] + 0.95 * t;
  out.upper[0] = a;
  out.lower[0] = a - leg.bend * (2.0 * t + (leg.rest[0] - leg.rest[1]) * (1 - t));
  out.planted[0] = t < 0.05;
  out.sway = -0.004 * t;
  out.roll = -0.03 * t;
  return out;
}

/**
 * The mouse-pounce, `u` 0 to 1: a crouch, a high arcing leap with the forelegs together and reaching
 * down, the landing on the forefeet with the nose in the grass.
 */
export function foxPounce(legs: QuadLegs, u: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', 0, out);
  const h = (legs[0].pivot[1] + legs[2].pivot[1]) / 2;
  const crouch = bump(u, 0, 0.4) * (1 - smooth(0.3, 0.4, u));
  const air = bump(u, 0.32, 0.82);
  const fly = u > 0.34 && u < 0.8;
  out.rise = -0.28 * h * crouch + 1.1 * h * air;
  // Nose up as it springs, nose down to come down on it.
  out.pitch =
    -0.25 * crouch - 0.55 * bump(u, 0.3, 0.5) + 0.7 * smooth(0.45, 0.72, u) * (1 - smooth(0.85, 1, u));
  out.nod = 0.35 * smooth(0.5, 0.75, u) * (1 - smooth(0.9, 1, u));
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    const fore = i < 2;
    if (fly) {
      // Forelegs stretched down and forward together, hind legs trailing.
      const a = fore ? 0.9 + 0.3 * smooth(0.5, 0.75, u) : -1.1;
      out.upper[i] = a;
      out.lower[i] = a - leg.bend * (fore ? 0.15 : 0.35);
      out.splay[i] = 0;
      out.planted[i] = false;
    } else if (crouch > 0) {
      const fold = 0.9 * crouch;
      out.upper[i] = leg.rest[0] + leg.bend * fold;
      out.lower[i] = leg.rest[1] - leg.bend * fold * 0.9;
    }
  }
  if (u >= 0.8) {
    // Down on the forefeet, the hind ones coming down after.
    const k = smooth(0.8, 1, u);
    for (let i = 0; i < 4; i++) {
      const leg = legs[i]!;
      const fore = i < 2;
      out.upper[i] = lerp(fore ? 0.6 : -1.0, leg.rest[0], k);
      out.lower[i] = lerp(fore ? 0.2 : -0.5, leg.rest[1], k);
      out.planted[i] = fore || k > 0.6;
    }
    out.rise = -0.12 * h * (1 - k);
  }
  return out;
}

// ---------------------------------------------------------------- the heron

/** A heron's pose (body frame, the bird facing +z). */
export interface HeronPose {
  /** The body's lift, its shift forward (tiles), its pitch (+ nose down) about the hips. */
  rise: number;
  ahead: number;
  pitch: number;
  /** The neck's three bones, each its angle from straight up (+ forward), and the head's pitch (+ down). */
  neck: [number, number, number];
  head: number;
  /** Each foot's target (travel frame), and its toes' curl (0 spread on the ground, 1 closed). */
  feet: [QV, QV];
  curl: [number, number];
  /** The wings: open (0 folded away, 1 out), the arm's beat (rad, + up) and the hand's (relative). */
  open: number;
  beat: number;
  hand: number;
}

export function newHeronPose(): HeronPose {
  const H = HERON;
  return {
    rise: 0,
    ahead: 0,
    pitch: 0,
    neck: [0.35, -0.25, 0.25],
    head: 0.1,
    feet: [
      [H.knee[0], 0, H.knee[2] + 0.01],
      [-H.knee[0], 0, H.knee[2] + 0.01],
    ],
    curl: [0, 0],
    open: 0,
    beat: 0,
    hand: 0,
  };
}

/** The neck's postures (bones from upright, + forward). */
const NECK = {
  hunched: [0.95, -1.95, 1.2] as const,
  alert: [0.3, -0.2, 0.2] as const,
  stalk: [0.95, -0.55, 1.35] as const,
  coil: [0.85, -1.45, 1.6] as const,
  strike: [1.25, 1.35, 1.55] as const,
  fly: [1.35, -2.55, 1.45] as const,
};

function setNeck(p: HeronPose, n: readonly number[], w = 1): void {
  for (let i = 0; i < 3; i++) p.neck[i] = lerp(p.neck[i]!, n[i]!, w);
}

function heronFeetRest(p: HeronPose): void {
  const H = HERON;
  for (const s of [0, 1]) {
    const f = p.feet[s]!;
    f[0] = (s === 0 ? 1 : -1) * H.knee[0];
    f[1] = 0;
    f[2] = H.knee[2] + 0.012;
    p.curl[s] = 0;
  }
}

/** Standing: `alert` 0 hunched (the head sunk on the shoulders) to 1 tall; breathing on `t` (seconds). */
export function heronStand(
  alert: number,
  t: number,
  seed: number,
  out: HeronPose = newHeronPose(),
): HeronPose {
  out.rise = Math.sin(t * 1.3 + seed) * 0.0008;
  out.ahead = 0;
  out.pitch = lerp(0.12, -0.05, alert);
  out.open = 0;
  out.beat = 0;
  out.hand = 0;
  for (let i = 0; i < 3; i++) out.neck[i] = lerp(NECK.hunched[i]!, NECK.alert[i]!, alert);
  out.neck[2] += 0.05 * drift(t, seed, 0.3);
  out.head = lerp(0.15, 0.05, alert) + 0.06 * drift(t, seed + 2, 0.4);
  heronFeetRest(out);
  return out;
}

/**
 * Stalking: two slow steps a cycle (`ph` 0 to 1, covering `len` tiles), each a lift of the foot with
 * the heel folding back, a reach and a careful plant, then a stillness; the neck in its hunting S.
 */
export function heronStalk(ph: number, len: number, out: HeronPose = newHeronPose()): HeronPose {
  const H = HERON;
  const p = frac(ph);
  const step = (x: number, a: number, b: number): number => ease(clamp((x - a) / (b - a), 0, 1));
  const travel = 0.5 * step(p, 0.02, 0.4) + 0.5 * step(p, 0.52, 0.9);
  out.ahead = len * (travel - p);
  out.rise = -0.004 + 0.003 * (bump(p, 0.05, 0.4) + bump(p, 0.55, 0.9));
  out.pitch = 0.18;
  out.open = 0;
  out.beat = 0;
  out.hand = 0;
  setNeck(out, NECK.stalk);
  out.neck[0] += 0.04 * Math.sin(TAU * p * 2);
  out.head = 0.32;
  const body = len * travel;
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    // Left: swings 0 to 0.4 to its spot half a stride ahead; right: 0.5 to 0.9 to a full stride ahead.
    const a = s === 0 ? 0 : 0.5;
    const b = s === 0 ? 0.42 : 0.92;
    const spot = H.knee[2] + 0.012 + (s === 0 ? 0.5 * len : len) - len * 0.25;
    const f = out.feet[s]!;
    let world: number;
    let y = 0;
    if (p < a) world = spot - len;
    else if (p >= b) world = spot;
    else {
      const w = (p - a) / (b - a);
      world = spot - len + len * ease(w);
      y = 0.07 * Math.sin(Math.PI * Math.pow(w, 0.8));
      out.curl[s] = Math.sin(Math.PI * w);
    }
    if (p < a || p >= b) out.curl[s] = 0;
    f[0] = sx * H.knee[0];
    f[1] = y;
    f[2] = world - body;
  }
  return out;
}

/** The strike, `u` 0 to 1: draw back, the neck shooting out and down, the bill in, and the slow recovery. */
export function heronStrike(u: number, out: HeronPose = newHeronPose()): HeronPose {
  out.rise = 0;
  out.ahead = 0;
  out.open = 0;
  out.beat = 0;
  out.hand = 0;
  heronFeetRest(out);
  const coil = smooth(0, 0.3, u);
  const shot = smooth(0.32, 0.42, u);
  const back = smooth(0.72, 1, u);
  for (let i = 0; i < 3; i++)
    out.neck[i] = lerp(
      lerp(lerp(NECK.stalk[i]!, NECK.coil[i]!, coil), NECK.strike[i]!, shot),
      NECK.stalk[i]!,
      back,
    );
  out.pitch = lerp(lerp(0.18, 0.12, coil), 0.5, shot * (1 - back)) + 0.18 * back * 0;
  out.head = lerp(lerp(0.32, 0.25, coil), 1.15, shot * (1 - back)) + 0.32 * back * 0;
  if (back > 0) out.head = lerp(out.head, 0.32, back);
  return out;
}

/**
 * Flying, `t` seconds after it lifted: the slow deep beats (`beats` a second), the neck drawn into
 * its pouch, the legs trailing; for the first `rise` seconds it springs and the wings open.
 */
export function heronFly(t: number, out: HeronPose = newHeronPose(), beats = 1.7): HeronPose {
  const H = HERON;
  const open = smooth(0, 0.45, t);
  const ph = t * beats;
  out.open = open;
  // The beat comes in as the wings open (a half-open wing raised, not swung).
  const beating = smooth(0.25, 0.7, t);
  out.beat = (0.55 * Math.sin(TAU * ph) + 0.05) * beating + 0.35 * (open - beating);
  out.hand = -0.4 * Math.sin(TAU * ph - 0.9) * beating;
  out.rise = 0.02 * Math.sin(TAU * ph + 1.2) * open;
  out.ahead = 0;
  out.pitch = lerp(0.1, -0.08, open);
  for (let i = 0; i < 3; i++) out.neck[i] = lerp(NECK.alert[i]!, NECK.fly[i]!, open);
  out.head = lerp(0.1, -0.05, open);
  const trail = smooth(0.15, 0.6, t);
  for (const s of [0, 1]) {
    const f = out.feet[s]!;
    f[0] = (s === 0 ? 1 : -1) * H.knee[0] * 0.8;
    f[1] = lerp(0, H.knee[1] - 0.02, trail);
    f[2] = lerp(H.knee[2] + 0.012, H.knee[2] - H.tibia - H.tarsus + 0.01, trail);
    out.curl[s] = trail;
  }
  return out;
}

const headJ = new Vector3();
const heelV = new Vector3();
const footV = new Vector3();
const neckP: Vector3[] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** The heron's body matrix in the travel frame: it pitches about its hips. */
function heronBody(p: HeronPose, out: Matrix4): Matrix4 {
  const H = HERON;
  out.makeTranslation(0, p.rise + H.knee[1], p.ahead + H.knee[2]);
  out.multiply(mR.makeRotationX(p.pitch));
  return out.multiply(mT.makeTranslation(0, -H.knee[1], -H.knee[2]));
}

/** Writes a heron's parts into `frame`. In flight `p.feet` are on the body (they trail), not the ground. */
export function poseHeron(art: WildArt, p: HeronPose, base: Matrix4, frame: WildFrame, flying = false): void {
  const H = HERON;
  const parts = art.parts;
  heronBody(p, mBody);
  bodyW.multiplyMatrices(base, mBody);
  emit(frame, parts.body).copy(bodyW);
  sideV.set(1, 0, 0).transformDirection(mBody);
  fwdV.set(0, 0, 1).transformDirection(mBody);
  // The neck: three sticks up from the breast in the body's plane, then the head on its end.
  neckP[0]!.set(H.neckBase[0], H.neckBase[1], H.neckBase[2]);
  for (let i = 0; i < 3; i++) {
    const a = p.neck[i]!;
    const l = H.neckBones[i]!;
    neckP[i + 1]!.set(0, neckP[i]!.y + l * Math.cos(a), neckP[i]!.z + l * Math.sin(a));
  }
  const radii = [0.0165, 0.0125, 0.0105];
  for (let i = 0; i < 3; i++) {
    vA.copy(neckP[i]!).applyMatrix4(mBody);
    vB.copy(neckP[i + 1]!).applyMatrix4(mBody);
    emit(frame, parts.stick, i === 0 ? H.light : H.neckColor).multiplyMatrices(
      base,
      stickM(scratchM, vA, vB, radii[i]!, sideV, radii[i]! * 1.12),
    );
  }
  headJ.copy(neckP[3]!);
  // The head level in the world but for its own pitch.
  emit(frame, parts.head)
    .copy(bodyW)
    .multiply(mT.makeTranslation(headJ.x, headJ.y, headJ.z))
    .multiply(mR.makeRotationX(p.head - p.pitch));
  // The legs: knee (under the belly), the heel bending back, the foot; the toes on the ground.
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    kneeV.set(sx * H.knee[0], H.knee[1], H.knee[2]).applyMatrix4(mBody);
    const f = p.feet[s]!;
    footV.set(f[0], f[1], f[2]);
    if (flying) footV.applyMatrix4(mBody);
    const short = twoBone(kneeV, footV, H.tibia, H.tarsus, fwdV, true, heelV);
    if (short > 0) {
      vA.subVectors(footV, heelV).setLength(H.tarsus);
      footV.copy(heelV).add(vA);
    }
    emit(frame, parts.stick, H.gray).multiplyMatrices(
      base,
      stickM(scratchM, kneeV, vA.lerpVectors(kneeV, heelV, 0.45), 0.0105, sideV),
    );
    emit(frame, parts.stick, H.leg).multiplyMatrices(base, stickM(scratchM, kneeV, heelV, 0.0062, sideV));
    emit(frame, parts.stick, H.leg).multiplyMatrices(base, stickM(scratchM, heelV, footV, 0.0052, sideV));
    // Three toes forward and splayed, one back; curled shut as the foot lifts. Up close only.
    if (!art.near) continue;
    const curl = p.curl[s]!;
    for (const [yaw, len] of [
      [0.5, 1],
      [0, 1.1],
      [-0.5, 1],
      [Math.PI, 0.6],
    ] as const) {
      const l = H.toe * len;
      const dz = Math.cos(yaw) * l * (1 - 0.55 * curl);
      const dx = Math.sin(yaw) * l * (1 - 0.7 * curl) * sx;
      const dy = -l * 0.6 * curl;
      if (flying) {
        // Trailing: the toes point back past the feet.
        vB.copy(footV).addScaledVector(vC.subVectors(footV, heelV).normalize(), l * 0.8);
        vB.x += dx * 0.3;
      } else vB.set(footV.x + dx, footV.y + dy + 0.002, footV.z + dz);
      emit(frame, parts.stick, H.leg).multiplyMatrices(base, stickM(scratchM, footV, vB, 0.0032, sideV));
    }
  }
  // The wings, in flight: the arm out from the shoulder, the hand from the wrist; folded back along
  // the body as they open and close.
  if (p.open > 0.04 && parts.wing) {
    for (const s of [0, 1]) {
      const sx = s === 0 ? 1 : -1;
      const sweep = (1 - p.open) * 1.35;
      const chord = 0.145 * (0.55 + 0.45 * p.open);
      mHead
        .copy(bodyW)
        .multiply(mT.makeTranslation(sx * H.shoulder[0], H.shoulder[1], H.shoulder[2] + 0.03))
        .multiply(mR.makeRotationY(sx * sweep))
        .multiply(mR.makeRotationZ(sx * p.beat));
      const arm = H.arm * (0.6 + 0.4 * p.open);
      emit(frame, parts.wing, H.gray)
        .copy(mHead)
        .multiply(mT.makeTranslation(sx * arm, 0, 0))
        .multiply(mT.makeScale(-sx * arm * 1.04, 1, chord));
      emit(frame, parts.wing, 0x4a4d57)
        .copy(mHead)
        .multiply(mT.makeTranslation(sx * H.arm * (0.6 + 0.4 * p.open) * 0.94, 0, 0))
        .multiply(mR.makeRotationY(sx * (0.12 + sweep * 0.8)))
        .multiply(mR.makeRotationZ(sx * p.hand))
        .multiply(mT.makeScale(sx * H.hand * (0.4 + 0.6 * p.open), 1, chord * 0.9));
    }
  }
}

/** For tests: the head joint in the body frame of a heron pose (after `poseHeron`). */
export function heronHeadJoint(): V3 {
  return [headJ.x, headJ.y, headJ.z];
}
