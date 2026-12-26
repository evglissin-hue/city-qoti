// How a resident moves, as plain sums (docs/spec/17-presentation.md, "How people move"). The
// agents layer keeps one `GaitState` a figure and asks this module each frame; the gallery's motion
// page asks the same functions, so what it shows is what the valley does. Nothing here touches the
// sim: it is all drawing, from the drawn position and the local clock.
//
// - `followStep`: the drawn position eases after the sim's, never more than `FOLLOW_MAX` behind, so
//   setting off and arriving are not a jump in speed.
// - `gaitStep`: the walk's share (it eases in and out with the drawn speed), the phase from the
//   ground covered (by the legs' own stride, `walkCycle` in @qoti/art, so a foot on the ground stays
//   put), the stride for the speed (a faster walk takes longer steps and at last runs), the body's
//   ride on the standing leg, the turn (the head first, the body after, a roll into it), and, once
//   the figure stands, its weight on one leg and the small acts of standing about.
// - `gaitTraits`: a gait each, from who they are: a way of walking for life (ways.ts in @qoti/art) and how they carry
//   their arms (`mannerAt`: behind the back, in the pockets, folded, clasped, or as most are most of the time, free).
import {
  BOW_HIPS,
  DANCE,
  GREET,
  MANNER,
  MOTION,
  SEATED,
  SEATED_LOW,
  SLEEP,
  SLEEP_LEAN,
  STAND,
  STAND_HIP,
  taskBody,
  TURN_HIPS,
  walkBody,
  walkCycle,
  walkHips,
  walkLegs,
  WAY,
  WORK_LEAN,
  workLean,
  WAYS,
  type Gait,
  type Manner,
  type Seated,
  type StandAct,
  type WalkBody,
  type WalkLegs,
  type Way,
} from '@qoti/art';
import { AgentAnim } from '@qoti/sim';
import { hash2 } from './coords';

const TAU = Math.PI * 2;

/** The drawn position trails the sim's by at most this (tiles). */
export const FOLLOW_MAX = 0.1;
/** The follow's own pace (1/s): how briskly the drawn figure closes on a target at rest. */
const FOLLOW_RATE = 12;
/** Seconds for the walk to come in as a figure sets off, and to ease out as it stops. */
export const WALK_IN = 0.25;
export const WALK_OUT = 0.35;
/** Below this many cycles a second the steps get shorter instead of slower (a shuffle to a stop). */
const SLOW_CADENCE = 1.6;
/** Above this many cycles a second the stride starts to lengthen instead; a walk at that pace and more. */
const WALK_CADENCE = 2.3;
/** How many times that pace brings the longest stride, and how much longer it is (a stride offset). */
const GEAR_TOP = 2.7;
const GEAR_MAX = 0.55;
/** The stride of the sim's run (raiders, the Watch turning out): a full run whatever the speed. */
const RUN_STRIDE = 0.75;
/** The last step of a stopping walk is taken no quicker than this (radians of the cycle a second). */
const LAND_PACE = 15;
/** The walk's share never counts as less than this when distance turns into phase (a shuffle has an end). */
const LIVE_FLOOR = 0.22;
/** The stride every staged walk counts its phase by (tiles a cycle, `STRIDE` in the pose providers). */
export const STAGED_STRIDE = 0.36;
/**
 * How far above its origin a seated figure's seat is (figure units): the underside of its thighs
 * when they are level (the hips at 0.138 less half a thigh). A seated figure's origin is put this
 * far, times its height scale, below the top of what it sits on; its shins hang from there, and on
 * a bench of the game's height an adult's soles come to rest a little above the ground.
 */
export const SEAT_DROP = 0.125;
/** A seat lower than this over the ground (tiles) is sat on with the knees up (`SIT_GROUND`), not the shins hanging. */
export const SEAT_LOW = 0.06;
/** Seconds standing before the first small act. */
export const ACT_AFTER = 2;
/** Two neighbors never start an act within this many seconds of each other. */
export const ACT_APART = 1;
/** The head turns at most this far on the neck for a look ahead (radians), and by this share of the turn to come. */
const HEAD_MAX = 0.62;
const HEAD_LEAD = 0.85;
/** How much of a walker's facing is the way it travels (the rest is where the sim is heading). */
const TRAVEL_FACE = 0.85;
/**
 * A turn on the spot of more than this (radians) is gone round in steps: how far into the walk they are, its stride
 * (hardly any), and how many cycles of it a second.
 */
const SPOT_FROM = 0.4;
const SPOT_LIVE = 0.45;
const SPOT_STRIDE = -0.8;
const SPOT_CADENCE = 1.7;
/** How briskly somebody who is told how to face (in a scene, on a seat, at work) comes round to it (1/s). */
const TOLD_TURN = 16;
/** The body's roll into a turn: radians a radian a second of turning, and its limit. */
const TURN_ROLL = 0.035;
const TURN_ROLL_MAX = 0.11;
/** The lean's spring: its rate (a second), the longest step it is integrated by, and the furthest a body leans. */
const LEAN_RATE = 13;
const LEAN_STEP = 1 / 60;
const LEAN_MAX = 0.6;

export type Stage = 'child' | 'young' | 'adult' | 'elder';

/** Who somebody is, as far as their walk and their hands go: what the look knows (`ResidentLook`), all of it optional. */
export interface Person {
  woman?: boolean;
  build?: 'slight' | 'middling' | 'stout';
  /** What they wear: a skirt or an apron to fold one's hands on, and trousers with pockets in them. */
  skirt?: boolean;
  apron?: boolean;
}

/** Ways of carrying the arms with the share of the time each is taken up; the rest of it the arms are free. */
export type Carriage = readonly (readonly [manner: Manner, share: number])[];

/** A gait each: what who somebody is gives their walk and their standing about, for life. */
export interface GaitTraits {
  /** The way they walk (ways.ts), the rig's part of it. */
  way: Way;
  /** The stride offset (`Gait.stride`): longer or shorter steps than the legs' plain walk. */
  stride: number;
  /** The free arms' swing offset (`Gait.arms`), in eighths. */
  arms: number;
  /** -1 stooped to 1 tall (`Gait.posture`). */
  posture: number;
  /** How springy the step is: the squash and stretch on each footfall (0 none to 1 a child's bounce). */
  bounce: number;
  /** The drop of the hips to the swinging side with each step (radians): the way's own, which the rig knows too. */
  sway: number;
  /** A forward lean carried all the time (radians; elders and the weary). */
  lean: number;
  /** The pelvis's turn with each step (radians): the way's own. */
  twist: number;
  /** The knees' bend all through the step (radians): the way's own. */
  bend: number;
  /** A child: a skip now and then. */
  skips: boolean;
  /** How restless they are standing: acts come this many times as often. */
  fidget: number;
  /** How they carry their arms on a walk, standing about, and listening to somebody, when both hands are free. */
  walks: Carriage;
  stands: Carriage;
  listens: Carriage;
}

function spread(id: number, salt: number, lo: number, hi: number): number {
  return lo + (hi - lo) * hash2(id, salt, 911);
}

/** What each way of walking is to the client: the stride, the arms, the carriage, the spring, the lean, the restlessness. */
const GAITS: Readonly<
  Record<
    Way,
    readonly [stride: number, arms: number, posture: number, bounce: number, lean: number, fidget: number]
  >
> = {
  [WAY.plain]: [0.03, 0, 0.12, 0.4, 0.01, 1],
  [WAY.brisk]: [0.15, 0.25, 0.2, 0.45, 0.04, 1.15],
  [WAY.stroller]: [0.13, 0, 0.05, 0.35, -0.015, 0.9],
  [WAY.plodder]: [-0.03, -0.25, -0.1, 0.25, 0.02, 0.75],
  [WAY.light]: [0.05, 0.125, 0.4, 0.75, 0, 1.25],
  [WAY.roller]: [0, 0, 0.1, 0.4, 0, 0.9],
  [WAY.prim]: [-0.1, -0.25, 0.6, 0.3, -0.01, 0.8],
  [WAY.swagger]: [0.09, 0.375, 0.55, 0.5, -0.025, 1.1],
  [WAY.old]: [-0.17, -0.25, -0.55, 0.15, 0.03, 0.7],
  [WAY.child]: [0.05, 0.25, 0.3, 0.94, 0.015, 1.5],
};

/** One of a list by its weights, at `r` through them (0 to 1). */
function pick<T>(r: number, list: readonly (readonly [T, number])[]): T {
  let total = 0;
  for (const [, w] of list) total += w;
  let at = r * total;
  for (const [v, w] of list) {
    at -= w;
    if (at < 0) return v;
  }
  return list[list.length - 1]![0];
}

/**
 * The way a grown-up walks: by their own temper (the id's hash) among those that go with their build, and with the pace
 * they are drawn at (`strollOf` in pace.ts rolls the same dice): whoever is quick is brisk, whoever is slow strolls.
 */
function wayOf(id: number, stage: Stage, who: Readonly<Person>): Way {
  const quick = hash2(id, 61, 1201);
  const { woman = hash2(id, 73, 911) < 0.5, build = 'middling' } = who;
  const stout = build === 'stout';
  const slight = build === 'slight';
  const young = stage === 'young';
  return pick(hash2(id, 71, 911), [
    [WAY.plain, 0.7],
    [WAY.brisk, quick > 0.58 ? 2.6 : 0.15],
    [WAY.stroller, quick < 0.42 ? 2.6 : 0.2],
    [WAY.plodder, (woman ? 0.35 : 1) * (stout ? 2.4 : slight ? 0.3 : 1) * (young ? 0.4 : 1)],
    [WAY.light, (slight ? 1.7 : stout ? 0.3 : 1) * (woman ? 1.2 : 0.8) * (young ? 1.7 : 0.8)],
    [WAY.roller, stout ? 2 : slight ? 0.15 : 0.6],
    [WAY.prim, (woman ? 1.6 : 0.45) * (stout ? 0.6 : 1) * (young ? 0.5 : 1)],
    [WAY.swagger, (woman ? 0.25 : 1) * (young ? 1.8 : 0.9) * (slight ? 0.6 : 1)],
  ]);
}

/** How somebody's arms are when they are nobody else's business, by who they are (`GaitTraits.walks` and the others). */
function carriages(
  id: number,
  stage: Stage,
  way: Way,
  who: Readonly<Person>,
): Pick<GaitTraits, 'walks' | 'stands' | 'listens'> {
  // A small child's arms are always up to something.
  if (stage === 'child') return { walks: [], stands: [], listens: [] };
  const { woman = hash2(id, 73, 911) < 0.5, skirt = false, apron = false } = who;
  const thinks = hash2(id, 79, 911) < 0.16;
  const elder = stage === 'elder';
  const pockets = !skirt && !woman;
  const lap = skirt || apron;
  // Which hand goes into a pocket or onto a hip on its own is theirs for life.
  const left = hash2(id, 83, 911) < 0.4;
  const pocket = left ? MANNER.pocketL : MANNER.pocketR;
  const hip = left ? MANNER.hipL : MANNER.hipR;
  // Whoever walks briskly or swaggers needs the arms for it.
  const busy = way === WAY.brisk ? 0.15 : way === WAY.swagger ? 0.4 : way === WAY.stroller ? 1.5 : 1;
  const behind = elder ? (woman ? 0.2 : 0.42) : thinks ? 0.36 : woman ? 0.03 : 0.06;
  return {
    walks: [
      [MANNER.behind, behind * Math.max(0.5, busy)],
      ...(pockets
        ? ([
            [MANNER.pockets, 0.12 * busy],
            [pocket, 0.14 * busy],
          ] as const)
        : []),
      ...(lap ? ([[MANNER.clasped, 0.13 * Math.min(1, busy)]] as const) : []),
    ],
    stands: [
      [MANNER.behind, behind * 0.8],
      ...(pockets
        ? ([
            [MANNER.pockets, 0.13],
            [pocket, 0.13],
          ] as const)
        : []),
      ...(lap ? ([[MANNER.clasped, 0.26]] as const) : []),
      [MANNER.folded, 0.09],
      [hip, woman ? 0.1 : 0.06],
    ],
    listens: [
      [MANNER.behind, behind * 0.6],
      ...(pockets
        ? ([
            [MANNER.pockets, 0.1],
            [pocket, 0.1],
          ] as const)
        : []),
      ...(lap ? ([[MANNER.clasped, 0.24]] as const) : []),
      [MANNER.folded, 0.27],
      [hip, 0.1],
    ],
  };
}

/**
 * The gait of resident `id` at a stage of life: a way of walking they have for life (`wayOf`), a person's own small
 * differences on it, and how they carry their arms. Children are quick (their legs are short, so the
 * same ground takes more steps), bouncy and skip now and then; the young are more upright; age
 * makes of anyone's walk an old one's, shorter, stooped and careful, and leaves the rest of it: a brisk old man is still
 * the brisker one. `who` is what their look says of them; without it their hash does.
 */
export function gaitTraits(id: number, stage: Stage, who: Readonly<Person> = {}): GaitTraits {
  const grown = wayOf(id, stage === 'elder' ? 'adult' : stage, who);
  const way: Way = stage === 'child' ? WAY.child : stage === 'elder' ? WAY.old : grown;
  const g = GAITS[stage === 'child' ? WAY.child : grown];
  const t: GaitTraits = {
    way,
    stride: g[0] + spread(id, 1, -0.045, 0.045),
    arms: g[1] + Math.round(spread(id, 2, -1.49, 1.49)) / 8,
    posture: g[2] + spread(id, 3, -0.22, 0.22),
    bounce: Math.max(0.1, g[3] + spread(id, 4, -0.1, 0.1)),
    sway: WAYS[way].hips[1],
    lean: g[4] + spread(id, 6, -0.012, 0.012),
    twist: WAYS[way].hips[0],
    bend: WAYS[way].bend,
    skips: stage === 'child',
    fidget: g[5] * spread(id, 8, 0.8, 1.2),
    ...carriages(id, stage, way, who),
  };
  if (stage === 'child') t.bounce = Math.min(1, Math.max(0.86, t.bounce));
  else if (stage === 'young') t.posture += 0.12;
  else if (stage === 'elder') {
    t.stride -= 0.15;
    t.arms -= 0.125;
    t.posture = Math.min(-0.38, t.posture - 0.75);
    t.bounce *= 0.4;
    t.lean = Math.max(0.02, t.lean + 0.025);
    t.fidget *= 0.7;
  }
  t.arms = Math.min(0.5, Math.max(-0.5, t.arms));
  t.posture = Math.min(1, Math.max(-1, t.posture));
  return t;
}

/** A plain gait for figures with no resident behind them (tests, the gallery's default). */
export const TRAITS_PLAIN: Readonly<GaitTraits> = Object.freeze({
  way: WAY.plain,
  stride: 0,
  arms: 0,
  posture: 0,
  bounce: 0.4,
  sway: WAYS[WAY.plain].hips[1],
  lean: 0,
  twist: WAYS[WAY.plain].hips[0],
  bend: WAYS[WAY.plain].bend,
  skips: false,
  fidget: 1,
  walks: [],
  stands: [],
  listens: [],
});

/** How long a way of carrying the arms is kept before the next is thought of (seconds, by the id), and how long it takes to come and to go. */
const CARRIED_FOR = [9, 19] as const;
const MANNER_IN = 0.6;
const MANNER_OUT = 0.45;
/** A greeting on the walk: seconds for the hand to come up (and to go down), and how much of a wave has gone by when it does. */
const RAISE = 0.32;
const WAVE_UNTIL = 0.76;

/**
 * How somebody carries their arms at a moment, when both hands are their own: one of `ways` for a while of their own
 * length, or (most often) free; never the same one twice running, so nobody holds one for ever.
 */
export function mannerAt(id: number, clock: number, ways: Carriage): Manner {
  if (ways.length === 0) return MANNER.free;
  // (Somebody told to carry them one way all the time does: a page of pictures.)
  if (ways[0]![1] >= 1) return ways[0]![0];
  const length = CARRIED_FOR[0] + (CARRIED_FOR[1] - CARRIED_FOR[0]) * hash2(id, 89, 911);
  const slot = Math.floor(clock / length + hash2(id, 97, 911) * 31);
  const at = (n: number): Manner => {
    let r = hash2(id, n, 953);
    for (const [m, share] of ways) {
      if (r < share) return m;
      r -= share;
    }
    return MANNER.free;
  };
  const now = at(slot);
  return now !== MANNER.free && at(slot - 1) === now && slot % 2 === 0 ? MANNER.free : now;
}

/** The hand a way of carrying them keeps: 1 the left, -1 the right, 0 neither or both (`pockets` and the rest are both). */
export function mannerHand(m: Manner): 1 | -1 | 0 {
  return m === MANNER.pocketL || m === MANNER.hipL ? 1 : m === MANNER.pocketR || m === MANNER.hipR ? -1 : 0;
}

/**
 * How somebody sits, for life in the main and by what they wear (`SEATED`, `SEATED_LOW` in @qoti/art, the phase of
 * `MOTION.sit`): a skirt folds its legs to one side, a child swings its feet. `stay` is a number for the sitting itself
 * (the place, the day), by which a person now and then sits some other way than theirs.
 */
export function seatedAs(id: number, stage: Stage, who: Readonly<Person>, low: boolean, stay = 0): Seated {
  const r = hash2(id, 101 + (hash2(id, stay, 103) < 0.3 ? Math.floor(stay) % 97 : 0), 911);
  const skirt = who.skirt === true;
  if (low) {
    if (skirt) return r < 0.5 ? SEATED_LOW.side : SEATED_LOW.left;
    if (stage === 'elder') return r < 0.6 ? SEATED_LOW.out : SEATED_LOW.knees;
    if (stage === 'child') return r < 0.5 ? SEATED_LOW.crossed : r < 0.75 ? SEATED_LOW.out : SEATED_LOW.knees;
    return r < 0.32
      ? SEATED_LOW.knees
      : r < 0.62
        ? SEATED_LOW.out
        : r < 0.94
          ? SEATED_LOW.crossed
          : SEATED_LOW.side;
  }
  if (stage === 'child') return SEATED.swing;
  if (skirt) return r < 0.5 ? SEATED.ankles : r < 0.78 ? SEATED.plain : SEATED.back;
  return r < 0.28 ? SEATED.back : r < 0.54 ? SEATED.elbows : r < 0.72 ? SEATED.ankles : SEATED.plain;
}

/**
 * A motion that is not the gait's (work, a task, a seat, a dance), as a figure is drawn in it: gone into by way of an
 * ordinary stand and come out of by the same (`Gait.damp` says to the rig how far there is to go), so nobody is one thing
 * in one picture and another in the next.
 */
export interface Posed {
  /** The motion and its kind in one number; -1 for none. */
  key: number;
  motion: number;
  kind: number;
  phase: number;
  /** The sim's bounce (`poseBody`), how far off the ground a scene has it (tiles), and the lean a scene gives it. */
  hop: 0 | 1 | 2;
  lift: number;
  lean: number | undefined;
  /** 0 standing beside it to 1 in it. */
  level: number;
}

export const newPosed = (): Posed => ({
  key: -1,
  motion: 0,
  kind: 0,
  phase: 0,
  hop: 0,
  lift: 0,
  lean: undefined,
  level: 0,
});

/**
 * Seconds to go into a pose, and to come out of it: whoever is off again does not wait long for it. Down onto a seat and up
 * from it takes longer, and to lie down longer still.
 */
export const POSE_IN = 0.4;
export const POSE_OUT = 0.2;
const DOWN: Readonly<Record<number, readonly [into: number, out: number]>> = {
  [MOTION.sit]: [0.75, 0.4],
  [MOTION.sleep]: [1.3, 0.6],
};

/**
 * One frame on toward the pose `key` (-1: none, the gait's own), out of the one it is in first. True when `p` is that pose
 * already, to be told where it stands (its phase, its lift). `snap` puts the figure in it at once (first seen).
 */
export function poseStep(p: Posed, key: number, dt: number, snap = false): boolean {
  if (snap) {
    p.key = key;
    p.level = key < 0 ? 0 : 1;
  } else {
    const [into, out] = DOWN[p.motion] ?? [POSE_IN, POSE_OUT];
    if (p.key !== key) {
      p.level = p.key < 0 ? 0 : Math.max(0, p.level - dt / out);
      if (p.level === 0) p.key = key;
    } else if (key >= 0) p.level = Math.min(1, p.level + dt / into);
  }
  return p.key === key;
}

/** How far into its pose a figure is drawn, eased. */
export function intoPose(p: Readonly<Posed>): number {
  return smoothstep(0, 1, p.level);
}

/** Shortest signed angle from a to b. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

function smoothstep(a: number, b: number, x: number): number {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

/** What the layer keeps for a figure between frames. */
export interface GaitState {
  /** The eased position (tiles): the sim's, followed. */
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** The drawn position last frame, the smoothed drawn velocity and speed (tiles a second). */
  px: number;
  pz: number;
  dvx: number;
  dvz: number;
  speed: number;
  /** The walk's share, 0 standing to 1 a full walk, and the walk's phase (radians). */
  amp: number;
  phase: number;
  /** The stride offset in use (eased) and the forward lean (a spring). */
  stride: number;
  lean: number;
  leanV: number;
  /** The body's facing (radians) and how fast it turns (radians a second); the head's turn on the neck. */
  yaw: number;
  yawV: number;
  head: number;
  /** Seconds stood still, the standing weight (-1 to 1), and when the current act began (the layer's clock). */
  still: number;
  weight: number;
  actFrom: number;
  /** The act slot that was given up to a neighbor (never the current one twice). */
  actSkip: number;
  /** The act it was last drawn in, and how far through it (0 to 1): the arms come down from it before a walk. */
  act: StandAct;
  actU: number;
  /** A glance at the sky is due at this clock time (the weather turned); 0 for none. */
  skyAt: number;
  /** How the arms are carried (`MANNER`) and how far into it they are, 0 to 1. */
  manner: Manner;
  settled: number;
  /** The leg the last walk came to rest on: 1 the left, -1 the right, 0 before any (the id says). */
  stood: 1 | -1 | 0;
  /** Greeting on the walk: how far the hand is up (0 to 1), and what it does there (`GREET`). */
  raised: number;
  greet: number;
  /** How far the arms are round a load (0 to 1). */
  loaded: number;
}

export function newGaitState(x: number, z: number, heading: number): GaitState {
  return {
    x,
    z,
    vx: 0,
    vz: 0,
    px: x,
    pz: z,
    dvx: 0,
    dvz: 0,
    speed: 0,
    amp: 0,
    phase: 0,
    stride: 0,
    lean: 0,
    leanV: 0,
    yaw: heading,
    yawV: 0,
    head: 0,
    still: 0,
    weight: 0,
    actFrom: -1e9,
    actSkip: -1,
    act: STAND.still,
    actU: 0,
    skyAt: 0,
    manner: MANNER.free,
    settled: 0,
    stood: 0,
    raised: 0,
    greet: GREET.wave,
    loaded: 0,
  };
}

/**
 * Eases the figure's position after the sim's (`tx`, `tz`): a critically damped follow that is never
 * more than `FOLLOW_MAX` behind and comes to rest exactly on the target, so nothing drifts. The
 * faster the target moves the tighter the follow, so the lag stays inside the limit without a tug;
 * when the target stops the figure covers the last of it at its own pace, slowing into place.
 * `snap` (a figure first seen, or back from indoors) puts it on the target.
 */
export function followStep(g: GaitState, tx: number, tz: number, dt: number, snap = false): void {
  if (snap || dt <= 0) {
    if (snap) {
      g.x = tx;
      g.z = tz;
      g.vx = 0;
      g.vz = 0;
    }
    return;
  }
  // How fast the target itself moves, from how far the figure is from it and its own speed.
  const cx = g.x - tx;
  const cz = g.z - tz;
  const lag = Math.hypot(cx, cz);
  if (lag > 0.5) {
    // A jump (a catch-up, a door far away): not something to walk after.
    g.x = tx;
    g.z = tz;
    g.vx = 0;
    g.vz = 0;
    return;
  }
  // Tighter the further behind: at the limit the follow is as fast as it needs to hold the lag.
  let rate = FOLLOW_RATE * (1 + 3 * smoothstep(0.5, 1, lag / FOLLOW_MAX));
  // Never past the target: a follow closing faster than its rate can stop would run on by a
  // hand's width and step back. Holding the rate at closing speed over distance is the stop that
  // lands exactly, the speed falling away as the distance does.
  const closing = lag > 1e-9 ? -(g.vx * cx + g.vz * cz) / lag : 0;
  if (closing > rate * lag) rate = closing / lag;
  const k = rate * dt;
  const e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
  const ax = (g.vx + rate * cx) * dt;
  const az = (g.vz + rate * cz) * dt;
  g.vx = (g.vx - rate * ax) * e;
  g.vz = (g.vz - rate * az) * e;
  let nx = tx + (cx + ax) * e;
  let nz = tz + (cz + az) * e;
  const ox = nx - tx;
  const oz = nz - tz;
  const d = Math.hypot(ox, oz);
  if (d > FOLLOW_MAX) {
    // The leash: never further behind than the limit, moving on with the target.
    nx = tx + (ox * FOLLOW_MAX) / d;
    nz = tz + (oz * FOLLOW_MAX) / d;
    g.vx = (nx - g.x) / dt;
    g.vz = (nz - g.z) / dt;
  } else if (d < 1e-4 && Math.abs(g.vx) + Math.abs(g.vz) < 1e-3) {
    nx = tx;
    nz = tz;
    g.vx = 0;
    g.vz = 0;
  }
  g.x = nx;
  g.z = nz;
}

/** How fast somebody steps aside from the way they go (tiles a second at 1x). */
const STEP_ASIDE = 0.55;

/**
 * Where a figure is drawn beside its way (`at`: its lane, how far it hangs back, a partner's side), on toward where it
 * ought to be (`x`, `z`) no faster than a person steps aside: all of that turns with the way it faces, and a turn on the
 * heel, or a hand taken, is no leap of half a tile. Returns how far there still is to go (tiles).
 */
export function stepAside(
  at: { ax: number; az: number },
  x: number,
  z: number,
  dt: number,
  snap = false,
): number {
  const dx = x - at.ax;
  const dz = z - at.az;
  const far = Math.hypot(dx, dz);
  const most = STEP_ASIDE * dt;
  if (snap || far <= most) {
    at.ax = x;
    at.az = z;
    return 0;
  }
  at.ax += (dx * most) / far;
  at.az += (dz * most) / far;
  return far - most;
}

/**
 * The phase a stopping walk comes to rest on: the nearest moment one foot passes the other (a whole
 * multiple of half a turn), so the foot in the air is set down beside the standing one instead of
 * being frozen where it was. A step barely begun is taken back; otherwise the step is finished.
 */
export function landPhase(phase: number): number {
  return Math.ceil((phase - 0.5) / Math.PI) * Math.PI + 0;
}

/** The stride offset a speed asks for on top of a figure's own: none at a walk, longer the faster. */
export function gearStride(speed: number, cycle0: number): number {
  return GEAR_MAX * smoothstep(1, GEAR_TOP, speed / (cycle0 * WALK_CADENCE));
}

/** A staged walk's phase (counted at `STAGED_STRIDE` tiles a cycle) as this figure's legs step it. */
export function stagedPhase(phase: number, scaleZ: number, legs: WalkLegs = walkLegs()): number {
  return (phase * STAGED_STRIDE) / (walkCycle(0, 1, legs) * scaleZ);
}

/** The body's ride on a walk, for the instance matrix. */
export interface WalkPose {
  /** Height over standing (tiles), squash (y) and its widening (x and z). */
  y: number;
  sy: number;
  sxz: number;
  /** Roll over the standing foot and the shoulders' turn against the hips (radians). */
  roll: number;
  twist: number;
}

const BODY: WalkBody = { y: 0, grounded: true };

/**
 * The body through a walk cycle: it rides at the height the standing leg gives it (so that foot stays
 * on the ground), its hips drop to the swinging side and turn with the leg (`walkHips`: the way of walking's own,
 * a beat behind the legs, and the rig takes them back out of the legs and the shoulders), and it
 * gives a touch on each footfall by the gait's bounce. As the walk damps away the hip comes up over the foot that stands
 * (`STAND_HIP`; the rig knows it by the same sum), so a stop ends in a stand and not beside one. `scaleY` is the figure's
 * height scale (tiles a figure unit); `live` the walk's share.
 */
export function walkPose(
  phase: number,
  stride: number,
  live: number,
  traits: Readonly<Pick<GaitTraits, 'bounce' | 'sway' | 'twist' | 'bend'>>,
  scaleY: number,
  legs: WalkLegs = walkLegs(),
  out: WalkPose = { y: 0, sy: 1, sxz: 1, roll: 0, twist: 0 },
): WalkPose {
  const body = walkBody(phase, stride, live, legs, BODY, traits.bend);
  // 1 as one foot passes the other (the body at its highest), 0 with the feet apart.
  const k = Math.cos(phase) * Math.cos(phase);
  const spring = traits.bounce * live;
  out.y = body.y * scaleY;
  out.sy = 1 + (0.024 * k - 0.013) * spring;
  out.sxz = 1 - (0.012 * k - 0.006) * spring;
  HIPS_OF[0] = traits.twist;
  HIPS_OF[1] = traits.sway;
  const hips = walkHips(phase, HIPS_OF, live, HIPS);
  out.roll = hips.roll + restWeight(phase, live) * STAND_HIP.tilt;
  out.twist = hips.turn;
  return out;
}
/** The weight a damped walk has at a phase, as `MOTION.stand` counts it: 1 all of it on the left leg, -1 on the right. */
function restWeight(phase: number, live: number): number {
  return Math.cos(phase) * (1 - live) * (1 - live);
}
const HIPS_OF: [number, number] = [0, 0];
const HIPS = { turn: 0, roll: 0 };

/** An act of standing about and how far through it the figure is. */
export interface ActNow {
  kind: StandAct;
  /** 0 to 1 through the act; 0 with no act. */
  u: number;
  /** The slot it belongs to (one act a slot at most). */
  slot: number;
  /** How long the act takes in all, seconds. */
  seconds: number;
}

/** What a figure may do with its hands and head just now. */
export interface ActOptions {
  /** Its hands are free (no partner's hand, no umbrella, nothing carried). */
  hands: boolean;
  /** It wears a hat. */
  hat: boolean;
  /** How restless (`GaitTraits.fidget`). */
  fidget: number;
  /** A sleepy or unhappy figure only looks about. */
  dull: boolean;
  /** In a chat: nothing of its own (it may still wave to a friend or look up at the weather). */
  busy?: boolean;
}

/** Seconds for the arms to come down from an act as its owner sets off. */
const ACT_DROPS = 0.16;

/** Seconds each act takes. */
const ACT_SECONDS: Record<StandAct, number> = {
  [STAND.still]: 0,
  [STAND.look]: 2.8,
  [STAND.hips]: 5.5,
  [STAND.stretch]: 3.2,
  [STAND.sky]: 2.8,
  [STAND.hat]: 2.2,
  [STAND.wave]: 1.3,
};

/** How long an act takes, seconds. */
export function actSeconds(kind: StandAct): number {
  return ACT_SECONDS[kind];
}

/**
 * The small act a figure standing about is in after `still` seconds on its feet: nothing for the
 * first two seconds, then in each slot of its own length (by its id, so no two figures keep time) one
 * act or none, begun at a moment of the slot's own (by the id and the slot): a look round most
 * often, hands on hips, a stretch, a hand to the hat for those who wear one. A pure sum of the id and
 * the time stood, so it needs nothing kept.
 */
export function actAt(
  id: number,
  still: number,
  opts: Readonly<ActOptions>,
  out: ActNow = { kind: STAND.still, u: 0, slot: -1, seconds: 0 },
): ActNow {
  out.kind = STAND.still;
  out.u = 0;
  out.slot = -1;
  out.seconds = 0;
  if (still < ACT_AFTER || opts.busy) return out;
  const length = (7 + 5 * hash2(id, 31, 911)) / opts.fidget;
  const slot = Math.floor((still - ACT_AFTER) / length);
  const into = still - ACT_AFTER - slot * length;
  out.slot = slot;
  const pick = hash2(id, slot, 907);
  let kind: StandAct;
  if (opts.dull) kind = pick < 0.45 ? STAND.look : STAND.still;
  else if (pick < 0.36) kind = STAND.look;
  else if (pick < 0.46) kind = opts.hands ? STAND.hips : STAND.look;
  else if (pick < 0.57) kind = opts.hands ? STAND.stretch : STAND.still;
  else if (pick < 0.71) kind = opts.hands && opts.hat ? STAND.hat : STAND.look;
  else kind = STAND.still;
  if (kind === STAND.still) return out;
  const takes = Math.min(ACT_SECONDS[kind], length - 0.5);
  const from = hash2(id, slot, 919) * (length - takes);
  if (into < from || into >= from + takes) return out;
  out.kind = kind;
  out.u = (into - from) / takes;
  out.seconds = takes;
  return out;
}

/**
 * The weight of a figure standing at ease after `still` seconds: on the leg its walk came to rest on (`from`; one of
 * its own when it never walked), kept for a while of its own (6 to 14 seconds by the id), then shifted to the other over
 * most of a second, and so on. -1 the right leg to 1 the left.
 */
export function weightAt(id: number, still: number, from: 1 | -1 | 0 = 0): number {
  const first = from !== 0 ? from : hash2(id, 17, 911) < 0.5 ? 1 : -1;
  const span = 6 + 8 * hash2(id, 19, 911);
  const n = Math.floor(still / span);
  const side = n % 2 === 0 ? first : -first;
  if (n === 0) return side;
  // Shift from the other leg over the first 0.9 s of the span.
  return side * (smoothstep(0, 0.9, still - n * span) * 2 - 1);
}

/** What the layer tells the gait about a figure this frame. */
export interface GaitInput {
  id: number;
  /** The drawn position (tiles), before the gait's ride. */
  x: number;
  z: number;
  /** First seen this frame (or back from indoors): no step is counted. */
  fresh: boolean;
  /** The sim has it walking this frame. */
  simMoving: boolean;
  /**
   * The gait is in charge: a free figure walking or standing. False for a staged pose, a seat, a
   * skater, a hop, work: then the walk eases away and the facing is the layer's own.
   */
  free: boolean;
  /**
   * A staged walk (a pose provider walks the figure along its own path): where it is and how it faces
   * are the layer's, and the gait only steps it there, so its feet hold the ground like anyone's.
   */
  led: boolean;
  /** Where the figure means to face (radians) and where the sim says it is heading (the look ahead). */
  heading: number;
  lookHeading: number;
  /** The figure's scale along its height and its depth (tiles a figure unit). */
  scaleY: number;
  scaleZ: number;
  traits: Readonly<GaitTraits>;
  /** Mood and load. */
  unhappy: boolean;
  sleepy: boolean;
  carrying: boolean;
  /** The sim's run. */
  running: boolean;
  /** Whether it may take up a small act while standing, and with what. */
  act: Readonly<ActOptions> | null;
  /** The layer's clock (seconds). */
  clock: number;
  /** When a neighbor near enough to be seen with it last began an act (the layer's clock), or a time long past. */
  neighborAct: number;
  /** A wave to a friend: 0 to 1 through it, or -1 for none (or no hand to do it with). */
  waveU: number;
  /** A greeting a scene has them give on the walk: a hand to the hat or a nod (`GREET`). */
  greets?: number;
  /** Both hands are their own, to carry how they like (nothing held, no partner's hand, no umbrella, no baby). None when left out. */
  hands?: boolean;
  /** In a talk: they have the word, or listen. */
  talk?: 'speaks' | 'listens';
}

/** What the gait gives back. */
export interface GaitFrame {
  /** Walking (the walk's share is above nothing); else standing. */
  walking: boolean;
  /** The walk's phase (radians), for the rig. */
  phase: number;
  /** Walking: a hand is up to a greeting, or on its way there or back (`Gait.raised`), and which it is (`GREET`). */
  greets: boolean;
  greet: number;
  /** A load in the arms, or the arms on their way to it or from it (`Gait.raised` too). */
  loads: boolean;
  /** The rig's gait: the damp, stride, posture, head and arms. Standing, `damp` is the act's progress. */
  gait: Gait;
  /** Standing: the weight and the act. */
  weight: number;
  act: StandAct;
  /** The body: height over the ground (tiles), squash, lean, roll, facing. */
  y: number;
  sy: number;
  sxz: number;
  lean: number;
  roll: number;
  yaw: number;
}

export function newGaitFrame(): GaitFrame {
  return {
    walking: false,
    phase: 0,
    greets: false,
    greet: GREET.wave,
    loads: false,
    gait: {
      damp: 0,
      stride: 0,
      posture: 0,
      head: 0,
      arms: 0,
      way: WAY.plain,
      manner: MANNER.free,
      settled: 0,
      raised: 0,
      from: 0,
    },
    weight: 0,
    act: STAND.still,
    y: 0,
    sy: 1,
    sxz: 1,
    lean: 0,
    roll: 0,
    yaw: 0,
  };
}

const POSE: WalkPose = { y: 0, sy: 1, sxz: 1, roll: 0, twist: 0 };
const ACT: ActNow = { kind: STAND.still, u: 0, slot: -1, seconds: 0 };

/** A critically damped step of `x` toward `target` at `rate` (1/s); returns the new value and speed in `out`. */
function damped(x: number, v: number, target: number, rate: number, dt: number, out: [number, number]): void {
  const k = rate * dt;
  const e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
  const c = x - target;
  const a = (v + rate * c) * dt;
  out[1] = (v - rate * a) * e;
  out[0] = target + (c + a) * e;
}
const PAIR: [number, number] = [0, 0];

/**
 * One frame of a figure's gait: reads the drawn position, moves the state on by `dt` seconds and
 * fills `out` (see the file's head). The layer draws a free figure by `out`; for one that is not
 * free it still calls this, so the walk eases away and the state is ready when the figure is its
 * own again.
 */
export function gaitStep(
  g: GaitState,
  i: Readonly<GaitInput>,
  dt: number,
  out: GaitFrame,
  legs: WalkLegs = walkLegs(),
): GaitFrame {
  const t = i.traits;
  const step = Math.min(dt, 0.1);
  // The drawn speed, from the ground covered since last frame.
  const dx = i.x - g.px;
  const dz = i.z - g.pz;
  let ds = i.fresh ? 0 : Math.hypot(dx, dz);
  if (ds > 0.5) ds = 0;
  g.px = i.x;
  g.pz = i.z;
  if (step > 0) {
    const s = 1 - Math.exp(-step / 0.1);
    const jumped = i.fresh || ds === 0;
    g.dvx += ((jumped ? 0 : dx / step) - g.dvx) * s;
    g.dvz += ((jumped ? 0 : dz / step) - g.dvz) * s;
    g.speed += (ds / step - g.speed) * s;
  }
  if (i.fresh) {
    g.speed = 0;
    g.dvx = 0;
    g.dvz = 0;
    g.amp = 0;
    g.yaw = i.heading;
    g.yawV = 0;
    g.head = 0;
  }
  const cycle0 = walkCycle(0, 1, legs) * i.scaleZ;

  // The stride: the figure's own, its mood and load, and longer the faster it goes.
  let stride = t.stride;
  if (i.unhappy) stride -= 0.08;
  if (i.sleepy) stride -= 0.06;
  if (i.carrying) stride -= 0.1;
  stride += i.running
    ? Math.max(RUN_STRIDE - t.stride, gearStride(g.speed, cycle0))
    : gearStride(g.speed, cycle0);
  // A child's skip now and then: a few longer, higher steps.
  let skip = 0;
  if (t.skips && !i.carrying && !i.unhappy && !i.sleepy) {
    const slot = Math.floor(i.clock / 4.5 + hash2(i.id, 23, 911) * 9);
    if (hash2(i.id, slot, 929) < 0.3) {
      const into = i.clock / 4.5 + hash2(i.id, 23, 911) * 9 - slot;
      skip = smoothstep(0, 0.12, into) * (1 - smoothstep(0.42, 0.55, into));
    }
  }
  stride += 0.18 * skip;
  // Round on the spot the feet go with the body in small steps, and not as on a turntable. (Not in the middle of a word.)
  const onSpot = !i.simMoving && g.speed < 0.1;
  const steps =
    onSpot &&
    i.free &&
    !i.fresh &&
    i.talk !== 'speaks' &&
    (Math.abs(angleDelta(g.yaw, i.heading)) > SPOT_FROM || (g.amp > 0 && Math.abs(g.yawV) > 0.5));
  if (steps) {
    stride = SPOT_STRIDE;
    if (g.amp === 0) g.stride = SPOT_STRIDE;
  }
  g.stride += (stride - g.stride) * (1 - Math.exp(-step / 0.18));

  // The walk's share: it comes in and eases out with the drawn speed, no faster than a person does.
  let want = i.free || i.led ? clamp(g.speed / (cycle0 * SLOW_CADENCE), 0, 1) : 0;
  // A creep too slow to see is standing (the last of the follow, a neighbor's nudge).
  if (want < 0.03 && !i.simMoving) want = 0;
  if (steps) want = Math.max(want, SPOT_LIVE);
  // Setting off in the middle of an act, the arms come down first (it takes them no time to speak of); a wave goes on.
  const drops = g.amp === 0 && want > 0 && g.act > STAND.look && g.act !== STAND.wave && !i.fresh;
  if (drops) want = 0;
  // Setting off, the leg that has the weight is the one the first step is taken from.
  if (g.amp === 0 && want > 0 && g.still > 0) g.phase = Math.acos(clamp(g.weight, -1, 1));
  if (want > g.amp) g.amp = Math.min(want, g.amp + step / WALK_IN);
  else g.amp = Math.max(want, g.amp - step / WALK_OUT);

  // The phase runs on the ground covered, by the stride the legs are taking: a planted foot stays put.
  if (g.amp > 0) {
    const cycle = walkCycle(g.stride, Math.max(g.amp, LIVE_FLOOR), legs) * i.scaleZ;
    if (cycle > 1e-5) g.phase += (ds / cycle) * TAU;
    if (steps) g.phase += SPOT_CADENCE * TAU * step;
    // Coming to a stop: the step in hand is finished, the foot set down beside the other.
    else if (!i.simMoving && g.speed < cycle0 * SLOW_CADENCE * 0.6) {
      g.phase += Math.min((landPhase(g.phase) - g.phase) * (1 - Math.exp(-step / 0.09)), LAND_PACE * step);
    }
    if (g.phase > 1e4) g.phase -= Math.floor(g.phase / TAU) * TAU;
  }
  const walking = (i.free && g.amp > 0) || i.led;

  // Facing: the way the body travels while it walks (with a little of where the sim means to go, so
  // it leans into a corner before it is there), where it means to face when it stands; the head
  // looks where the sim is heading before the body has come round, and the body rolls into the turn
  // by how fast it turns.
  let face = i.heading;
  if (walking && g.speed > 0.12) {
    const w = smoothstep(0.12, 0.45, g.speed) * g.amp * TRAVEL_FACE;
    face += angleDelta(face, Math.atan2(g.dvx, g.dvz)) * w;
  }
  if (i.fresh || step <= 0) {
    g.yaw = i.heading;
    g.yawV = 0;
    g.head += (0 - g.head) * (1 - Math.exp(-step / 0.12));
  } else if (!i.free) {
    // In a scene, on a seat, at work: they face as they are told, and turn to it as quickly as quick feet do.
    damped(0, g.yawV, angleDelta(g.yaw, i.heading), TOLD_TURN, step, PAIR);
    g.yaw += PAIR[0];
    g.yawV = PAIR[1];
    g.head += (0 - g.head) * (1 - Math.exp(-step / 0.12));
  } else {
    const gap = angleDelta(g.yaw, face);
    damped(0, g.yawV, gap, walking && !onSpot ? 11 : 7.5, step, PAIR);
    g.yaw += PAIR[0];
    g.yawV = PAIR[1];
    const ahead = clamp(
      angleDelta(g.yaw, walking ? i.lookHeading : i.heading) * HEAD_LEAD,
      -HEAD_MAX,
      HEAD_MAX,
    );
    g.head += (ahead - g.head) * (1 - Math.exp(-step / 0.07));
  }
  if (g.yaw > 1e3 || g.yaw < -1e3) g.yaw = angleDelta(0, g.yaw);

  // The lean: into the walk by how hard it goes, back a little under a load, the weary forward; a
  // spring a touch loose, so the body rocks once as it stops.
  // The weary and a load are the spine's now (a stoop by the posture, the back against the
  // load); the whole body only leans into the walk from the ankles, and a little for the weary.
  let lean = t.lean + (i.unhappy ? 0.025 : 0) + (i.sleepy ? 0.035 : 0) - t.posture * 0.02;
  if (walking) {
    // The ankles' lean is small (tipped about the feet, a planted foot ahead of them
    // sinks and the one behind lifts); a run's lean is the spine's (WALK.bowRun).
    lean += g.amp * (0.03 + 0.03 * smoothstep(0, 0.7, g.stride));
    if (i.carrying) lean -= 0.02 * g.amp;
  }
  // Stepped in sixtieths at most: taken in one stride of a slow frame (a tenth of a second) this
  // spring would grow instead of settling, and folk on a slow machine would end up flat on the ground.
  for (let left = step; left > 1e-6; left -= LEAN_STEP) {
    const h = Math.min(left, LEAN_STEP);
    g.leanV += (LEAN_RATE * LEAN_RATE * (lean - g.lean) - 2 * 0.62 * LEAN_RATE * g.leanV) * h;
    g.lean += g.leanV * h;
  }
  if (!(g.lean > -LEAN_MAX && g.lean < LEAN_MAX)) {
    g.lean = clamp(lean, -LEAN_MAX, LEAN_MAX);
    g.leanV = 0;
  }

  // How the arms are carried: a way of one's own for a while, let go of before the next is taken up, and only with both
  // hands their own (`hands`). Whoever has the word keeps to what they have: the hands have something else to say.
  const free = i.hands === true && i.free && !i.carrying && !i.running;
  const strolls = walking && !onSpot;
  const ways = strolls ? t.walks : i.talk ? t.listens : t.stands;
  const manner = !free
    ? MANNER.free
    : i.talk === 'speaks' && !strolls
      ? g.manner
      : mannerAt(i.id, i.clock, ways);
  if (i.fresh) {
    g.manner = manner;
    g.settled = manner === MANNER.free ? 0 : 1;
  } else if (g.manner !== manner) {
    g.settled = Math.max(0, g.settled - step / MANNER_OUT);
    if (g.settled === 0) g.manner = manner;
  } else if (manner !== MANNER.free) g.settled = Math.min(1, g.settled + step / MANNER_IN);

  out.walking = walking;
  out.phase = g.phase;
  out.yaw = g.yaw;
  out.lean = g.lean;
  const gait = out.gait;
  gait.posture = clamp(
    t.posture - (i.unhappy ? 0.45 : 0) - (i.sleepy ? 0.5 : 0) - (i.carrying ? 0.15 : 0),
    -1,
    1,
  );
  gait.head = g.head;
  gait.from = 0;
  gait.way = t.way;
  gait.manner = g.manner;
  gait.settled = g.settled;
  // A greeting on the walk: the hand goes up from wherever it is and comes down again by the same road, whatever the
  // other one does.
  // (One greeting is over before the next, and before the arms go round a load.)
  const greets = i.waveU >= 0 && i.waveU < 1 ? GREET.wave : i.greets;
  if (g.raised === 0 && greets !== undefined) g.greet = greets;
  const up =
    greets === g.greet && !i.carrying && g.loaded === 0 && (greets !== GREET.wave || i.waveU < WAVE_UNTIL);
  if (walking && g.act === STAND.wave) g.raised = Math.min(1, g.actU / 0.2, (1 - g.actU) / 0.2);
  g.raised = !walking ? 0 : i.fresh ? (up ? 1 : 0) : clamp(g.raised + (up ? step : -step) / RAISE, 0, 1);
  // A load is taken hold of, and let go of, as quickly.
  const holds = i.carrying && g.raised === 0;
  g.loaded = !i.free
    ? 0
    : i.fresh
      ? i.carrying
        ? 1
        : 0
      : clamp(g.loaded + (holds ? step : -step) / RAISE, 0, 1);
  out.loads = g.loaded > 0;
  out.greets = g.raised > 0 && !out.loads;
  out.greet = g.greet;
  gait.raised = out.loads ? g.loaded : g.raised;
  gait.arms = clamp(t.arms - (i.unhappy ? 0.25 : 0) - (i.sleepy ? 0.25 : 0), -0.5, 0.5);
  out.weight = 0;
  out.act = STAND.still;
  if (walking) {
    g.act = STAND.still;
    g.still = 0;
    g.weight = 0;
    g.stood = Math.cos(g.phase) < 0 ? -1 : 1;
    const pose = walkPose(g.phase, g.stride, g.amp, t, i.scaleY, legs, POSE);
    // A skip lifts the body off the standing foot as the other comes through.
    const hop = skip * g.amp * Math.cos(g.phase) * Math.cos(g.phase) * 0.028 * (i.scaleY / 1.2);
    out.y = pose.y + hop;
    out.sy = pose.sy;
    out.sxz = pose.sxz;
    out.roll = pose.roll - clamp(g.yawV * TURN_ROLL * g.amp, -TURN_ROLL_MAX, TURN_ROLL_MAX);
    out.yaw = g.yaw + pose.twist;
    gait.damp = 1 - g.amp;
    gait.stride = g.stride;
    return out;
  }
  // Standing.
  gait.damp = 0;
  gait.stride = 0;
  out.y = 0;
  out.sy = 1;
  out.sxz = 1;
  out.roll = 0;
  if (!i.free) {
    // (On to something else from a stand: that leg is the one they come back to, and walk off from.)
    if (g.still > 0) {
      g.stood = g.weight < 0 ? -1 : 1;
      g.phase = g.weight < 0 ? Math.PI : 0;
    }
    g.act = STAND.still;
    g.still = 0;
    g.weight = 0;
    return out;
  }
  g.still += step;
  const w = weightAt(i.id, g.still, g.stood);
  g.weight = w;
  out.weight = w;
  // The weight over one foot (the hip up on its side, `STAND_HIP`; the rig shifts the hips over
  // it and keeps the shoulders level). The breath is the rig's, in the chest.
  out.roll = w * STAND_HIP.tilt - clamp(g.yawV * TURN_ROLL * 0.4, -0.04, 0.04);
  // The small acts: a wave to a friend (the layer's), a glance at the sky when the weather turns,
  // else the figure's own by its id and the time stood. One begun within a second of a neighbor's
  // is let go (or, the sky, put off), so two neighbors never move together.
  if (drops) {
    // (An act comes and goes alike: from where it is on its way in to the same place on its way out, and on.)
    g.actU = Math.min(1, Math.max(0.8, g.actU < 0.5 ? 1 - g.actU : g.actU) + (step * 0.2) / ACT_DROPS);
    out.act = g.act;
    gait.damp = g.actU;
    if (g.actU >= 1) g.act = STAND.still;
    return out;
  }
  g.act = STAND.still;
  if (i.act) {
    let kind: StandAct = STAND.still;
    let u = 0;
    const a = actAt(i.id, g.still, i.act, ACT);
    const own = a.kind !== STAND.still && a.slot !== g.actSkip;
    if (i.waveU >= 0 && i.waveU < 1 && i.act.hands) {
      kind = STAND.wave;
      u = i.waveU;
      // An act cut short by a wave is not taken up again half way.
      if (own) g.actSkip = a.slot;
    } else if (g.skyAt > 0 && i.clock >= g.skyAt) {
      const fresh = g.actFrom < g.skyAt - 0.5;
      if (fresh && (own || Math.abs(i.neighborAct - g.skyAt) < ACT_APART))
        g.skyAt = i.clock + ACT_APART * 1.3;
      else {
        u = (i.clock - g.skyAt) / ACT_SECONDS[STAND.sky];
        if (u < 1) {
          kind = i.act.hands ? STAND.sky : STAND.look;
          if (fresh) g.actFrom = g.skyAt;
        } else g.skyAt = 0;
      }
    }
    if (kind === STAND.still && own) {
      const began = i.clock - a.u * a.seconds;
      const fresh = g.actFrom < began - 0.5;
      if (fresh && (a.u > 0.2 || Math.abs(i.neighborAct - began) < ACT_APART)) {
        // A neighbor has just begun one (or this one is already part done: the figure was busy at
        // its start): the slot is let go.
        g.actSkip = a.slot;
      } else {
        kind = a.kind;
        u = a.u;
        if (fresh) g.actFrom = began;
      }
    }
    if (kind !== STAND.still) {
      out.act = kind;
      gait.damp = clamp(u, 0, 1);
      g.act = kind;
      g.actU = gait.damp;
      const ae = smoothstep(0, 0.2, u) * (1 - smoothstep(0.8, 1, u));
      // The arch of a stretch or a look up is the spine's; a stretch still rises a little.
      if (kind === STAND.stretch) out.sy += 0.012 * ae;
    }
  }
  return out;
}

/** The body's part in a motion, for the instance matrix. */
export interface BodyPose {
  /** Height over the ground (tiles), squash (y) and its widening (x and z). */
  y: number;
  sy: number;
  sxz: number;
  /** Lean forward, roll, and a turn added to the facing (radians). */
  lean: number;
  roll: number;
  turn: number;
}

export function newBodyPose(): BodyPose {
  return { y: 0, sy: 1, sxz: 1, lean: 0, roll: 0, turn: 0 };
}

/**
 * The body's part in a motion that is not the gait's: a dance, a clap, an instrument, a hop, the four
 * kinds of work, a seat or a staged pose standing. `phase` is the motion's own (radians), `clock` the
 * layer's seconds, `seed` the figure's; `hop` is the sim's bounce (1 a hop, 2 the festival's dance,
 * which also turns about), whatever motion a provider has staged over it. The agents layer and the
 * gallery's motion page both ask this.
 */
export function poseBody(
  motion: number,
  kind: number,
  phase: number,
  clock: number,
  seed: number,
  hop: 0 | 1 | 2,
  sleepy: boolean,
  unhappy: boolean,
  out: BodyPose,
): BodyPose {
  out.y = 0;
  out.sy = 1;
  out.sxz = 1;
  out.lean = 0;
  out.roll = 0;
  out.turn = 0;
  if (motion === MOTION.dance && kind !== DANCE.jig) {
    // Hands joined in a ring, or a ribbon held: light on the feet, and square to whoever is next.
    const k = Math.abs(Math.sin(phase));
    out.y = k * 0.018;
    out.sy = 0.985 + 0.025 * k;
    out.sxz = 1.008 - 0.012 * k;
  } else if (motion === MOTION.dance) {
    // A step and a hop twice a cycle, swaying side to side.
    const k = Math.abs(Math.sin(phase));
    out.y = k * 0.03;
    out.sy = 0.97 + 0.055 * k;
    out.sxz = 1.02 - 0.028 * k;
    out.roll = Math.sin(phase) * 0.08;
    out.turn = Math.sin(phase * 0.5) * 0.25;
  } else if (motion === MOTION.clap) {
    const k = 0.5 + 0.5 * Math.cos(phase * 2);
    // The bow with each clap is the spine's.
    out.sy = 1 + 0.008 * k;
    out.lean = 0.01;
    out.y = Math.max(0, Math.sin(phase * 4)) * 0.008;
  } else if (motion === MOTION.play) {
    // A bow over the instrument with the beat (the accordion squeezes in time, the fiddler sways).
    // Mostly through the spine; the body itself only rocks a little.
    const k = Math.sin(phase * 2);
    out.lean = 0.02 + 0.02 * k;
    out.roll = Math.sin(phase) * (kind === 0 ? 0.08 : 0.04);
    out.sy = 1 - 0.015 * Math.max(0, -k);
  } else if (hop > 0) {
    const k = Math.abs(Math.sin(clock * 5.5 + seed));
    out.y = k * (hop === 2 ? 0.05 : 0.075);
    out.sy = 0.94 + 0.1 * k;
    out.sxz = 1.03 - 0.045 * k;
    // The dance turns about as it bounces, partners in step by their seed.
    if (hop === 2) out.turn = clock * 1.8 + seed;
  } else if (motion === AgentAnim.work) {
    // The lean and the stroke are the rig's too (`WORK_LEAN` in @qoti/art): it bows the back at the
    // hips by this lean and keeps the legs upright under it.
    // The hips' share of it (`BOW_HIPS`); the spine bows the rest.
    const w = workLean(kind, clock, seed);
    out.lean = w.lean * BOW_HIPS;
    if (kind === 1) {
      // Dig or rake: bent to the ground, a long slow pull.
      out.sy = 1 - Math.max(0, -w.beat) * 0.04;
    } else if (kind === 2) {
      // Stir or knead: a steady lean over the bowl, rocking a little with the arms.
      out.roll = Math.cos(clock * WORK_LEAN[2]!.rate + seed) * 0.03;
    } else if (kind === 3) {
      // Sweep or tidy: leaning into each stroke, swaying with the broom.
      out.roll = w.beat * 0.05;
    } else {
      // Hammer or chop.
      out.sy = 1 - Math.max(0, -w.beat) * 0.03;
    }
  } else if (motion === MOTION.task) {
    // A task's bow at the hips and its turn (the scythe's sweep) from the table the rig reads
    // (`TASKS` in @qoti/art), by the same clock and seed.
    // The hips' share of the bow and of the turn; the rig's spine does the rest.
    const w = taskBody(kind, clock, seed, phase);
    out.lean = w.lean * BOW_HIPS;
    out.turn = w.turn * TURN_HIPS;
  } else if (motion === MOTION.sleep) {
    // Laid back against a trunk or flat on the grass, the chest rising slowly.
    out.lean = SLEEP_LEAN[kind === SLEEP.flat ? 1 : 0];
  } else {
    // Seated, or standing in a staged pose: the lean of the weary. The breath is the rig's (in
    // the chest), and so is a talker's sway.
    out.lean = sleepy ? 0.05 : unhappy ? 0.035 : 0;
  }
  return out;
}

/** What the rig is told for a figure: the motion, its phase and its kind (`iMotion` in @qoti/art). */
export interface RigMotion {
  motion: number;
  phase: number;
  kind: number;
}

/**
 * The rig's motion for a figure the gait moves (a free one, or a staged walk), from the gait's frame:
 * walking, the walk (or the carry, or the wave on the move) at the gait's phase, its kind the hands
 * that are full (`WALK_HELD`); a carrier standing, the carry with the legs at rest; else standing at
 * ease (or talking), the phase the weight on the legs and the kind the small act in hand. The agents
 * layer and the gallery's motion page both ask this, so they cannot tell the rig different things.
 */
export function gaitMotion(
  f: GaitFrame,
  talking: boolean,
  held: number,
  out: RigMotion = { motion: 0, phase: 0, kind: 0 },
): RigMotion {
  if (f.walking) {
    out.motion = f.loads ? AgentAnim.carry : f.greets ? MOTION.wave : AgentAnim.walk;
    out.phase = f.phase;
    out.kind = held + (f.greets ? 4 * f.greet : 0);
  } else if (f.loads) {
    // (Both feet down, on the leg they stand on: the rig has it from the walk's phase.)
    out.motion = AgentAnim.carry;
    out.phase = Math.acos(clamp(f.weight, -1, 1));
    out.kind = 0;
    f.gait.damp = 1;
  } else {
    out.motion = talking ? MOTION.talk : MOTION.stand;
    out.phase = f.weight;
    out.kind = talking ? 0 : f.act;
  }
  return out;
}
