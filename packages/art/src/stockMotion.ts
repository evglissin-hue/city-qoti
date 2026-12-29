// How the farm's beasts go and hold themselves, once their masters have said where: each kind's own walk (a cow's hips
// swing, a lamb bounces), feet that stay where they were put down while the beast turns, slows and stands over them,
// a neck that curves to the grass, a jaw at work, ears and a tail at the flies, a breath in the ribs. Pure sums, on a
// clock and a seed the caller gives: the game's layers (render/layers/animals.ts, carts.ts) and the gallery play the
// same ones.
import { Matrix4 } from 'three';
import { CART_CANTER } from './cartGait';
import { hideMap } from './coatPaint';
import { newFlex, setNeck, setWhip, type Flex } from './flex';
import type { AnimalArt } from './kits/animals';
import { newQuadMatrices, poseQuad, poseTail, wearMap, type QuadMatrices } from './kits/limbs';
import {
  bendBack,
  levelHoof,
  mixQuadPose,
  newQuadPose,
  QUAD_GAITS,
  quadCenter,
  quadFoot,
  quadGait,
  quadHeight,
  quadRest,
  quadSolve,
  restFoot,
  type QuadGaitDef,
  type QuadGaitName,
  type QuadLegs,
  type QuadPose,
  type Wave,
} from './quadGait';

export type StockKind = 'calf' | 'cow' | 'goat' | 'kid' | 'lamb' | 'pig' | 'piglet' | 'pony' | 'sheep';

const TAU = Math.PI * 2;
const frac = (x: number): number => x - Math.floor(x);
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wave = (w: Wave | undefined, phase: number): number =>
  w ? w[0] * Math.cos(TAU * w[2] * (phase - w[1])) : 0;

// ------------------------------------------------------------------------------------------------ the gaits

/** What a kind's back and neck do as it goes (rad, but for `spring`, a share of its legs). */
interface Temper {
  /** How far a hip goes up over the leg it stands on and drops on the other side, and a shoulder. */
  hips: number;
  shoulders: number;
  /** How far the back bends from side to side, and gives under each pair of feet. */
  bend: number;
  dip: number;
  /** The neck's nod at its root as a forefoot lands, and the head's on the poll a beat later. */
  nod: number;
  poll: number;
  /** How high a trot springs, and how far the back bunches and stretches at a canter or a bound. */
  spring: number;
  bunch: number;
  /** How high the feet come, over the shared gaits'. */
  lift: number;
}

const TEMPERS: Record<StockKind, Temper> = {
  // (A cow walks from the hips, slow, her head going at every step; a sheep keeps her back still under the wool.)
  calf: {
    hips: 0.075,
    shoulders: 0.05,
    bend: 0.06,
    dip: 0.02,
    nod: 0.05,
    poll: 0.03,
    spring: 0.06,
    bunch: 0.2,
    lift: 1.15,
  },
  cow: {
    hips: 0.1,
    shoulders: 0.05,
    bend: 0.075,
    dip: 0.022,
    nod: 0.062,
    poll: 0.036,
    spring: 0.032,
    bunch: 0.1,
    lift: 0.9,
  },
  goat: {
    hips: 0.06,
    shoulders: 0.045,
    bend: 0.05,
    dip: 0.016,
    nod: 0.05,
    poll: 0.03,
    spring: 0.05,
    bunch: 0.17,
    lift: 1.1,
  },
  kid: {
    hips: 0.07,
    shoulders: 0.055,
    bend: 0.06,
    dip: 0.02,
    nod: 0.04,
    poll: 0.03,
    spring: 0.075,
    bunch: 0.26,
    lift: 1.3,
  },
  lamb: {
    hips: 0.07,
    shoulders: 0.055,
    bend: 0.055,
    dip: 0.02,
    nod: 0.04,
    poll: 0.03,
    spring: 0.075,
    bunch: 0.26,
    lift: 1.3,
  },
  pig: {
    hips: 0.075,
    shoulders: 0.055,
    bend: 0.06,
    dip: 0.014,
    nod: 0.05,
    poll: 0.03,
    spring: 0.045,
    bunch: 0.12,
    lift: 0.95,
  },
  piglet: {
    hips: 0.07,
    shoulders: 0.05,
    bend: 0.06,
    dip: 0.014,
    nod: 0.04,
    poll: 0.03,
    spring: 0.06,
    bunch: 0.18,
    lift: 1.1,
  },
  pony: {
    hips: 0.062,
    shoulders: 0.045,
    bend: 0.045,
    dip: 0.018,
    nod: 0.082,
    poll: 0.03,
    spring: 0.05,
    bunch: 0.13,
    lift: 1.1,
  },
  sheep: {
    hips: 0.055,
    shoulders: 0.04,
    bend: 0.04,
    dip: 0.012,
    nod: 0.045,
    poll: 0.026,
    spring: 0.05,
    bunch: 0.16,
    lift: 1,
  },
};

/** Two waves of one frequency as their half sum and half difference (what turns the whole trunk, and what twists it). */
function halves(a: number, at: number, b: number, bt: number): [sum: Wave, difference: Wave] {
  const of = (s: number): Wave => {
    const x = (a * Math.cos(TAU * at) + s * b * Math.cos(TAU * bt)) / 2;
    const y = (a * Math.sin(TAU * at) + s * b * Math.sin(TAU * bt)) / 2;
    return [Math.hypot(x, y), Math.atan2(y, x) / TAU, 1];
  };
  return [of(1), of(-1)];
}

function gaitsOf(t: Temper): Record<QuadGaitName, QuadGaitDef> {
  const { walk, trot, canter, bound, hop } = QUAD_GAITS;
  const lift = (g: QuadGaitDef): readonly [number, number] => [g.lift[0] * t.lift, g.lift[1] * t.lift];
  // Each shoulder is highest over its own standing leg, each hip over its own: the left hind stands from 0 to 0.65 of
  // the cycle, the left fore a quarter behind it.
  const [roll, twist] = halves(t.shoulders, 0.575, t.hips, 0.325);
  return {
    walk: {
      ...walk,
      lift: lift(walk),
      roll,
      twist,
      sway: [0.11, 0.36, 1],
      side: [t.bend, 0.9, 1],
      arch: [t.dip, 0.1, 2],
      nod: [t.nod, 0.29, 2],
      poll: [t.poll, 0.4, 2],
      fold: [0.85, 0.65],
    },
    trot: {
      ...trot,
      lift: lift(trot),
      rise: [t.spring, 0.46, 2],
      // A diagonal at a time: the back sinks between them and springs, a hip and the other shoulder going up together.
      arch: [-0.9 * t.dip - 0.012, 0.21, 2],
      twist: [-0.5 * t.hips, 0.21, 1],
      side: [0.6 * t.bend, 0, 1],
      nod: [0.4 * t.nod, 0.24, 2],
      poll: [0.6 * t.poll, 0.36, 2],
      fold: [1.05, 0.8],
    },
    canter: {
      ...canter,
      lift: lift(canter),
      rise: [0.05 + 0.5 * t.spring, 0.86, 1],
      // Gathered with the hind feet under it, stretched as they push off.
      arch: [t.bunch, 0.95, 1],
      stretch: [-0.26 * t.bunch, 0.95, 1],
      side: [0.3 * t.bend, 0.1, 1],
      nod: [-1.3 * t.nod - 0.03, 0.12, 1],
      poll: [0.05, 0.6, 1],
      fold: [1.15, 0.9],
    },
    bound: {
      ...bound,
      lift: lift(bound),
      rise: [0.06 + 0.8 * t.spring, 0.88, 1],
      arch: [t.bunch, 0.93, 1],
      stretch: [-0.26 * t.bunch, 0.93, 1],
      nod: [-0.09, 0.15, 1],
      poll: [0.06, 0.62, 1],
      fold: [1.2, 1],
    },
    hop,
  };
}

const GAITS = Object.fromEntries(Object.entries(TEMPERS).map(([kind, t]) => [kind, gaitsOf(t)])) as Record<
  StockKind,
  Record<QuadGaitName, QuadGaitDef>
>;
// (On the road she is longer in the air, for there are miles to do: cartGait.ts.)
GAITS.pony.canter = { ...GAITS.pony.canter, duty: CART_CANTER.duty };

/** A kind's own way at a gait: the shared beats, its own back and neck. */
export const stockGait = (kind: StockKind, gait: QuadGaitName): QuadGaitDef => GAITS[kind][gait];

// ------------------------------------------------------------------------------------------------ the feet

/** Where a beast's feet are in the world, from frame to frame: a foot on the ground stays where it is. */
export interface Footing {
  x: Float64Array;
  z: Float64Array;
  /** How high each is (tiles, at the beast's own size 1), and whether it stands. */
  y: Float64Array;
  down: boolean[];
  /** What is left (1 to 0) of a step it takes out of its turn, when the ground has carried a foot past its leg's reach. */
  haste: Float64Array;
  /** False until the feet have been put down once, or when the beast has been lying: then they are where the gait has them. */
  known: boolean;
}

export const newFooting = (): Footing => ({
  x: new Float64Array(4),
  z: new Float64Array(4),
  y: new Float64Array(4),
  down: [true, true, true, true],
  haste: new Float64Array(4),
  known: false,
});

/**
 * How far on in its step (cycles) a beast is for the way it went (tiles at its own size, under nought backward) and how
 * far it turned (rad): a turn takes steps too, small quick ones, or its feet are left where no leg can hold them.
 */
export function stockCycles(legs: QuadLegs, stride: number, went: number, turned: number): number {
  const round = 0.7 * Math.abs(legs[0].pivot[2] - legs[2].pivot[2]) * Math.min(0.4, Math.abs(turned));
  return (went < 0 ? went - round : went + round) / stride;
}

/** How a beast goes this frame. */
export interface StockStep {
  kind: StockKind;
  gait: QuadGaitName;
  /** Its step's length and where in it it is (cycles). */
  stride: number;
  phase: number;
  /** 0 standing to 1 going. */
  move: number;
  clock: number;
  seed: number;
  /** How far its head is down at the grass, and how far a hind foot is resting on its toe (0 to 1). */
  graze?: number;
  cock?: number;
  /** The feet kept in the world: where it is, its size, and how it goes and turns through a cycle (tiles forward, rad). */
  footing?: Footing;
  place?: { x: number; z: number; heading: number; size: number };
  ahead?: number;
  turn?: number;
  /** Seconds since the last frame, and cycles a second (under nought it goes backward). */
  dt?: number;
  pace?: number;
  /** The gait it went at before this one, and how far this one has taken over (0 to 1): its back eases from one to the other. */
  was?: QuadGaitName;
  fade?: number;
}

const now: { -readonly [K in keyof QuadGaitDef]: QuadGaitDef[K] } = { ...QUAD_GAITS.walk };
const still = (v: number): Wave => [v, 0, 0];

/**
 * The pose of a beast that goes, stands, or is somewhere between the two: standing is the step it stopped in with every
 * foot put down, so nothing slides when it stops and it stands as beasts do, one foot before another. Its weight goes
 * from one side to the other as it stands, and its forehand comes down with its head.
 */
export function stockStep(legs: QuadLegs, s: StockStep, out: QuadPose): QuadPose {
  const g = stockGait(s.kind, s.gait);
  const m = clamp(s.move, 0, 1);
  const rest = 1 - m;
  const ph = frac(s.phase);
  const breath = Math.sin(TAU * (s.clock * 0.26 + (s.seed % 7) / 7));
  const lean = Math.sin(s.clock * 0.21 + s.seed * 1.9) + 0.5 * Math.sin(s.clock * 0.093 + s.seed);
  const graze = s.graze ?? 0;
  const cock = (s.cock ?? 0) * rest;
  now.strike = g.strike;
  now.duty = g.duty;
  now.lift = [g.lift[0] * m, g.lift[1] * m];
  now.freq = g.freq;
  now.pace = g.pace;
  now.hindAhead = g.hindAhead;
  now.hindOut = g.hindOut;
  now.fold = g.fold;
  const old = s.was && s.fade !== undefined && s.fade < 1 ? stockGait(s.kind, s.was) : g;
  const fade = s.fade ?? 1;
  const go = (
    w: 'arch' | 'nod' | 'pitch' | 'poll' | 'rise' | 'roll' | 'side' | 'stretch' | 'sway' | 'twist',
  ): number => m * (old === g ? wave(g[w], ph) : mix(wave(old[w], ph), wave(g[w], ph), fade));
  const free = 1 - 0.6 * graze;
  now.rise = still(go('rise') + 0.003 * breath * rest);
  now.pitch = still(go('pitch') + MANNER[s.kind].stoop * graze);
  now.roll = still(go('roll') - (0.006 * lean + 0.022 * cock) * rest);
  now.sway = still(go('sway') + (0.1 * lean - 0.2 * cock) * rest);
  now.nod = still(go('nod') * free + 0.008 * breath * rest);
  now.poll = still(go('poll') * free);
  now.arch = still(go('arch') + (0.004 * breath + 0.02 * graze) * rest);
  now.side = still(go('side') + (0.014 * lean + 0.05 * cock) * rest);
  now.twist = still(go('twist') + 0.05 * cock);
  now.stretch = still(go('stretch'));
  tread.s = s;
  tread.legs = legs;
  tread.high = 0.05 * quadHeight(legs) * cock;
  quadGait(legs, now, ph, s.stride, out, step);
  if (s.footing) s.footing.known = true;
  for (let i = 0; i < 4; i++) {
    // Standing, every foot is flat; one that rests is up on its toe.
    const flat = levelHoof(out, i);
    out.hoof[i] = flat + (out.hoof[i]! - flat) * m + (i === 2 ? 0.75 * cock : 0);
  }
  return out;
}

const kneeling = newQuadPose();
const lying = newQuadPose();

/**
 * Down as they lie: the belly on the ground, the forelegs folded with the knee ahead and the hoof under the elbow; over on
 * one hip, so that both hind legs come out on the side that is `side`, the near hock on the ground and its hoof by the
 * belly (0 for square on the breastbone, the hocks behind).
 */
function couch(art: AnimalArt, breath: number, side: number, out: QuadPose): QuadPose {
  const { legs } = art.quad!;
  quadRest(legs, 'lie', breath, out);
  const swell = Math.sin(TAU * breath);
  out.rise = -0.97 * (art.belly ?? -out.rise) + 0.004 * quadHeight(legs) * swell;
  out.pitch = 0;
  out.roll = side * 0.13;
  // (The hips lie over further than the shoulders, and the back is a little round to that side.)
  bendBack(legs, out, 0.05 + 0.006 * swell, side * 0.13, -side * 0.09);
  for (let i = 0; i < 4; i++) {
    const { pivot, upper, lower } = legs[i]!;
    // The knee or the hock comes to the ground, as high as it is thick; and the hoof lies there too.
    const knob = 0.13 * upper;
    const high = pivot[1] + out.rise + pivot[0] * Math.sin(out.roll);
    const turn = (up: number, long: number): number => Math.acos(clamp(up / long, -0.3, 1));
    const flat = turn(knob * 0.4, lower);
    if (i < 2) {
      out.upper[i] = turn(high - knob, upper);
      out.lower[i] = -flat;
      out.splay[i] = -out.roll;
    } else {
      const back = side ? -0.86 : -turn(high - knob, upper);
      out.upper[i] = back;
      out.lower[i] = flat;
      out.splay[i] = side * turn(high - knob, upper * Math.cos(back)) - out.roll;
    }
    out.planted[i] = false;
    out.hoof[i] = out.lower[i]! * 0.22;
    quadFoot(legs, out, i, out.feet[i]);
  }
  return out;
}

const kneesOf = new WeakMap<QuadLegs, QuadLegs>();
/** The same legs cut off at the joint, whose feet are then the knees and the hocks. */
function knees(legs: QuadLegs): QuadLegs {
  let k = kneesOf.get(legs);
  if (!k) kneesOf.set(legs, (k = legs.map((l) => ({ ...l, lower: 0 })) as unknown as QuadLegs));
  return k;
}
const spot: [number, number, number] = [0, 0, 0];

/** Tips the forehand up about the hind feet until its knees are on the ground and not in it. */
function upFore(legs: QuadLegs, pose: QuadPose): void {
  const long = legs[0].pivot[2] - legs[2].pivot[2];
  for (let n = 0; n < 4; n++) {
    let sunk = 0;
    for (let i = 0; i < 2; i++)
      sunk = Math.max(sunk, 0.06 * legs[i]!.upper - quadFoot(knees(legs), pose, i, spot)[1]);
    if (sunk < 1e-6) return;
    pose.rise += sunk / 2;
    pose.pitch -= sunk / long;
  }
}

const loose = new Float64Array(16);
/**
 * Bends the legs over hooves that stay where they are (`feet`) under a body on its way down, as far as they are not yet
 * let go: `fore` and `hind` are how far each pair is on its own way already (0 planted to 1).
 */
function overFeet(legs: QuadLegs, pose: QuadPose, feet: QuadPose['feet'], fore: number, hind: number): void {
  const each = [pose.upper, pose.lower, pose.splay, pose.hoof];
  each.forEach((a, k) => {
    for (let i = 0; i < 4; i++) loose[4 * k + i] = a[i]!;
  });
  for (let i = 0; i < 4; i++) {
    pose.planted[i] = true;
    for (let c = 0; c < 3; c++) pose.feet[i]![c] = feet[i]![c]!;
  }
  quadSolve(legs, pose);
  each.forEach((a, k) => {
    for (let i = 0; i < 4; i++) a[i] = mix(a[i]!, loose[4 * k + i]!, i < 2 ? fore : hind);
  });
  for (let i = 0; i < 4; i++) pose.planted[i] = (i < 2 ? fore : hind) <= 0;
}

/** Folds each leg as much more as brings its hoof out of the ground: between two poses joints go in straight lines, and take it under. */
function foldOut(legs: QuadLegs, pose: QuadPose): QuadPose {
  for (let i = 0; i < 4; i++) {
    if (quadFoot(legs, pose, i, spot)[1] < -1e-7) {
      const from = pose.lower[i]!;
      let [low, high] = [0, 1.6];
      for (let k = 0; k < 14; k++) {
        const mid = (low + high) / 2;
        pose.lower[i] = from - legs[i]!.bend * mid;
        if (quadFoot(legs, pose, i, spot)[1] < 0) low = mid;
        else high = mid;
      }
      pose.lower[i] = from - legs[i]!.bend * high;
    }
    quadFoot(legs, pose, i, pose.feet[i]);
  }
  return pose;
}

/**
 * Down (`down` 0 on its feet to 1 lying) through the forelegs' knees, the hind legs after, and up the same way back,
 * the hind first: over whatever pose it stood in. `breath` is its breath (cycles), `side` the side its hind legs lie to.
 */
export function stockDown(
  art: AnimalArt,
  from: QuadPose,
  down: number,
  breath: number,
  out: QuadPose,
  side: -1 | 0 | 1 = 1,
): QuadPose {
  if (down <= 0.001) return from;
  const { legs } = art.quad!;
  // On its knees, the hind feet where they stood: they do not stir until the hind quarters go down after them.
  quadRest(legs, 'kneel', breath, kneeling);
  upFore(legs, kneeling);
  overFeet(legs, kneeling, from.feet, 1, 0);
  if (down < 0.5) {
    const u = smooth(0, 0.5, down);
    mixQuadPose(from, kneeling, u, out);
    upFore(legs, out);
    overFeet(legs, out, from.feet, smooth(0.25, 0.85, u), 0);
    return foldOut(legs, out);
  }
  const u = smooth(0.5, 1, down);
  mixQuadPose(kneeling, couch(art, breath, side, lying), u, out);
  upFore(legs, out);
  overFeet(legs, out, from.feet, 1, smooth(0.08, 0.7, u));
  return foldOut(legs, out);
}

const tread: { s: StockStep | null; legs: QuadLegs | null; high: number } = { s: null, legs: null, high: 0 };

/**
 * Puts a foot where it is in the world: held while it stands, on its way to where it will be wanted while it swings.
 * Says whether it stands.
 */
function step(i: number, f: [number, number, number], u: number, duty: number): boolean {
  const s = tread.s!;
  if (i === 2) f[1] += tread.high;
  const k = s.footing;
  const at = s.place;
  if (!k || !at) return true;
  const [c, n] = [Math.cos(at.heading), Math.sin(at.heading)];
  const { size } = at;
  // From the world to the beast's own ground, and back.
  const inX = (x: number, z: number): number => ((x - at.x) * c - (z - at.z) * n) / size;
  const inZ = (x: number, z: number): number => ((x - at.x) * n + (z - at.z) * c) / size;
  const put = (x: number, z: number): void => {
    k.x[i] = at.x + (x * c + z * n) * size;
    k.z[i] = at.z + (-x * n + z * c) * size;
  };
  const [turn, ahead] = [s.turn ?? 0, s.ahead ?? s.stride];
  const leg = tread.legs![i]!;
  const rest = restFoot(leg);
  const [aside, along] = [0.36 * leg.pivot[1], 0.6 * leg.pivot[1] + 0.5 * duty * Math.abs(ahead)];
  // The beast's own ground `q` of a cycle on, seen from where it is now.
  const on = (x: number, z: number, q: number): [number, number] => {
    const [cq, sq] = [Math.cos(turn * q), Math.sin(turn * q)];
    return [x * cq + z * sq, -x * sq + z * cq + ahead * q];
  };
  // Where a foot stands that will be under its own hip in `q` of a cycle, and never further out than its leg goes.
  const due = (q: number): [number, number] => {
    const [x, z] = on(rest[0], rest[2], q);
    const over = Math.max(1, Math.hypot((x - rest[0]) / aside, (z - rest[2]) / along));
    return [rest[0] + (x - rest[0]) / over, rest[2] + (z - rest[2]) / over];
  };
  if (!k.known) {
    put(f[0], f[2]);
    k.y[i] = f[1];
    k.down[i] = u < duty;
  }
  const [fx, fz] = [inX(k.x[i]!, k.z[i]!), inZ(k.x[i]!, k.z[i]!)];
  // Set down somewhere else (a pen laid out anew, the clock put on): it steps there with the rest of it.
  const lost =
    Math.hypot(fx - rest[0], fz - rest[2]) >
    0.8 * leg.pivot[1] + 0.6 * Math.abs(ahead) + 0.7 * Math.abs(turn) * Math.hypot(rest[0], rest[2]);
  const stands = u < duty || s.move < 0.12;
  if (lost) {
    const [x, z] = stands ? due(duty / 2 - Math.min(u, duty)) : [f[0], f[2]];
    put(x, z);
    k.down[i] = stands;
    k.haste[i] = 0;
    f[0] = x;
    f[2] = z;
    k.y[i] = f[1];
    return stands;
  }
  const dt = s.dt ?? 0.016;
  const settle = 1 - Math.exp(-dt * 26);
  if (stands) {
    // Turned away from a foot until its leg can hardly hold it: up with it and round, in a beat of its own.
    const far = Math.hypot((fx - rest[0]) / aside, (fz - rest[2]) / along);
    if (k.haste[i]! <= 0 && far > 1.12) k.haste[i] = 1;
    if (k.haste[i]! > 0) {
      const left = Math.max(0, k.haste[i]! - dt / 0.24);
      const [wx, wz] = due(s.move < 0.12 ? 0 : duty / 2 - Math.min(u, duty));
      const go = 1 - left / k.haste[i]!;
      const [x, z] = [mix(fx, wx, go), mix(fz, wz, go)];
      put(x, z);
      f[0] = x;
      f[2] = z;
      f[1] = k.y[i] = 0.13 * leg.pivot[1] * Math.sin(Math.PI * left);
      k.haste[i] = left;
      k.down[i] = left === 0;
      return left === 0;
    }
    k.down[i] = true;
    f[0] = fx;
    f[2] = fz;
    k.y[i]! *= 1 - settle;
    if (i !== 2 || tread.high <= 0) f[1] = k.y[i]!;
    return true;
  }
  k.haste[i] = 0;
  // From where it was picked up (which the ground carries back) to where it will come down (which the ground brings).
  const back = (s.pace ?? 0) < 0;
  const w = back ? (1 - u) / (1 - duty) : (u - duty) / (1 - duty);
  k.down[i] = false;
  const way = back ? -1 : 1;
  const [lx, lz] = on(...due((way * duty) / 2), way * (1 - duty) * (1 - w));
  const e = smooth(0, 1, w);
  // (Each frame a share of what is left of the way, so a turn or a change of pace on the way bends its path and never jumps it.)
  const was = smooth(0, 1, Math.max(0, w - Math.max(1e-4, last(s))));
  const go = clamp((e - was) / Math.max(1e-6, 1 - was), 0, 1);
  const [x, z] = [mix(fx, lx, go), mix(fz, lz, go)];
  put(x, z);
  f[0] = x;
  f[2] = z;
  k.y[i]! += (f[1] - k.y[i]!) * Math.min(1, settle * 1.6);
  f[1] = k.y[i]!;
  return false;
}

/** The share of a swing a frame is, from how fast it goes. */
const last = (s: StockStep): number => {
  const g = stockGait(s.kind, s.gait);
  return (Math.abs(s.pace ?? 0) * (s.dt ?? 0.016)) / (1 - g.duty[0]);
};

// ------------------------------------------------------------------------------------------------ the neck, the ears, the tail

/** What a beast is about, each eased from 0 to 1 by the caller. */
export interface StockMood {
  graze: number;
  look: number;
  /** Lying down, and asleep. */
  rest: number;
  sleep: number;
  /** A young one at its mother's side; two rams, heads down, and at the blow; up at a hedge; at the rubbing rail. */
  feed: number;
  brace: number;
  blow: number;
  rear: number;
  rub: number;
  /** How much it goes, how much of that is faster than a walk, and where in its step it is. */
  move: number;
  run: number;
  phase: number;
}

export const newStockMood = (): StockMood => ({
  graze: 0,
  look: 0,
  rest: 0,
  sleep: 0,
  feed: 0,
  brace: 0,
  blow: 0,
  rear: 0,
  rub: 0,
  move: 0,
  run: 0,
  phase: 0,
});

/** How it holds what is not its legs (rad and tiles, over what the gait gives). */
export interface StockLook {
  /** The neck's pitch at its root and the head's on the poll (+ down), and the way both are turned (+ to its left). */
  neck: number;
  poll: number;
  yaw: number;
  /** The jaw's drop and an ear's flick (tiles; the ear's sign says which, + the left). */
  jaw: number;
  ear: number;
  /** The tail at its root, aside (+ to its left) and up; and along it, aside and up. */
  swing: number;
  lift: number;
  sweep: number;
  curl: number;
  /** The ribs, -1 to 1. */
  breath: number;
  /** Which map it wears, if its hide is pied. */
  map: number;
}

export const newStockLook = (): StockLook => ({
  neck: 0,
  poll: 0,
  yaw: 0,
  jaw: 0,
  ear: 0,
  swing: 0,
  lift: 0,
  sweep: 0,
  curl: 0,
  breath: 0,
  map: 0,
});

/**
 * How each holds its head when it is about nothing (rad), how far an ear goes (tiles), how a tail swishes (rad, and every
 * how many seconds), and how far its forehand comes down with its head at the grass (rad: the long-legged stoop to it).
 */
interface Manner {
  neck: number;
  poll: number;
  ear: number;
  swish: number;
  every: number;
  stoop: number;
}
const MANNER: Record<StockKind, Manner> = {
  calf: { neck: 0.02, poll: 0.04, ear: 0.024, swish: 0.7, every: 8, stoop: 0.12 },
  cow: { neck: 0.06, poll: 0.06, ear: 0.028, swish: 0.62, every: 7, stoop: 0.035 },
  goat: { neck: 0, poll: 0.04, ear: 0.015, swish: 0.5, every: 6, stoop: 0.1 },
  kid: { neck: 0, poll: 0.03, ear: 0.012, swish: 0.6, every: 4, stoop: 0.1 },
  lamb: { neck: 0, poll: 0.03, ear: 0.016, swish: 0.7, every: 5, stoop: 0.1 },
  pig: { neck: 0.06, poll: 0, ear: 0.014, swish: 0.8, every: 5, stoop: 0.02 },
  piglet: { neck: 0.05, poll: 0, ear: 0.009, swish: 0.8, every: 3, stoop: 0.02 },
  pony: { neck: 0.05, poll: 0.03, ear: 0.016, swish: 0.55, every: 9, stoop: 0.05 },
  sheep: { neck: 0.03, poll: 0.05, ear: 0.017, swish: 0.35, every: 9, stoop: 0.045 },
};

/** Whether something that comes every so often is on now: seconds into it, or -1. */
const since = (clock: number, seed: number, every: number, long: number): number => {
  const t = frac((clock + seed * 3.71) / every) * every;
  return t < long ? t : -1;
};
/** A tail thrown at a fly, and what follows of it. */
const swish = (t: number): number =>
  t <= 0 ? 0 : Math.exp(-2.1 * t) * Math.sin(8.4 * t) * Math.min(1, t * 5);

/** Neck, jaw, ears, tail and ribs for what a beast is about. */
export function stockLook(
  art: AnimalArt,
  kind: StockKind,
  m: Readonly<StockMood>,
  clock: number,
  seed: number,
  out: StockLook,
): StockLook {
  const own = MANNER[kind];
  const to = (k: number, neck: number, poll: number): void => {
    out.neck = mix(out.neck, neck, k);
    out.poll = mix(out.poll, poll, k);
  };
  out.neck = own.neck + 0.02 * Math.sin(clock * 0.5 + seed);
  out.poll = own.poll;
  out.yaw = 0.05 * Math.sin(clock * 0.23 + seed * 2) * (1 - m.move);
  // Up, and round: slowly, for there is no hurry.
  to(m.look, -0.2 + 0.05 * Math.sin(clock * 0.8 + seed), -0.05);
  out.yaw += m.look * 0.46 * Math.sin(clock * 0.6 + seed);
  to(m.run * 0.8, own.neck - 0.12, own.poll + 0.05);
  // Lying: the head level, turning now and then; asleep, round against its flank or the chin on the ground.
  const aside = seed % 2 ? 1 : -1;
  to(m.rest, 0.08, 0.14);
  out.yaw += m.rest * (1 - m.sleep) * 0.42 * Math.sin(clock * 0.085 + seed);
  if (m.sleep > 0) {
    const round = seed % 3 !== 0;
    // (The chin laid on the ground, or the nose on its own flank.)
    const [root, poll] = round || !art.chin ? [0.5, 0.3] : art.chin;
    to(m.sleep * m.rest, root, poll);
    out.yaw += m.sleep * m.rest * aside * (round ? 1.25 : 0.12);
  }
  // At the grass: a sweep from side to side, a tug at each mouthful, and now and then up a little to chew.
  const up = since(clock, seed + 2, 10.5 + (seed % 4), 2.6);
  const chewing = up < 0 ? 0 : smooth(0, 0.5, up) * (1 - smooth(2, 2.6, up));
  const tug = Math.max(0, Math.sin(TAU * 0.7 * clock + seed)) ** 4 * (1 - chewing);
  to(
    m.graze,
    (art.graze ?? 0.8) - 0.05 * tug - 0.3 * chewing,
    (art.grazePoll ?? 0) + 0.06 * tug + 0.14 * chewing,
  );
  out.yaw +=
    m.graze *
    (0.2 * Math.sin(clock * 0.33 + seed) + 0.05 * Math.sin(clock * 1.7 + seed * 3)) *
    (1 - 0.5 * chewing);
  const bunt = Math.max(0, Math.sin(clock * 6 + seed));
  to(m.feed, -0.3 + 0.1 * bunt, -0.42);
  to(m.brace, 0.62, 0.6);
  to(m.blow, 0.42, 0.5);
  to(m.rear, 0.16, 0.24);
  to(m.rub, 0.1, 0.12);
  out.yaw += m.rub * 0.55 * Math.sin(clock * 2.6 + seed);
  // As it walks the neck goes from side to side over the forefoot it stands on.
  const pace = TAU * m.phase;
  out.yaw += 0.05 * m.move * (1 - m.run) * Math.sin(pace - 0.6);
  // A shake of the head now and then.
  const s = since(clock, seed, 37 + (seed % 11), 0.8);
  if (s >= 0 || m.blow > 0.1)
    out.yaw += Math.sin((s >= 0 ? s : clock) * 26) * 0.17 * (s >= 0 ? 1 - s / 0.8 : m.blow);

  // The jaw: in time at the grass; round and round on the cud, with a stop to swallow and send for more.
  const cud = m.rest * (1 - m.sleep) * (since(clock, seed + 9, 26, 22) >= 0 ? 1 : 0);
  const work = Math.max(
    m.graze * (0.8 + 0.2 * chewing),
    kind === 'pig' || kind === 'piglet' ? 0 : cud,
    0.6 * m.feed,
  );
  out.jaw = (art.jaw ?? 0.004) * work * Math.sin(TAU * mix(1.05, 1.4, m.graze) * clock + seed);
  // An ear at a fly, twice, and then the other one. A pig's go as it goes.
  const beat = 2.7 + (seed % 5) * 0.55;
  const e = since(clock, seed * 1.3, beat, 0.42);
  const which = Math.sin(Math.floor((clock + seed * 1.3 * 3.71) / beat) * 12.9898 + seed) > 0 ? 1 : -1;
  out.ear = e < 0 ? 0 : which * own.ear * Math.abs(Math.sin((TAU * e) / 0.42));
  if (kind === 'pig' || kind === 'piglet')
    out.ear += own.ear * 0.75 * m.move * Math.sin(2 * pace) * (1 - 0.3 * m.run);

  // The tail: at the flies, the tip after the root; with the hips as it walks; up when it runs.
  const every = own.every + (seed % 5);
  const t = since(clock, seed + 5, every, 3);
  const awake = 1 - 0.8 * m.sleep;
  out.swing = own.swish * awake * swish(t) + 0.03 * Math.sin(clock * 1.1 + seed);
  out.sweep = own.swish * 1.9 * awake * swish(t - 0.13);
  out.lift = 0.02 + 0.12 * awake * Math.max(0, swish(t));
  out.curl = 0;
  out.swing += 0.1 * m.move * Math.cos(pace - 2.6);
  out.sweep += 0.3 * m.move * Math.cos(pace - 3.4);
  const high =
    kind === 'calf' ? 1.5 : kind === 'lamb' ? 0.7 : kind === 'pony' ? 0.34 : kind === 'cow' ? 0.4 : 0.2;
  out.lift += high * m.run;
  out.curl += (kind === 'pony' ? 0.25 : 0.5) * m.run * (0.7 + 0.3 * Math.sin(pace));
  if (m.feed > 0) {
    // A lamb's goes like a bell while it feeds.
    const bell = clock * 21 + seed;
    out.swing += m.feed * 0.5 * Math.sin(bell);
    out.sweep += m.feed * 0.85 * Math.sin(bell - 1);
    out.lift += 0.35 * m.feed;
  }
  if (kind === 'goat' || kind === 'kid' || kind === 'sheep') {
    // (Short ones quiver.)
    const q = since(clock, seed + 5, every, 0.9);
    if (q >= 0) out.swing += own.swish * Math.sin(q * 24) * (1 - q / 0.9);
  }
  // Lying, it lies along the ground.
  out.lift = mix(out.lift, 0.1, m.rest);
  out.sweep = mix(out.sweep, aside * 0.7 + 0.3 * out.sweep, m.rest);
  out.breath = Math.sin(TAU * clock * mix(0.27, 0.62, m.run) + seed);
  return out;
}

// ------------------------------------------------------------------------------------------------ all of it posed

export interface StockMatrices extends QuadMatrices {
  tail: Matrix4;
  whip: Flex;
}
export const newStockMatrices = (): StockMatrices => ({
  ...newQuadMatrices(),
  tail: new Matrix4(),
  whip: newFlex(),
});

const mA = new Matrix4();
const mB = new Matrix4();

/** The matrices and bends of every part of a beast in a pose, with its head, tail and ribs as `look` has them. */
export function poseFarmBeast(
  art: AnimalArt,
  pose: QuadPose,
  look: Readonly<StockLook>,
  base: Matrix4,
  out: StockMatrices,
): StockMatrices {
  const { legs, limbs } = art.quad!;
  // (The head is held against the body's own tip, as it goes down on its knees and gets up.)
  const level = pose.pitch * 0.85 + Math.max(0, pose.pitch - 0.1) * 1.2;
  poseQuad(legs, limbs, pose, base, out, art.neck, look.neck - level, look.yaw, art.poll, look.poll);
  if (art.poll?.run) {
    const { f, at } = out.bend.head;
    setNeck(out.bend.head, at[0], at[1], at[2], f[0], f[1], f[2], look.jaw, look.ear);
  }
  const c = quadCenter(legs);
  if (look.breath)
    out.body
      .multiply(mA.makeTranslation(c[0], c[1], c[2]))
      .multiply(mB.makeScale(1 + 0.012 * look.breath, 1 + 0.004 * look.breath, 1))
      .multiply(mA.makeTranslation(-c[0], -c[1], -c[2]));
  if (art.pied) wearMap(out, hideMap(look.map, art.pied.breed, art.pied.young));
  if (art.tail && art.tailRoot) {
    const w = art.tailWhip;
    // (Aside is one way for a tail that hangs and the other for one that stands.)
    const way = w && Math.sin(w.way) > 0 ? -1 : 1;
    poseTail(out.body, art.tailRoot, -way * look.swing, look.lift, out.tail, pose.flex);
    if (w)
      setWhip(out.whip, art.tailRoot[1], art.tailRoot[2], w.length, w.way, look.curl, 0, way * look.sweep);
  }
  return out;
}
