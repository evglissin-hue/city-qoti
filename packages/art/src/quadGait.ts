// How every four-legged animal moves, said once (sheep, cows, ponies, dogs, the wolf, deer, the
// fox, the rabbit). Pure sums with no Three in them, shared by the client and the gallery as walk.ts is.
//
// An animal is four legs (`QuadLegs`: front left, front right, hind left, hind right; left is +x, the
// animal faces +z, tile units, feet on y 0), each two bones from a pivot (shoulder or hip) with a
// joint between (a foreleg's knee, bending forward; a hind leg's hock, bending back). `quadLeg` makes
// one from its bones and standing angles and puts the pivot at the height that stands it on y 0.
//
// The one call: `quadGait(legs, 'walk', phase, stride)`, phase 0 to 1 through a cycle (advance it by
// `dt * speed / stride`, the stride from `quadStride(legs, gait, speed)`), gives a `QuadPose`: the
// body's rise, sway, pitch and roll, the head's nod, and each leg's bone angles, solved so that a foot
// in stance stays where it landed while the body moves over it. `quadRest` gives the still poses
// (stand, a hind leg cocked, lying). `poseQuad` in kits/limbs.ts turns a pose into Matrix4s.
//
// The back is not a plank: a pose has a bend of its own (`flex`, flex.ts): it arches and hollows, sways to the side of
// the hind leg it stands on, and twists, the shoulders one way and the hips the other. The legs hang from the bent
// back (`quadPivot`), so a planted foot stays put whatever the back does over it. The head turns on the poll as well as
// at the neck's root (`poll`), and each foot at its fetlock (`hoof`), flat on the ground and folded back in the air.
import { clearFlex, flexPoint, mixFlex, newFlex, setBack, type Flex } from './flex';

export type QV = [number, number, number];

/** One leg: its pivot in the body (tiles), two bones, which way the joint bends, its standing angles and ranges. */
export interface QuadLeg {
  pivot: QV;
  upper: number;
  lower: number;
  /** 1: the joint comes forward as the leg folds (a foreleg's knee); -1: it goes back (a hind leg's hock). */
  bend: 1 | -1;
  /** The standing angles of the upper and lower bones from straight down, radians, + with the tip forward. */
  rest: [number, number];
  /** The upper bone's range (as `rest`). */
  swing: [number, number];
  /** The joint's range: 0 straight, + folded the way `bend` says. */
  fold: [number, number];
  /**
   * The share of its foot's travel the pivot follows along the body (a shoulder blade rides forward and
   * back over the ribs, so a straight foreleg still sweeps a long step); hidden in the body.
   */
  slide: number;
}

export type QuadLegs = readonly [QuadLeg, QuadLeg, QuadLeg, QuadLeg];

export interface QuadLegInit {
  /** The pivot's side (+x left) and place along the body. */
  x: number;
  z: number;
  upper: number;
  lower: number;
  bend: 1 | -1;
  rest: [number, number];
  swing?: [number, number];
  fold?: [number, number];
  /** Default 0.3 for a foreleg (bend 1), 0 for a hind leg. */
  slide?: number;
}

/** A leg from its bones and standing angles, its pivot at the height that stands the foot on y 0. */
export function quadLeg(o: QuadLegInit): QuadLeg {
  const [a, b] = o.rest;
  const y = o.upper * Math.cos(a) + o.lower * Math.cos(b);
  return {
    pivot: [o.x, y, o.z],
    upper: o.upper,
    lower: o.lower,
    bend: o.bend,
    rest: [a, b],
    swing: o.swing ?? (o.bend > 0 ? [-0.9, 1.45] : [-1.35, 0.9]),
    fold: o.fold ?? [-0.04, 2.75],
    slide: o.slide ?? (o.bend > 0 ? 0.3 : 0),
  };
}

export type QuadGaitName = 'walk' | 'trot' | 'canter' | 'bound' | 'hop';
/**
 * `kneel`: down on the forelegs' knees, the hind legs standing (halfway to lying, a cow's way down and up).
 * `rear`: up on the hind legs with the forefeet on something (a goat at a hedge).
 */
export type QuadRestName = 'stand' | 'cock' | 'lie' | 'kneel' | 'rear';

/** A body motion through a cycle: amplitude, the phase of its peak, and how many times a cycle. */
export type Wave = readonly [amp: number, at: number, times: number];

export interface QuadGaitDef {
  /** Where in the cycle each foot lands (front left, front right, hind left, hind right). */
  strike: readonly [number, number, number, number];
  /** The share of a cycle a fore and a hind foot is on the ground. */
  duty: readonly [fore: number, hind: number];
  /** A swinging foot's lift, as a share of its pivot's height. */
  lift: readonly [fore: number, hind: number];
  /** Cycles a second at a natural pace for a pivot 0.1 tiles high (a taller animal steps slower). */
  freq: number;
  /** The body's rise (share of pivot height; trimmed so planted feet stay in reach), pitch (rad, + nose down). */
  rise: Wave;
  pitch: Wave;
  /** Roll (rad, + left side up) and sway (share of the hips' half width, + to the left). */
  roll: Wave;
  sway: Wave;
  /** The head's nod about the neck (rad, + down). */
  nod: Wave;
  /** The hind feet's stance moved forward by this share of a stride, and out by this share of the hips' half width. */
  hindAhead: number;
  hindOut: number;
  /** Natural speed in pivot heights a second (the gallery's and a caller's default). */
  pace: number;
  /** The back's arch (rad at the shoulders and the hips, + up in the middle), its bend to the side, its twist, and its stretch (a share of its length). */
  arch?: Wave;
  side?: Wave;
  twist?: Wave;
  stretch?: Wave;
  /** The head's turn on the poll (rad, + down), over the nod at the neck's root. */
  poll?: Wave;
  /** How far a fore and a hind foot folds back at the fetlock in the air (rad). */
  fold?: readonly [fore: number, hind: number];
}

/**
 * The gaits. Walk: four beats in lateral sequence (hind left, fore left, hind right, fore right), each
 * foot down 65% of the cycle. Trot: diagonal pairs with a short flight. Canter: three beats on the
 * left lead (hind right; hind left with fore right; fore left) and a flight. Bound: the hind pair, then
 * the fore pair, a flight between. Hop: the forefeet land, the hind feet land together outside and
 * ahead of them and push off into a long flight.
 */
export const QUAD_GAITS: Record<QuadGaitName, QuadGaitDef> = {
  walk: {
    strike: [0.25, 0.75, 0, 0.5],
    duty: [0.65, 0.65],
    lift: [0.2, 0.16],
    freq: 1.5,
    rise: [0.012, 0.12, 2],
    pitch: [0.012, 0.0, 2],
    roll: [-0.03, 0.45, 1],
    sway: [0.04, 0.45, 1],
    nod: [0.06, 0.25, 2],
    hindAhead: 0,
    hindOut: 0,
    pace: 1.8,
    // The hips sway over the hind foot they stand on and drop on the other side, the shoulders answer half a
    // step behind; the back gives a little under each pair, and the head goes down on the poll as a forefoot lands.
    arch: [0.025, 0.1, 2],
    side: [0.075, 0.2, 1],
    twist: [0.07, 0.32, 1],
    poll: [0.05, 0.42, 2],
  },
  trot: {
    strike: [0.5, 0, 0, 0.5],
    duty: [0.42, 0.42],
    lift: [0.3, 0.24],
    freq: 2.2,
    rise: [0.035, 0.46, 2],
    pitch: [0.01, 0.2, 2],
    roll: [0.02, 0.0, 1],
    sway: [0.02, 0.0, 1],
    nod: [0.025, 0.2, 2],
    hindAhead: 0,
    hindOut: 0,
    pace: 4,
  },
  canter: {
    strike: [0.38, 0.2, 0.18, 0],
    duty: [0.34, 0.34],
    lift: [0.34, 0.26],
    freq: 1.9,
    rise: [0.06, 0.86, 1],
    pitch: [-0.07, 0.12, 1],
    roll: [0.015, 0.3, 1],
    sway: [0.02, 0.3, 1],
    nod: [-0.12, 0.15, 1],
    hindAhead: 0,
    hindOut: 0,
    pace: 7,
  },
  bound: {
    strike: [0.4, 0.45, 0, 0.05],
    duty: [0.3, 0.3],
    lift: [0.36, 0.3],
    freq: 2.3,
    rise: [0.07, 0.88, 1],
    pitch: [-0.12, 0.15, 1],
    roll: [0, 0, 1],
    sway: [0, 0, 1],
    nod: [-0.1, 0.15, 1],
    hindAhead: 0,
    hindOut: 0,
    pace: 8,
  },
  hop: {
    strike: [0, 0.06, 0.3, 0.3],
    duty: [0.32, 0.32],
    lift: [0.3, 0.3],
    freq: 2.2,
    rise: [0.1, 0.82, 1],
    pitch: [0.14, 0.05, 1],
    roll: [0, 0, 1],
    sway: [0, 0, 1],
    nod: [-0.12, 0.05, 1],
    hindAhead: 0.2,
    hindOut: 0.5,
    pace: 5,
  },
};

/** A pose of the whole animal: the body's offsets, the head's nod and each leg's bones (in the body's frame). */
export interface QuadPose {
  /** The body's lift (tiles), sideways shift (tiles, + left) and pitch (rad, + nose down) and roll (rad, + left up). */
  rise: number;
  sway: number;
  pitch: number;
  roll: number;
  /** The head's nod about its neck (rad, + down). */
  nod: number;
  /** Each leg's upper and lower bone from straight down (rad, + tip forward) and its splay (rad, + foot to +x). */
  upper: [number, number, number, number];
  lower: [number, number, number, number];
  splay: [number, number, number, number];
  /** Each pivot's shift along the body (tiles, + forward; see `QuadLeg.slide`). */
  shift: [number, number, number, number];
  /** Each foot bearing weight this frame. */
  planted: [boolean, boolean, boolean, boolean];
  /** Each foot's target in the travel frame (the body's standing frame, moving with it). */
  feet: [QV, QV, QV, QV];
  /** The largest gap (tiles) between a foot's target and where its bones put it: 0 when every leg reaches. */
  miss: number;
  /** The back's bend (flex.ts), the head's turn on the poll (rad, + down) and each foot's at its fetlock (rad, + the toe back and down). */
  flex: Flex;
  poll: number;
  hoof: [number, number, number, number];
}

export function newQuadPose(): QuadPose {
  return {
    rise: 0,
    sway: 0,
    pitch: 0,
    roll: 0,
    nod: 0,
    upper: [0, 0, 0, 0],
    lower: [0, 0, 0, 0],
    splay: [0, 0, 0, 0],
    shift: [0, 0, 0, 0],
    planted: [true, true, true, true],
    feet: [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ],
    miss: 0,
    flex: newFlex(),
    poll: 0,
    hoof: [0, 0, 0, 0],
  };
}

const TAU = Math.PI * 2;
const frac = (x: number): number => x - Math.floor(x);
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const wave = (w: Wave, phase: number): number => w[0] * Math.cos(TAU * w[2] * (phase - w[1]));

/** Where a leg's foot stands at rest, in the body's frame. */
export function restFoot(leg: QuadLeg): QV {
  const [a, b] = leg.rest;
  return [
    leg.pivot[0],
    leg.pivot[1] - leg.upper * Math.cos(a) - leg.lower * Math.cos(b),
    leg.pivot[2] + leg.upper * Math.sin(a) + leg.lower * Math.sin(b),
  ];
}

/** The point the body pitches and rolls about: between the pivots, at their mean height. */
export function quadCenter(legs: QuadLegs): QV {
  let y = 0;
  let z = 0;
  for (const l of legs) {
    y += l.pivot[1] / 4;
    z += l.pivot[2] / 4;
  }
  return [0, y, z];
}

/** The pivots' mean height: the animal's leg length, the yardstick of its gaits. */
export function quadHeight(legs: QuadLegs): number {
  return quadCenter(legs)[1];
}

/**
 * The ground a cycle of a gait (a shared one, or an animal's own) covers at a speed (tiles a second): longer with speed,
 * within the legs' reach with the body dipping at most `dip` of its height (`quadGait` lets it down as far as a stride asks).
 */
export function quadStride(
  legs: QuadLegs,
  gait: QuadGaitName | QuadGaitDef,
  speed: number,
  dip = 0.03,
): number {
  const g = typeof gait === 'string' ? QUAD_GAITS[gait] : gait;
  const h = quadHeight(legs);
  const natural = speed / (g.freq * Math.sqrt(0.1 / h));
  // Half a stance a leg can sweep.
  let half = Infinity;
  for (const l of legs) {
    const r = (l.upper + l.lower) * 0.985;
    const y = l.pivot[1] * (1 - dip);
    half = Math.min(half, Math.sqrt(Math.max(0, r * r - y * y)) / (1 - Math.min(0.8, l.slide)));
  }
  const duty = Math.max(g.duty[0], g.duty[1]);
  return clamp(natural, 0.2 * h, (2 * half) / duty);
}

/** A cubic from p0 to p1 over 0..1 with slopes m0 and m1 at its ends. */
function hermite(p0: number, p1: number, m0: number, m1: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * p1 + (t3 - t2) * m1;
}

// Scratch for the body's frame.
const sc = { cp: 1, sp: 0, cr: 1, sr: 0, c: [0, 0, 0] as QV };

function frame(legs: QuadLegs, pose: QuadPose): void {
  sc.cp = Math.cos(pose.pitch);
  sc.sp = Math.sin(pose.pitch);
  sc.cr = Math.cos(pose.roll);
  sc.sr = Math.sin(pose.roll);
  sc.c = quadCenter(legs);
}

/** A point of the body's frame in the travel frame: T(sway, rise) T(c) Rx(pitch) Rz(roll) T(-c). */
export function bodyToTravel(legs: QuadLegs, pose: QuadPose, p: QV, out: QV = [0, 0, 0]): QV {
  frame(legs, pose);
  return toTravel(pose, p, out);
}

function toTravel(pose: QuadPose, p: QV, out: QV): QV {
  const c = sc.c;
  const x = p[0] - c[0];
  const y = p[1] - c[1];
  const z = p[2] - c[2];
  // Roll about z, then pitch about x (+ pitch takes the nose, +z, down).
  const x1 = x * sc.cr - y * sc.sr;
  const y1 = x * sc.sr + y * sc.cr;
  const y2 = y1 * sc.cp - z * sc.sp;
  const z2 = y1 * sc.sp + z * sc.cp;
  out[0] = x1 + c[0] + pose.sway;
  out[1] = y2 + c[1] + pose.rise;
  out[2] = z2 + c[2];
  return out;
}

function toBody(pose: QuadPose, p: QV, out: QV): QV {
  const c = sc.c;
  const x = p[0] - pose.sway - c[0];
  const y = p[1] - pose.rise - c[1];
  const z = p[2] - c[2];
  const y1 = y * sc.cp + z * sc.sp;
  const z1 = -y * sc.sp + z * sc.cp;
  out[0] = x * sc.cr + y1 * sc.sr + c[0];
  out[1] = -x * sc.sr + y1 * sc.cr + c[1];
  out[2] = z1 + c[2];
  return out;
}

const tmpA: QV = [0, 0, 0];
const tmpB: QV = [0, 0, 0];
const tmpP: QV = [0, 0, 0];

/** Leg `i`'s pivot in the body's frame this pose (shifted by its slide, and carried by the back's bend). */
export function quadPivot(leg: QuadLeg, pose: QuadPose, i: number, out: QV = [0, 0, 0]): QV {
  out[0] = leg.pivot[0];
  out[1] = leg.pivot[1];
  out[2] = leg.pivot[2] + pose.shift[i]!;
  return flexPoint(pose.flex, out, out);
}

/** Bends a pose's back between its legs' tops: `arch`, `side`, `twist` (rad) and `stretch` (1 as built), see flex.ts. */
export function bendBack(
  legs: QuadLegs,
  pose: QuadPose,
  arch: number,
  side = 0,
  twist = 0,
  stretch = 1,
): QuadPose {
  const zf = (legs[0].pivot[2] + legs[1].pivot[2]) / 2;
  const zh = (legs[2].pivot[2] + legs[3].pivot[2]) / 2;
  setBack(pose.flex, quadCenter(legs)[1], (zf + zh) / 2, Math.abs(zf - zh) / 2, arch, side, twist, stretch);
  return pose;
}

/** Leg `i`'s turn at the fetlock that lays its foot flat on level ground (rad). */
export function levelHoof(pose: QuadPose, i: number): number {
  return pose.lower[i]! - pose.pitch;
}

/** Where leg `i`'s bones put its foot, in the travel frame. */
export function quadFoot(legs: QuadLegs, pose: QuadPose, i: number, out: QV = [0, 0, 0]): QV {
  frame(legs, pose);
  return footAt(legs[i]!, pose, i, out);
}

function footAt(leg: QuadLeg, pose: QuadPose, i: number, out: QV): QV {
  const a = pose.upper[i]!;
  const b = pose.lower[i]!;
  const s = pose.splay[i]!;
  // In the leg's plane: forward and down, then splayed about z at the pivot.
  const fz = leg.upper * Math.sin(a) + leg.lower * Math.sin(b);
  const dn = leg.upper * Math.cos(a) + leg.lower * Math.cos(b);
  const p = quadPivot(leg, pose, i, tmpP);
  tmpA[0] = p[0] + Math.sin(s) * dn;
  tmpA[1] = p[1] - Math.cos(s) * dn;
  tmpA[2] = p[2] + fz;
  return toTravel(pose, tmpA, out);
}

/** Solves leg `i` to reach `target` (travel frame), within its ranges; returns how far it falls short. */
function solve(leg: QuadLeg, pose: QuadPose, i: number, target: QV): number {
  const t = toBody(pose, target, tmpB);
  const p = quadPivot(leg, pose, i, tmpP);
  const dx = t[0] - p[0];
  const dy = t[1] - p[1];
  const dz = t[2] - p[2];
  const splay = clamp(Math.atan2(dx, -dy), -0.45, 0.45);
  const down = Math.sqrt(dx * dx + dy * dy);
  const u = leg.upper;
  const l = leg.lower;
  const r = clamp(Math.sqrt(down * down + dz * dz), Math.abs(u - l) + 1e-6, u + l - 1e-6);
  const line = Math.atan2(dz, down);
  const inner = Math.acos(clamp((u * u + r * r - l * l) / (2 * u * r), -1, 1));
  let a = clamp(line + leg.bend * inner, leg.swing[0], leg.swing[1]);
  // The lower bone from the joint to the target, then the joint's range.
  const jz = u * Math.sin(a);
  const jd = u * Math.cos(a);
  let b = Math.atan2(dz - jz, down - jd);
  const fold = clamp(leg.bend * (a - b), leg.fold[0], leg.fold[1]);
  b = a - leg.bend * fold;
  if (!Number.isFinite(a) || !Number.isFinite(b)) a = b = 0;
  pose.upper[i] = a;
  pose.lower[i] = b;
  pose.splay[i] = splay;
  const f = footAt(leg, pose, i, tmpA);
  return Math.hypot(f[0] - target[0], f[1] - target[1], f[2] - target[2]);
}

/**
 * The body lowered (from the rise it would like) until every foot on or near the ground is in
 * reach: a straight foreleg vaults the body over it, as a real one does. `weight[i]` says how much
 * a foot counts (1 planted, falling to 0 as a swinging foot lifts).
 */
function settle(legs: QuadLegs, pose: QuadPose, weight: readonly number[]): void {
  for (let k = 0; k < 5; k++) {
    frame(legs, pose);
    let worst = 0;
    for (let i = 0; i < 4; i++) {
      const w = weight[i]!;
      if (w <= 0) continue;
      const leg = legs[i]!;
      const hip = toTravel(pose, quadPivot(leg, pose, i, tmpP), tmpA);
      const f = pose.feet[i]!;
      const dx = f[0] - hip[0];
      const dy = f[1] - hip[1];
      const dz = f[2] - hip[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const over = d - (leg.upper + leg.lower) * 0.995;
      // Lowering the body by `drop` shortens the reach by about drop * |dy| / d.
      if (over > 0) worst = Math.max(worst, (w * over * d) / Math.max(1e-4, Math.abs(dy)));
    }
    if (worst <= 1e-7) return;
    pose.rise -= worst * 1.02;
  }
}

const weights = [1, 1, 1, 1];

/**
 * Moves foot `i`'s target (the travel frame, tiles) before the body is settled on it, `u` through its part of the
 * cycle, on the ground while `u < duty`: for a beast that turns as it goes, whose feet stay where they were put down.
 * It says false for a foot it has picked up out of its turn, which then carries nothing.
 */
export type Tread = (i: number, foot: QV, u: number, duty: number) => boolean;

/**
 * Solves every leg of a pose to its `feet` again after the caller moved the body (its rise,
 * pitch, roll or sway), e.g. a deer's grazing stand with the forehand lowered; records the miss.
 */
export function quadSolve(legs: QuadLegs, pose: QuadPose): QuadPose {
  return finish(legs, pose);
}

/** Solves every leg to its foot and records the worst miss of a planted one. */
function finish(legs: QuadLegs, pose: QuadPose): QuadPose {
  frame(legs, pose);
  let miss = 0;
  for (let i = 0; i < 4; i++) {
    const m = solve(legs[i]!, pose, i, pose.feet[i]!);
    if (pose.planted[i]) {
      miss = Math.max(miss, m);
      pose.hoof[i] = levelHoof(pose, i);
    }
  }
  pose.miss = miss;
  return pose;
}

/**
 * The animal at `phase` (0 to 1) of a gait's cycle, covering `stride` tiles a cycle. The travel frame
 * moves forward `stride * phase` through the cycle; add that to place the body, and a planted foot
 * then stays put on the ground. `gait` may also be a gait's definition of an animal's own (a
 * dog's gallop, dogMotion.ts).
 */
export function quadGait(
  legs: QuadLegs,
  gait: QuadGaitName | QuadGaitDef,
  phase: number,
  stride: number,
  out: QuadPose = newQuadPose(),
  tread?: Tread,
): QuadPose {
  const g = typeof gait === 'string' ? QUAD_GAITS[gait] : gait;
  const ph = frac(phase);
  const h = quadHeight(legs);
  const half = Math.abs(legs[0].pivot[0]) || 0.05;
  out.rise = wave(g.rise, ph) * h;
  out.pitch = wave(g.pitch, ph);
  out.roll = wave(g.roll, ph);
  out.sway = wave(g.sway, ph) * half;
  out.nod = wave(g.nod, ph);
  out.poll = g.poll ? wave(g.poll, ph) : 0;
  bendBack(
    legs,
    out,
    g.arch ? wave(g.arch, ph) : 0,
    g.side ? wave(g.side, ph) : 0,
    g.twist ? wave(g.twist, ph) : 0,
    1 + (g.stretch ? wave(g.stretch, ph) : 0),
  );
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    const hind = i >= 2;
    const duty = g.duty[hind ? 1 : 0];
    const lift = g.lift[hind ? 1 : 0] * leg.pivot[1];
    const len = stride * duty;
    const rest = restFoot(leg);
    const f = out.feet[i]!;
    f[0] = rest[0] + (hind ? Math.sign(rest[0]) * g.hindOut * half : 0);
    const mid = rest[2] + (hind ? g.hindAhead * stride : 0);
    const u = frac(ph - g.strike[i]!);
    if (u < duty) {
      // In stance: the foot goes back under the body at the ground's speed.
      f[1] = 0;
      f[2] = mid + len / 2 - stride * u;
      out.planted[i] = true;
      weights[i] = 1;
    } else {
      // In swing: forward through an arc, leaving and landing at the ground's speed (still in the world).
      const sw = 1 - duty;
      const w = (u - duty) / sw;
      f[2] = mid + hermite(-len / 2, len / 2, -stride * sw, -stride * sw, w);
      // The lift peaks a little early: the foot picks up smartly and reaches down to land.
      f[1] = lift * Math.sin(Math.PI * (w + 0.4 * w * (1 - w)));
      out.planted[i] = false;
      weights[i] = clamp(1 - f[1] / (0.3 * lift + 1e-6), 0, 1);
    }
    if (tread && !tread(i, f, u, duty) && out.planted[i]) {
      out.planted[i] = false;
      weights[i] = 0;
    }
    const reach = leg.slide * leg.upper;
    out.shift[i] = clamp(leg.slide * (f[2] - rest[2]), -reach, reach);
  }
  settle(legs, out, weights);
  finish(legs, out);
  for (let i = 0; i < 4; i++) {
    const hind = i >= 2 ? 1 : 0;
    const duty = g.duty[hind];
    const u = frac(ph - g.strike[i]!);
    const flat = levelHoof(out, i);
    if (u < duty) {
      // Flat through the stance, the heel coming up at the end of it as the leg is drawn out behind.
      out.hoof[i] = flat + 0.5 * smooth(0.78, 1, u / duty);
      continue;
    }
    // Folded back in the air, and set out flat again to land.
    const w = (u - duty) / (1 - duty);
    const fold = g.fold ? g.fold[hind] : hind ? 0.6 : 0.8;
    out.hoof[i] =
      (flat + 0.5 * (1 - smooth(0, 0.3, w))) * (1 - Math.sin(Math.PI * w)) + fold * Math.sin(Math.PI * w);
  }
  return out;
}

/**
 * A still pose. `stand`: square on four feet, breathing (`t` 0 to 1, a breath). `cock`: the hind left
 * foot rests on its toe, its hip dropped, the weight on the other three. `lie`: down on the belly,
 * the legs folded under (the knees forward, the hocks back).
 */
export function quadRest(legs: QuadLegs, rest: QuadRestName, t = 0, out: QuadPose = newQuadPose()): QuadPose {
  const h = quadHeight(legs);
  const half = Math.abs(legs[0].pivot[0]) || 0.05;
  const breath = Math.sin(TAU * t);
  out.rise = breath * 0.004 * h;
  out.pitch = 0;
  out.roll = 0;
  out.sway = 0;
  out.nod = breath * 0.01;
  out.poll = 0;
  clearFlex(out.flex);
  out.hoof.fill(0);
  for (let i = 0; i < 4; i++) {
    const f = restFoot(legs[i]!);
    const o = out.feet[i]!;
    o[0] = f[0];
    o[1] = 0;
    o[2] = f[2];
    out.planted[i] = true;
    out.shift[i] = 0;
  }
  if (rest === 'cock') {
    // The hip on the resting side drops, the body leans onto the other three legs.
    out.roll = -0.02;
    out.sway = -0.18 * half;
    bendBack(legs, out, 0, 0.05, 0.05);
    const o = out.feet[2]!;
    o[1] = 0.09 * h;
    o[2] += 0.1 * h;
    out.planted[2] = false;
  }
  if (rest === 'lie') return lie(legs, out, breath);
  if (rest === 'kneel') return kneel(legs, out, breath);
  if (rest === 'rear') return rear(legs, out, breath);
  for (let i = 0; i < 4; i++) weights[i] = out.planted[i] ? 1 : 0;
  settle(legs, out, weights);
  return finish(legs, out);
}

/** Folds leg `i` as it lies (the knee forward, the hock back) and says how far its pivot comes down. */
function foldLeg(leg: QuadLeg, out: QuadPose, i: number): number {
  const fore = leg.bend > 0;
  const a = clamp(fore ? 1.25 : -1.2, leg.swing[0], leg.swing[1]);
  const fold = clamp(2.5, leg.fold[0], leg.fold[1]);
  out.upper[i] = a;
  out.lower[i] = a - leg.bend * fold;
  out.splay[i] = 0;
  out.planted[i] = false;
  // How far the pivot comes down for the joint to rest on the ground (its knob about a tenth of the bone).
  return leg.pivot[1] - leg.upper * Math.cos(a) - 0.12 * leg.upper;
}

function kneel(legs: QuadLegs, out: QuadPose, breath: number): QuadPose {
  // The forelegs folded as lying, the hind feet where they stood: the body tips forward about the hips.
  const dropF = (foldLeg(legs[0], out, 0) + foldLeg(legs[1], out, 1)) / 2;
  const zf = (legs[0].pivot[2] + legs[1].pivot[2]) / 2;
  const zh = (legs[2].pivot[2] + legs[3].pivot[2]) / 2;
  out.rise = -dropF / 2 + breath * 0.004 * quadHeight(legs);
  out.pitch = Math.atan2(dropF, zf - zh || 1);
  out.roll = 0;
  out.sway = 0;
  frame(legs, out);
  let miss = 0;
  for (let i = 0; i < 4; i++) {
    if (i < 2) footAt(legs[i]!, out, i, out.feet[i]!);
    else miss = Math.max(miss, solve(legs[i]!, out, i, out.feet[i]!));
  }
  out.miss = miss;
  return out;
}

/** Up on the hind legs, the hocks bent a little under it, the forefeet laid on a rail at breast height. */
function rear(legs: QuadLegs, out: QuadPose, breath: number): QuadPose {
  const up = 0.86;
  const half = Math.abs(legs[0].pivot[2] - legs[2].pivot[2]) / 2;
  out.pitch = -up;
  out.roll = 0;
  out.sway = 0;
  // The hips stay nearly where they stood; the shoulders go up round them.
  out.rise = half * Math.sin(up) * 0.93 + breath * 0.003 * quadHeight(legs);
  frame(legs, out);
  let miss = 0;
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    const o = out.feet[i]!;
    if (i < 2) {
      // Forward of the shoulder and bent down at the knee, in the world; the body's own tilt comes off it.
      out.upper[i] = clamp(1.05 - up, leg.swing[0], leg.swing[1]);
      out.lower[i] = 0.5 - up;
      out.splay[i] = 0;
      out.planted[i] = false;
      footAt(leg, out, i, o);
    } else {
      const f = restFoot(leg);
      o[0] = f[0];
      o[1] = 0;
      o[2] = leg.pivot[2] + half * (1 - Math.cos(up)) + 0.012;
      miss = Math.max(miss, solve(leg, out, i, o));
    }
  }
  out.miss = miss;
  return out;
}

/**
 * A pose between two (`t` 0 gives `a`, 1 gives `b`), for getting up and lying down and for easing
 * between a gait and standing. Angles and offsets blend; a foot counts as planted by the nearer pose.
 */
export function mixQuadPose(a: QuadPose, b: QuadPose, t: number, out: QuadPose = newQuadPose()): QuadPose {
  const u = clamp(t, 0, 1);
  const mix = (x: number, y: number): number => x + (y - x) * u;
  out.rise = mix(a.rise, b.rise);
  out.sway = mix(a.sway, b.sway);
  out.pitch = mix(a.pitch, b.pitch);
  out.roll = mix(a.roll, b.roll);
  out.nod = mix(a.nod, b.nod);
  out.poll = mix(a.poll, b.poll);
  mixFlex(a.flex, b.flex, u, out.flex);
  for (let i = 0; i < 4; i++) {
    out.upper[i] = mix(a.upper[i]!, b.upper[i]!);
    out.lower[i] = mix(a.lower[i]!, b.lower[i]!);
    out.splay[i] = mix(a.splay[i]!, b.splay[i]!);
    out.shift[i] = mix(a.shift[i]!, b.shift[i]!);
    out.hoof[i] = mix(a.hoof[i]!, b.hoof[i]!);
    out.planted[i] = u < 0.5 ? a.planted[i]! : b.planted[i]!;
    for (let c = 0; c < 3; c++) out.feet[i]![c] = mix(a.feet[i]![c]!, b.feet[i]![c]!);
  }
  out.miss = Math.max(a.miss, b.miss);
  return out;
}

function lie(legs: QuadLegs, out: QuadPose, breath: number): QuadPose {
  // The forelegs folded at the knee, cannons back under the forearms; the hind legs with the hock
  // back on the ground and the cannon forward under the belly. Within each leg's ranges.
  const drops: number[] = [];
  for (let i = 0; i < 4; i++) drops.push(foldLeg(legs[i]!, out, i));
  const dropF = (drops[0]! + drops[1]!) / 2;
  const dropH = (drops[2]! + drops[3]!) / 2;
  const zf = (legs[0].pivot[2] + legs[1].pivot[2]) / 2;
  const zh = (legs[2].pivot[2] + legs[3].pivot[2]) / 2;
  out.rise = -(dropF + dropH) / 2 + breath * 0.004 * quadHeight(legs);
  out.pitch = Math.atan2(dropF - dropH, zf - zh || 1);
  out.roll = 0.04;
  out.sway = 0;
  frame(legs, out);
  for (let i = 0; i < 4; i++) footAt(legs[i]!, out, i, out.feet[i]!);
  out.miss = 0;
  return out;
}
