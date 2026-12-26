// The walk the resident rig draws, said once. A leg's path through a walk cycle is written here
// as GLSL for the vertex shader (`WALK_GLSL`, which `materials.ts` puts in the resident material) and
// as the same sums in TypeScript (`walkLeg`), so the client can move the body by exactly what the
// legs do: a foot on the ground stays where it landed, and the hips ride at the height the standing
// leg gives them. The numbers come from the rig's own hip and knee (`RIG_PIVOTS`), so they follow the
// body when its legs change. A test runs the GLSL text against `walkLeg` and fails when they part.
import { FIGURE, RIG, RIG_PIVOTS, type Rig } from './rig';
import type { V3 } from './geometry';

/** The walk's shape. Lengths are in figure units (feet at y 0), angles in radians. */
export const WALK = {
  /**
   * The ground a walk cycle (two steps) covers at stride 0, figure units: 0.36 of a tile at the
   * folk's scale (1.7), the stride every staged walk in the client already counts its steps by.
   */
  cycle: 0.212,
  /** No leg swings further than this either way, however long the stride. */
  swingMax: 0.8,
  /** The share of a cycle a foot spends on the ground at a walk, and how much of it a full run gives up. */
  duty: 0.5,
  dutyRun: 0.14,
  /** The stride offset (`Gait.stride`) at which a walk begins to run, and where it is a full run. */
  runFrom: 0.2,
  runFull: 0.7,
  /** The knee's fold as the foot comes through, at a walk, and what a run adds. */
  swingKnee: 1.05,
  swingKneeRun: 0.55,
  /** The standing knee's give under the weight, at a walk, and what a run adds. */
  stanceKnee: 0.1,
  stanceKneeRun: 0.5,
  /** How much of the swinging knee's fold the thigh comes forward by, so the knee leads the foot. */
  kneeLead: 0.4,
  /** The whole swinging leg's small lift, figure units (it keeps the far folk's rigid legs clear). */
  lift: 0.005,
  /** A full run's flight between steps, as a share of the leg's length. */
  flight: 0.14,
  /**
   * A walk runs up the body: the pelvis turns with the leg, and what hangs from it follows a beat after what it hangs
   * from. These are how far behind the legs each part is, radians of the phase: the pelvis's turn, its drop to the
   * swinging side (furthest down a little after the other heel is on the ground), the chest turning the other way,
   * the trunk going over the standing foot, the arm at the shoulder; then the forearm behind its arm and the hand
   * behind the forearm. How much each does is a way of walking's own (ways.ts).
   */
  turnLag: 0.12,
  dropLag: 0.72,
  chestLag: 0.42,
  overLag: 0.3,
  armLag: 0.32,
  forearmLag: 0.66,
  handLag: 0.5,
  /** What a full run adds to the chest's turn, radians either way. */
  twistRun: 0.07,
  /** How far the hips go over the standing foot, figure units either way (the legs slant back to the feet under them). */
  hipsOver: 0.0042,
  /** The chest's nod as each foot takes the weight, twice a cycle, radians. */
  chestNod: 0.016,
  /** An arm's swing about where it hangs, radians, and how much further forward than back its middle is. */
  armSwing: 0.33,
  armForward: 0.035,
  /** A run bows the back forward by this much more (radians), and a load leans it back by `carry`. */
  bowRun: 0.2,
  carry: 0.12,
  /** How far a stoop (a posture below 0: an elder, the weary) bows the spine, radians at -1. */
  stoop: 0.24,
  /** The share of the legs' spread a hem takes (its front with the leg ahead, its back with the leg behind). */
  hemShare: 0.5,
  /** How much less of it at a run (the legs' spread is wide; a skirt does not follow it all). */
  hemRun: 0.45,
  /**
   * The foot's roll through a step, radians from level: the toe up as the heel strikes (gone
   * by `strike` of the stance), the heel up as the toe pushes off (from `push` of the stance on, and
   * what a run adds), and the lift of the toe as the foot swings through, so it clears the ground.
   */
  toeUp: 0.2,
  heelUp: 0.26,
  heelUpRun: 0.2,
  strike: 0.22,
  push: 0.62,
  clear: 0.2,
} as const;

/** The leg as the rig has it: the hip's and the knee's heights, the two bones, and the walk's swing at stride 0. */
export interface WalkLegs {
  hip: number;
  knee: number;
  thigh: number;
  shin: number;
  /** The shin's share of the leg: how far the thigh turns back for the foot to stay put when the knee gives. */
  shinShare: number;
  /** The leg's swing either way at stride 0, so that a stance covers its half of `WALK.cycle`. */
  swing: number;
}

/** The legs' numbers from the rig's pivots (read each call, so a body with longer legs walks by them). */
export function walkLegs(): WalkLegs {
  const hip = RIG_PIVOTS[RIG.legL][1];
  const knee = RIG_PIVOTS[RIG.shinL][1];
  const sine = Math.min(0.999, (WALK.cycle * WALK.duty) / (2 * hip));
  return {
    hip,
    knee,
    thigh: hip - knee,
    shin: knee,
    shinShare: knee / hip,
    swing: Math.min(WALK.swingMax, Math.asin(sine)),
  };
}

function smoothstep(a: number, b: number, x: number): number {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

/** How far a stride offset has gone from a walk (0) to a run (1). */
export function walkRun(stride: number): number {
  return smoothstep(WALK.runFrom, WALK.runFull, stride);
}

/** The legs' swing either way for a stride offset (radians), before the walk's damp. */
export function walkSwing(stride: number, legs: WalkLegs = walkLegs()): number {
  return Math.min(WALK.swingMax, Math.max(0, legs.swing * (1 + stride)));
}

/** The share of a cycle a foot is on the ground. */
export function walkDuty(run: number): number {
  return WALK.duty - WALK.dutyRun * run;
}

/** One leg at a moment of its cycle. */
export interface LegPose {
  /** The thigh's angle about the hip, positive back. */
  hip: number;
  /** The knee's flex, positive folds the shin back. */
  knee: number;
  /** The whole leg's lift, figure units. */
  lift: number;
  /** Whether the foot is on the ground. */
  stance: boolean;
}

/**
 * One leg through its cycle, the twin of the shader's `qLeg`: `c` is the leg's place in its cycle (0
 * at its heel's strike, the foot on the ground until `walkDuty`), `swing` its reach either way
 * (radians, already damped), `live` the walk's share (1 less the damp), `run` 0 a walk to 1 a run.
 */
export function walkLeg(
  c: number,
  swing: number,
  live: number,
  run: number,
  legs: WalkLegs = walkLegs(),
  out: LegPose = { hip: 0, knee: 0, lift: 0, stance: true },
): LegPose {
  const duty = walkDuty(run);
  if (c < duty) {
    const u = c / duty;
    const knee = (WALK.stanceKnee + WALK.stanceKneeRun * run) * Math.sin(u * Math.PI) * live;
    out.hip = swing * (2 * u - 1) - knee * legs.shinShare;
    out.knee = knee;
    out.lift = 0;
    out.stance = true;
  } else {
    const u = (c - duty) / (1 - duty);
    const m = (2 * (1 - duty)) / duty;
    const fold = 6.75 * u * (1 - u) * (1 - u);
    const knee = (WALK.swingKnee + WALK.swingKneeRun * run) * fold * Math.min(1, live * 1.5);
    out.hip = swing * ((4 * u - 6) * u * u + 1 + m * u * ((2 * u - 3) * u + 1)) - knee * WALK.kneeLead;
    out.knee = knee;
    out.lift = WALK.lift * Math.sin(u * Math.PI) * live;
    out.stance = false;
  }
  return out;
}

/** One foot at a moment of its cycle (see `walkFoot`). */
export interface FootPose {
  /** The ankle's flex: 0 the foot square to the shin, positive the toe down. */
  ankle: number;
  /** Where the foot is carried to from where its shin has it, figure units up and forward. */
  y: number;
  z: number;
}

/** The foot as the rig has it: the ankle over the sole, and the heel and the ball it rolls on. */
export interface WalkFeet {
  ankleY: number;
  ankleZ: number;
  heelZ: number;
  ballZ: number;
}

export function walkFeet(): WalkFeet {
  const ankle = RIG_PIVOTS[RIG.shoeL];
  return { ankleY: ankle[1], ankleZ: ankle[2], heelZ: FIGURE.heelZ, ballZ: FIGURE.ballZ };
}

/**
 * A foot's turn `foot` (radians from level, positive the toe down) under a shin leaning `shin`
 * (the hip's angle and the knee's together), about a point `zq` along its sole: the ankle's flex, and
 * how far the foot is carried so that point of the sole stays where the leg's own sole is. The leg
 * turns about its sole's middle (a point under the ankle), so a level foot (`foot` 0) is carried
 * back under a shin that leans, and stays where it landed.
 */
export function footAt(foot: number, shin: number, zq: number, feet: WalkFeet, out: FootPose): FootPose {
  out.ankle = foot - shin;
  out.y =
    zq * Math.sin(foot) +
    feet.ankleY * (Math.cos(foot) - Math.cos(shin)) -
    feet.ankleZ * (Math.sin(foot) - Math.sin(shin));
  out.z =
    zq * (1 - Math.cos(foot)) +
    feet.ankleY * (Math.sin(foot) - Math.sin(shin)) +
    feet.ankleZ * (Math.cos(foot) - Math.cos(shin));
  return out;
}

/**
 * One foot through its cycle, the twin of the shader's `qFootRoll`: level on the ground, the
 * toe up a little as the heel strikes, the heel up as the toe pushes off (about the heel, then the
 * ball of the foot), and through the air from the one to the other. `shin` is the shin's lean (the
 * hip's angle and the knee's from `walkLeg`, together); `roll` is how much of all this a way of walking
 * does (`WayShape.feet`: a plodder's feet come down flat), and `still` the lean the shin has without the walk (knees bent
 * all the time, a foot ahead in a stand), which a foot in the air does not follow; the rest as `walkLeg`.
 */
export function walkFoot(
  c: number,
  swing: number,
  shin: number,
  live: number,
  run: number,
  feet: WalkFeet = walkFeet(),
  out: FootPose = { ankle: 0, y: 0, z: 0 },
  roll = 1,
  still = 0,
): FootPose {
  const duty = walkDuty(run);
  const st = c < duty;
  const u = st ? c / duty : (c - duty) / (1 - duty);
  const amp = Math.min(1, live * 1.5) * roll;
  const toe = WALK.toeUp * amp;
  const heel = (WALK.heelUp + WALK.heelUpRun * run) * amp;
  const a = Math.max(0, 1 - u / WALK.strike);
  const b = Math.max(0, (u - WALK.push) / (1 - WALK.push));
  const footSt = heel * b * b - toe * a * a;
  const footSw =
    shin - still + (heel - swing) + (2 * swing - toe - heel) * u - WALK.clear * amp * 4 * u * (1 - u);
  const foot = st ? footSt : footSw;
  const zqSt = foot < 0 ? feet.heelZ : feet.ballZ;
  const zq = st ? zqSt : feet.ballZ + (feet.heelZ - feet.ballZ) * u;
  return footAt(foot, shin, zq, feet, out);
}

/**
 * The shader's copy of `walkFoot` and `footAt`, in the same plain subset as `walkGlsl`:
 * `qFootRoll(c, swing, shin, live, run, roll, still)` gives x the ankle's flex, y and z where the foot is carried;
 * `qFootHold(shin)` the same for a foot that stands level under a leaning shin.
 */
export function walkFootGlsl(feet: WalkFeet = walkFeet()): string {
  const carry = (foot: string, zq: string): string => `
  float y = ${zq} * sin(${foot}) + ${f(feet.ankleY)} * (cos(${foot}) - cos(shin)) - ${f(feet.ankleZ)} * (sin(${foot}) - sin(shin));
  float z = ${zq} * (1.0 - cos(${foot})) + ${f(feet.ankleY)} * (sin(${foot}) - sin(shin)) + ${f(feet.ankleZ)} * (cos(${foot}) - cos(shin));`;
  return /* glsl */ `
vec3 qFootRoll(float c, float swing, float shin, float live, float run, float roll, float still) {
  float duty = ${f(WALK.duty)} - ${f(WALK.dutyRun)} * run;
  float st = c < duty ? 1.0 : 0.0;
  float u = st > 0.5 ? c / duty : (c - duty) / (1.0 - duty);
  float amp = min(1.0, live * 1.5) * roll;
  float toe = ${f(WALK.toeUp)} * amp;
  float heel = (${f(WALK.heelUp)} + ${f(WALK.heelUpRun)} * run) * amp;
  float a = max(0.0, 1.0 - u / ${f(WALK.strike)});
  float b = max(0.0, (u - ${f(WALK.push)}) / (1.0 - ${f(WALK.push)}));
  float footSt = heel * b * b - toe * a * a;
  float footSw = shin - still + (heel - swing) + (2.0 * swing - toe - heel) * u - ${f(WALK.clear)} * amp * 4.0 * u * (1.0 - u);
  float foot = st > 0.5 ? footSt : footSw;
  float zqSt = foot < 0.0 ? ${f(feet.heelZ)} : ${f(feet.ballZ)};
  float zq = st > 0.5 ? zqSt : ${f(feet.ballZ)} + (${f(feet.heelZ)} - ${f(feet.ballZ)}) * u;${carry('foot', 'zq')}
  return vec3(foot - shin, y, z);
}
vec3 qFootHold(float shin) {${carry('0.0', '0.0')}
  return vec3(-shin, y, z);
}
`;
}

/**
 * A leg's place in its cycle from the walk's phase (radians; the rig's old convention: the feet are
 * furthest apart at sin(phase) = 1 and -1, the right heel strikes at a quarter turn, the left at
 * three quarters). `side` is 1 for the left leg and -1 for the right, as in the shader.
 */
export function legCycle(phase: number, side: number): number {
  const c = phase / (Math.PI * 2) + (side > 0 ? 0.25 : 0.75);
  return c - Math.floor(c);
}

/**
 * A leg whose knee is bent by so much more all through the step (`WayShape.bend`: an old man's, a plodder's), the thigh
 * forward by the shin's share of it so the foot stays where it is.
 */
export function bendLeg(pose: LegPose, bend: number, legs: WalkLegs): LegPose {
  pose.knee += bend;
  pose.hip -= bend * legs.shinShare;
  return pose;
}

/**
 * A leg in the air with its knee folded by a way of walking's share (`WayShape.knee`), the thigh giving back what the
 * knee no longer leads it by; a leg on the ground as it is. The shader's own line in the leg's branch.
 */
export function foldKnee(pose: LegPose, share: number): LegPose {
  if (pose.stance) return pose;
  const less = pose.knee * (1 - share);
  pose.knee -= less;
  pose.hip += less * WALK.kneeLead;
  return pose;
}

/**
 * The pelvis on a walk, as the client turns the whole figure by it and the rig takes it back out of the legs and the
 * shoulders: `turn` about the upright with the leg (positive to the figure's left), `roll` its drop to the swinging side.
 * `hips` is the way of walking's (`WayShape.hips`). The twin of the shader's `qHips`.
 */
export function walkHips(
  phase: number,
  hips: readonly [turn: number, drop: number],
  live: number,
  out: { turn: number; roll: number } = { turn: 0, roll: 0 },
): { turn: number; roll: number } {
  out.turn = Math.sin(phase - WALK.turnLag) * hips[0] * live;
  out.roll = -Math.sin(phase - WALK.dropLag) * hips[1] * live;
  return out;
}

/** `walkHips` for the rig: x the turn, y the roll. */
export function walkHipsGlsl(): string {
  return /* glsl */ `
vec2 qHips(float ph, vec2 hips, float live) {
  return vec2(sin(ph - ${f(WALK.turnLag)}) * hips.x, -sin(ph - ${f(WALK.dropLag)}) * hips.y) * live;
}
`;
}

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/**
 * The shader's copy: `qLeg(c, swing, live, run)` gives x the hip's angle, y the knee's flex, z the
 * lift. Written in the plain subset the test can read back (one statement a line, `float` locals,
 * `sin`, `min`, a ternary), with the numbers above written in.
 */
export function walkGlsl(): string {
  return /* glsl */ `
vec3 qLeg(float c, float swing, float live, float run) {
  float duty = ${f(WALK.duty)} - ${f(WALK.dutyRun)} * run;
  float st = c < duty ? 1.0 : 0.0;
  float u = st > 0.5 ? c / duty : (c - duty) / (1.0 - duty);
  float kneeSt = (${f(WALK.stanceKnee)} + ${f(WALK.stanceKneeRun)} * run) * sin(u * 3.14159265) * live;
  float hipSt = swing * (2.0 * u - 1.0) - kneeSt * Q_SHIN_SHARE;
  float m = 2.0 * (1.0 - duty) / duty;
  float fold = 6.75 * u * (1.0 - u) * (1.0 - u);
  float kneeSw = (${f(WALK.swingKnee)} + ${f(WALK.swingKneeRun)} * run) * fold * min(1.0, live * 1.5);
  float hipSw = swing * ((4.0 * u - 6.0) * u * u + 1.0 + m * u * ((2.0 * u - 3.0) * u + 1.0)) - kneeSw * ${f(WALK.kneeLead)};
  float lift = ${f(WALK.lift)} * sin(u * 3.14159265) * live;
  return st > 0.5 ? vec3(hipSt, kneeSt, 0.0) : vec3(hipSw, kneeSw, lift);
}
`;
}

/** The walk's numbers as GLSL constants for `qRigSetup` (the swing at stride 0, its limit, the run's range). */
export function walkGlslConsts(legs: WalkLegs = walkLegs()): string {
  return /* glsl */ `
const float Q_SWING = ${f(Number(legs.swing.toFixed(4)))};
const float Q_SWING_MAX = ${f(WALK.swingMax)};
const float Q_RUN_FROM = ${f(WALK.runFrom)};
const float Q_RUN_FULL = ${f(WALK.runFull)};
const float Q_SHIN_SHARE = ${f(Number(legs.shinShare.toFixed(4)))};
const float Q_HIP = ${f(Number(legs.hip.toFixed(4)))};
const float Q_HIP_X = ${f(Number(FIGURE.hipX.toFixed(4)))};
`;
}

/** Where the two feet and the hips are at a moment of the walk, for the body the client moves. */
export interface WalkBody {
  /** The hips' height over where they stand at rest, figure units (0 or below at a walk; above in a run's flight). */
  y: number;
  /** Whether either foot is on the ground. */
  grounded: boolean;
}

const LEG_A: LegPose = { hip: 0, knee: 0, lift: 0, stance: true };
const LEG_B: LegPose = { hip: 0, knee: 0, lift: 0, stance: true };

/** How far below the hip a leg's sole reaches straight down, figure units. */
export function legReach(pose: LegPose, legs: WalkLegs): number {
  return legs.thigh * Math.cos(pose.hip) + legs.shin * Math.cos(pose.hip + pose.knee);
}

/** How far behind the hip a leg's sole is, figure units (negative: ahead). */
export function legBack(pose: LegPose, legs: WalkLegs): number {
  return legs.thigh * Math.sin(pose.hip) + legs.shin * Math.sin(pose.hip + pose.knee);
}

/**
 * The hips through the walk: they ride at the height the leg on the ground gives them (lowest with
 * the feet apart, highest as one passes the other), and in a run they fly a little between steps. `bend` is
 * how far the walker's knees are bent all through it (`WayShape.bend`).
 */
export function walkBody(
  phase: number,
  stride: number,
  live: number,
  legs: WalkLegs = walkLegs(),
  out: WalkBody = { y: 0, grounded: true },
  bend = 0,
): WalkBody {
  const run = walkRun(stride);
  const swing = walkSwing(stride, legs) * live;
  const duty = walkDuty(run);
  const a = bendLeg(walkLeg(legCycle(phase, 1), swing, live, run, legs, LEG_A), bend * live, legs);
  const b = bendLeg(walkLeg(legCycle(phase, -1), swing, live, run, legs, LEG_B), bend * live, legs);
  let reach = 0;
  if (a.stance) reach = legReach(a, legs);
  if (b.stance) reach = Math.max(reach, legReach(b, legs));
  out.grounded = a.stance || b.stance;
  if (!out.grounded) {
    // In the air: from the height at the toe's push to the same height at the next heel's strike.
    const c = legCycle(phase, 1);
    const half = c < 0.5 ? c : c - 0.5;
    const v = (half - duty) / (0.5 - duty);
    reach = legs.hip * Math.cos(swing) + 4 * WALK.flight * run * live * legs.hip * v * (1 - v);
  }
  out.y = reach - legs.hip;
  return out;
}

/**
 * The ground a walk cycle covers, figure units, for a stride offset and the walk's share: the feet's
 * sweep on the ground over the share of the cycle they spend there. The client turns distance into
 * phase by it (times the figure's scale), so the step matches the ground however long the legs.
 */
export function walkCycle(stride: number, live = 1, legs: WalkLegs = walkLegs()): number {
  const run = walkRun(stride);
  return (2 * legs.hip * Math.sin(walkSwing(stride, legs) * live)) / walkDuty(run);
}

/**
 * The lean of a figure at work, by the work's kind (0 hammer or chop, 1 dig or rake, 2 stir or
 * knead, 3 sweep or tidy): `base + swing * beat` radians forward, where the beat is the stroke,
 * `sin(rate * seconds + seed)`, 1 at the blow, the thrust, the push. The client leans the whole body
 * by it and the rig, told the same sums, bows the back at the hips instead of the ankles: one table
 * for both, so they cannot drift apart.
 */
export const WORK_LEAN: readonly { rate: number; base: number; swing: number }[] = [
  { rate: 9, base: 0.12, swing: 0.07 },
  { rate: 4.5, base: 0.3, swing: 0.12 },
  { rate: 6, base: 0.16, swing: 0.03 },
  { rate: 3.6, base: 0.12, swing: 0.03 },
];

/**
 * A bow at work or at a task is shared between the hips and the spine. This share of it the
 * client tips the whole figure by (`poseBody`) and the rig stands the legs back up under (`qBody`), so
 * the pelvis tips over the thighs; the rest the rig bows through the spine above the waist, so the
 * back curves over the work instead of tipping as one plank.
 */
export const BOW_HIPS = 0.55;

/**
 * Standing at ease, the weight on one leg: the rig carries the figure `shift` toward it
 * (figure units) and slants the legs back to the feet, the client rolls the figure by `tilt` radians
 * so the hip on that side rides up (which takes back some of the shift: the hips end about 0.0095
 * over the standing leg), and the spine leans back by the tilt and by `shoulders` more, so the shoulders slope the other
 * way over the standing leg, as a person's do.
 */
export const STAND_HIP = { shift: 0.0195, tilt: 0.072, shoulders: 0.034 } as const;

/**
 * The spine's turn as the rig makes it (`qSpineTurn` in the resident shader): `spine` is the
 * bow forward (x), the lean to the figure's left (y) and the twist to its left (z), radians, taken
 * by `share` of a point `p` about `pivot` (the small of the back). For tests and the kits that need to
 * know where a point above the waist goes.
 */
export function spineTurn(
  p: readonly [number, number, number],
  spine: readonly [number, number, number],
  pivot: readonly [number, number, number],
  share = 1,
): [number, number, number] {
  let x = p[0] - pivot[0];
  let y = p[1] - pivot[1];
  let z = p[2] - pivot[2];
  let c = Math.cos(spine[0] * share);
  let s = Math.sin(spine[0] * share);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(spine[1] * share);
  s = Math.sin(spine[1] * share);
  [x, y] = [x * c + y * s, -x * s + y * c];
  c = Math.cos(spine[2] * share);
  s = Math.sin(spine[2] * share);
  [x, z] = [x * c + z * s, -x * s + z * c];
  return [x + pivot[0], y + pivot[1], z + pivot[2]];
}

/** The work's stroke and the body's lean at a moment (see `WORK_LEAN`). */
export function workLean(kind: number, seconds: number, seed: number): { beat: number; lean: number } {
  const w = WORK_LEAN[kind] ?? WORK_LEAN[0]!;
  const beat = Math.sin(seconds * w.rate + seed);
  return { beat, lean: w.base + w.swing * beat };
}

/** `WORK_LEAN` for the rig: sets `wBeat` and `wLean` from `kind`, `t` and `seed`. */
export function workGlsl(): string {
  const row = (k: number): string => {
    const w = WORK_LEAN[k]!;
    return `{ wBeat = sin(t * ${f(w.rate)} + seed); wLean = ${f(w.base)} + wBeat * ${f(w.swing)}; }`;
  };
  return `if (kind < 0.5) ${row(0)}
    else if (kind < 1.5) ${row(1)}
    else if (kind < 2.5) ${row(2)}
    else ${row(3)}`;
}

/**
 * An arm's pose as the rig turns it: the elbow's flex (the forearm forward), then the whole arm
 * about the shoulder: `ax` about x (negative is forward), `az` about z, `ay` about the upright.
 */
export interface ArmPose {
  ax: number;
  ay: number;
  az: number;
  elbow: number;
}

/**
 * Where a point of the forearm (given where it is as the arm hangs, such as the palm) is under
 * an arm pose, in the figure's frame: the rig shader's own sums (`qRigPoint`), for the left arm
 * (side 1) or the right (-1). A pose that holds a thing fixed in the figure's frame (an umbrella, a
 * pole) is checked against the thing's grip with this. `pivots` is the rig to turn it on (this
 * figure's; the refit asks for P9E's, to find where a thing built for the old arm was held).
 */
export function armPoint(
  side: 1 | -1,
  pose: Readonly<ArmPose>,
  rest: readonly [number, number, number],
  pivots: Readonly<Record<Rig, V3>> = RIG_PIVOTS,
): [number, number, number] {
  const shoulder = pivots[side > 0 ? RIG.armL : RIG.armR];
  const elbow = pivots[side > 0 ? RIG.forearmL : RIG.forearmR];
  const rx = (y: number, z: number, a: number): [number, number] => [
    y * Math.cos(a) - z * Math.sin(a),
    y * Math.sin(a) + z * Math.cos(a),
  ];
  // The elbow's bend, about the elbow.
  let x = rest[0] - elbow[0];
  let [y, z] = rx(rest[1] - elbow[1], rest[2] - elbow[2], -pose.elbow);
  x += elbow[0] - shoulder[0];
  y += elbow[1] - shoulder[1];
  z += elbow[2] - shoulder[2];
  // The arm's swing about the shoulder: x, then z, then y.
  [y, z] = rx(y, z, pose.ax);
  const cz = Math.cos(pose.az);
  const sz = Math.sin(pose.az);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  const cy = Math.cos(pose.ay);
  const sy = Math.sin(pose.ay);
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  return [x + shoulder[0], y + shoulder[1], z + shoulder[2]];
}

/**
 * The right arm holding something up (`HOLD_UP`: an umbrella's handle, a lantern's pole): the
 * elbow down by the ribs and the forearm level, the fist in front of the shoulder at `HAND_UP`.
 */
export const ARM_UP: Readonly<ArmPose> = { ax: -0.45, ay: 0.29, az: 0, elbow: 1.38 };

/**
 * An arm whose hand is full on a walk (`WALK_HELD`), as the left arm has it: it hangs with the
 * fist at the place a pole is held (`POLE_GRIP`). The right arm is its mirror.
 */
export const ARM_FULL: Readonly<ArmPose> = { ax: 0.09, ay: 0, az: 0.05, elbow: 0.26 };

/** An arm pose's numbers as GLSL float literals, for the rig. */
export function armGlsl(pose: Readonly<ArmPose>): { ax: string; ay: string; az: string; elbow: string } {
  return { ax: f(pose.ax), ay: f(pose.ay), az: f(pose.az), elbow: f(pose.elbow) };
}
