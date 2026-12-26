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
// - `gaitTraits`: a gait each, from the id's hash and the stage of life.
import {
  BOW_HIPS,
  DANCE,
  MOTION,
  SLEEP,
  SLEEP_LEAN,
  STAND,
  STAND_HIP,
  taskBody,
  TURN_HIPS,
  walkBody,
  walkCycle,
  walkLegs,
  WORK_LEAN,
  workLean,
  type Gait,
  type StandAct,
  type WalkBody,
  type WalkLegs,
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
/** The body's roll into a turn: radians a radian a second of turning, and its limit. */
const TURN_ROLL = 0.035;
const TURN_ROLL_MAX = 0.11;
/** The lean's spring: its rate (a second), the longest step it is integrated by, and the furthest a body leans. */
const LEAN_RATE = 13;
const LEAN_STEP = 1 / 60;
const LEAN_MAX = 0.6;

export type Stage = 'child' | 'young' | 'adult' | 'elder';

/** A gait each: what the id's hash and the stage of life give a figure's walk and its standing about. */
export interface GaitTraits {
  /** The stride offset (`Gait.stride`): longer or shorter steps than the legs' plain walk. */
  stride: number;
  /** The free arms' swing offset (`Gait.arms`), in eighths. */
  arms: number;
  /** -1 stooped to 1 tall (`Gait.posture`). */
  posture: number;
  /** How springy the step is: the squash and stretch on each footfall (0 none to 1 a child's bounce). */
  bounce: number;
  /** The side to side roll over the standing foot (radians). */
  sway: number;
  /** A forward lean carried all the time (radians; elders and the weary). */
  lean: number;
  /** The shoulders' turn against the hips with each step (radians). */
  twist: number;
  /** A child: a skip now and then. */
  skips: boolean;
  /** How restless they are standing: acts come this many times as often. */
  fidget: number;
}

function spread(id: number, salt: number, lo: number, hi: number): number {
  return lo + (hi - lo) * hash2(id, salt, 911);
}

/**
 * The gait of resident `id` at a stage of life. Children are quick (their legs are short, so the
 * same ground takes more steps), bouncy and skip now and then; the young are brisk and upright;
 * elders take shorter steps, stoop a little and swing their arms less. On top of that everyone
 * differs by their id's hash: the stride (which changes the cadence, since the phase runs on
 * distance), the arm swing, the bounce, the sway, the carriage.
 */
export function gaitTraits(id: number, stage: Stage): GaitTraits {
  const t: GaitTraits = {
    stride: spread(id, 1, -0.12, 0.15),
    arms: Math.round(spread(id, 2, -0.25, 0.25) * 8) / 8,
    posture: spread(id, 3, -0.3, 0.45),
    bounce: spread(id, 4, 0.2, 0.6),
    sway: spread(id, 5, 0.012, 0.034),
    lean: spread(id, 6, -0.01, 0.03),
    twist: spread(id, 7, 0.02, 0.06),
    skips: false,
    fidget: spread(id, 8, 0.7, 1.3),
  };
  if (stage === 'child') {
    t.stride += 0.04;
    t.arms = Math.min(0.5, t.arms + 0.125);
    t.bounce = Math.min(1, t.bounce + 0.45);
    t.posture += 0.15;
    t.skips = true;
    t.fidget *= 1.5;
  } else if (stage === 'young') {
    t.stride += 0.06;
    t.arms = Math.min(0.5, t.arms + 0.125);
    t.posture += 0.25;
    t.bounce += 0.1;
  } else if (stage === 'elder') {
    t.stride -= 0.14;
    t.arms = Math.max(-0.5, t.arms - 0.25);
    t.posture = Math.min(-0.35, t.posture - 0.7);
    t.bounce *= 0.4;
    t.sway += 0.012;
    t.lean += 0.05;
    t.twist *= 0.6;
    t.fidget *= 0.7;
  }
  t.posture = Math.min(1, Math.max(-1, t.posture));
  return t;
}

/** A plain gait for figures with no resident behind them (tests, the gallery's default). */
export const TRAITS_PLAIN: Readonly<GaitTraits> = Object.freeze({
  stride: 0,
  arms: 0,
  posture: 0,
  bounce: 0.4,
  sway: 0.022,
  lean: 0,
  twist: 0.04,
  skips: false,
  fidget: 1,
});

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
  /** A glance at the sky is due at this clock time (the weather turned); 0 for none. */
  skyAt: number;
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
    skyAt: 0,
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
 * on the ground), rolls a little over the standing foot, turns its shoulders against its hips, and
 * gives a touch on each footfall by the gait's bounce. `scaleY` is the figure's height scale (tiles a
 * figure unit); `live` the walk's share.
 */
export function walkPose(
  phase: number,
  stride: number,
  live: number,
  traits: Readonly<GaitTraits>,
  scaleY: number,
  legs: WalkLegs = walkLegs(),
  out: WalkPose = { y: 0, sy: 1, sxz: 1, roll: 0, twist: 0 },
): WalkPose {
  const body = walkBody(phase, stride, live, legs, BODY);
  // 1 as one foot passes the other (the body at its highest), 0 with the feet apart.
  const k = Math.cos(phase) * Math.cos(phase);
  const spring = traits.bounce * live;
  out.y = body.y * scaleY;
  out.sy = 1 + (0.022 * k - 0.012) * spring;
  out.sxz = 1 - (0.012 * k - 0.006) * spring;
  // The hips drop to the swinging side and turn forward with the swinging leg; the rig's spine
  // takes the shoulders back level over the standing foot and turns them the other way.
  out.roll = -Math.sin(phase) * traits.sway * live;
  out.twist = Math.sin(phase) * traits.twist * live;
  return out;
}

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
  else if (pick < 0.34) kind = STAND.look;
  else if (pick < 0.52) kind = opts.hands ? STAND.hips : STAND.look;
  else if (pick < 0.64) kind = opts.hands ? STAND.stretch : STAND.still;
  else if (pick < 0.78) kind = opts.hands && opts.hat ? STAND.hat : STAND.look;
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
 * The weight of a figure standing at ease after `still` seconds: it settles onto one leg over the
 * first half second (the small shift that ends a walk), keeps it for a while of its own (6 to 14
 * seconds by the id and the count), then shifts to the other over most of a second. -1 the right leg
 * to 1 the left.
 */
export function weightAt(id: number, still: number): number {
  const first = hash2(id, 17, 911) < 0.5 ? 1 : -1;
  const span = 6 + 8 * hash2(id, 19, 911);
  const n = Math.floor(still / span);
  const into = still - n * span;
  const side = n % 2 === 0 ? first : -first;
  if (n === 0) return side * smoothstep(0.05, 0.6, into) + 0;
  // Shift from the other leg over the first 0.9 s of the span.
  return side * (smoothstep(0, 0.9, into) * 2 - 1);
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
  /** A wave to a friend while standing: 0 to 1 through it, or -1 for none. */
  waveU: number;
}

/** What the gait gives back. */
export interface GaitFrame {
  /** Walking (the walk's share is above nothing); else standing. */
  walking: boolean;
  /** The walk's phase (radians), for the rig. */
  phase: number;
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
    gait: { damp: 0, stride: 0, posture: 0, head: 0, arms: 0 },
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
  g.stride += (stride - g.stride) * (1 - Math.exp(-step / 0.18));

  // The walk's share: it comes in and eases out with the drawn speed, no faster than a person does.
  let want = i.free || i.led ? clamp(g.speed / (cycle0 * SLOW_CADENCE), 0, 1) : 0;
  // A creep too slow to see is standing (the last of the follow, a neighbor's nudge).
  if (want < 0.03 && !i.simMoving) want = 0;
  if (want > g.amp) g.amp = Math.min(want, g.amp + step / WALK_IN);
  else g.amp = Math.max(want, g.amp - step / WALK_OUT);

  // The phase runs on the ground covered, by the stride the legs are taking: a planted foot stays put.
  if (g.amp > 0) {
    const cycle = walkCycle(g.stride, Math.max(g.amp, LIVE_FLOOR), legs) * i.scaleZ;
    if (cycle > 1e-5) g.phase += (ds / cycle) * TAU;
    // Coming to a stop: the step in hand is finished, the foot set down beside the other.
    if (!i.simMoving && g.speed < cycle0 * SLOW_CADENCE * 0.6) {
      g.phase += (landPhase(g.phase) - g.phase) * (1 - Math.exp(-step / 0.09));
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
  if (!i.free || i.fresh || step <= 0) {
    g.yaw = i.heading;
    g.yawV = 0;
    g.head += (0 - g.head) * (1 - Math.exp(-step / 0.12));
  } else {
    const gap = angleDelta(g.yaw, face);
    damped(0, g.yawV, gap, walking ? 11 : 7.5, step, PAIR);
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
  gait.arms = clamp(t.arms - (i.unhappy ? 0.25 : 0) - (i.sleepy ? 0.25 : 0), -0.5, 0.5);
  out.weight = 0;
  out.act = STAND.still;
  if (walking) {
    g.still = 0;
    g.weight = 0;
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
    g.still = 0;
    g.weight = 0;
    return out;
  }
  g.still += step;
  const w = weightAt(i.id, g.still);
  g.weight = w;
  out.weight = w;
  // The weight over one foot (the hip up on its side, `STAND_HIP`; the rig shifts the hips over
  // it and keeps the shoulders level). The breath is the rig's, in the chest.
  out.roll = w * STAND_HIP.tilt - clamp(g.yawV * TURN_ROLL * 0.4, -0.04, 0.04);
  // The small acts: a wave to a friend (the layer's), a glance at the sky when the weather turns,
  // else the figure's own by its id and the time stood. One begun within a second of a neighbor's
  // is let go (or, the sky, put off), so two neighbors never move together.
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
    out.y = k * 0.05;
    out.sy = 0.96 + 0.08 * k;
    out.sxz = 1.03 - 0.04 * k;
    out.roll = Math.sin(phase) * 0.1;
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
    out.y = k * (hop === 2 ? 0.06 : 0.1);
    out.sy = 0.9 + 0.18 * k;
    out.sxz = 1.05 - 0.07 * k;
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
  carrying: boolean,
  waving: boolean,
  talking: boolean,
  held: number,
  out: RigMotion = { motion: 0, phase: 0, kind: 0 },
): RigMotion {
  if (f.walking) {
    out.motion = carrying ? AgentAnim.carry : waving ? MOTION.wave : AgentAnim.walk;
    out.phase = f.phase;
    out.kind = held;
  } else if (carrying) {
    out.motion = AgentAnim.carry;
    out.phase = f.phase;
    out.kind = 0;
    f.gait.damp = 1;
  } else {
    out.motion = talking ? MOTION.talk : MOTION.stand;
    out.phase = f.weight;
    out.kind = talking ? 0 : f.act;
  }
  return out;
}
