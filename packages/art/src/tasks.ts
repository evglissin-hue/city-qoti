// The things people do with their hands (fishing, the well, the woodpile, the fields, a fire),
// said once. Each task is a stroke between two arm poses for each hand, with the body's bow at the
// hips, the knees, the head and a turn of the whole figure riding the same beat. The table below is
// written into the resident shader (`taskGlsl`, one branch for every task) and read by the client
// (`taskBeat`, `taskBody`), so the body the client leans and the arms the rig turns cannot part. A
// tool in the hand is built in the pose it is held in (`armRest` takes a point of that pose back to
// the hanging arm, where the kit builds it on the forearm), so the grip stays on the handle.
import { RIG, RIG_PIVOTS } from './rig';
import type { ArmPose } from './walk';

/**
 * The kinds of `MOTION.task`: what is being done. Some take a tool in the right hand (the kit's
 * `PropKind` of the same name, given by the client), some a thing fixed in the figure (the seed bag,
 * the sheaf).
 */
export const TASK = {
  /** A rod held low over the water, cast now and then: back over the shoulder, forward from the elbow. */
  cast: 0,
  /** Crumbs thrown underarm to the ducks, a crust in the other hand. */
  scatter: 1,
  /** The watering can tipped over a bed, a slight lean. */
  pour: 2,
  /** Shears in both hands at chest height. */
  snip: 3,
  /** Hand over hand on the well's rope. */
  draw: 4,
  /** The axe over the shoulder in both hands and down with the hips, a beat of rest. */
  chop: 5,
  /** A saw pushed and pulled from the shoulder and elbow, the other hand on the plank. */
  saw: 6,
  /** Seed from the bag at the hip in an arc out. */
  sow: 7,
  /** Both hands on the hoe, chopping down. */
  hoe: 8,
  /** The scythe swept from the hips with both hands, slowly. */
  scythe: 9,
  /** Bent at the hips, gathering a sheaf in both arms and tying it. */
  bind: 10,
  /** Both hands out to the fire, rubbed now and then. */
  warm: 11,
  /** A basket on the right arm and the left hand to the goods on a stall now and then. */
  browse: 12,
  /** Both fists on a rope that comes down from overhead, hauled to the belt with the weight thrown back. */
  haul: 13,
  /** Both hands round a stem or a post, brought back to the chest or pushed off at arm's length. */
  steady: 14,
  /** One arm going up as a word is held, and down with it; the other hand cupped to the mouth. */
  call: 15,
  /** A lit taper carried before the chest, and the arm up with it to a wick over the head. */
  taper: 16,
  /** The same taper drawn in, and the other hand round its flame. */
  shelter: 17,
  /** A bell rope: both fists on its wool as high as they go, and straight down past the chin with a bob of the knees. */
  ring: 18,
  /** A spade: bent to the heap with the blade in it, up with it held level, and out over a hole. */
  spade: 19,
} as const;
export type TaskKind = (typeof TASK)[keyof typeof TASK];

/** One task's stroke: two arm poses a hand, and the body's part, from `a` (rest) to `b` (the stroke's peak). */
export interface TaskDef {
  /**
   * Strokes a second; 0 for one that is driven: whoever stages the figure says how far through the stroke it
   * is, 0 to 1, in the motion's phase (a haul on a beat, not on the clock).
   */
  rate: number;
  /** The share of a cycle the stroke takes; the rest of it the figure holds at `a`. */
  duty: number;
  /** Where in the stroke the peak is (0 to 1): under a half it gets there quickly, over it slowly. */
  rise: number;
  /** The left hand's stroke runs this share of a cycle behind the right (a half: hand over hand). */
  lag: number;
  right: readonly [ArmPose, ArmPose];
  left: readonly [ArmPose, ArmPose];
  /** The bow at the hips, radians forward (the client leans the body, the rig keeps the legs upright). */
  lean: readonly [number, number];
  /** The knees' give. */
  knee: readonly [number, number];
  /** The head's nod, radians down. */
  head: readonly [number, number];
  /** The whole figure's turn about its upright (the scythe's sweep), radians to its left. */
  turn: readonly [number, number];
  /**
   * How far the hands are closed (`qGrip` in the rig: 1 a fist, below 0 opened flat): the right one's at rest and at the
   * stroke's peak, and the left one's. Closed round a tool when left out.
   */
  grip?: readonly [number, number, number];
}

const pose = (ax: number, ay: number, az: number, elbow: number): ArmPose => ({ ax, ay, az, elbow });
const still = (p: ArmPose): readonly [ArmPose, ArmPose] => [p, p];
/** The left arm hanging easy, the way it does standing. */
const EASY_L = pose(0, 0, 0.05, 0.25);

/**
 * The hands' poses were solved with `armPoint` for where each hand should be (and, for a tool held
 * in both, the left hand on the tool's own grip in both poses: `tasks.test.ts` holds them there).
 * Solved again for the new arm (its shoulder 0.031 from the middle, was 0.048): a hand that
 * works before the body keeps the old arm's distance from the middle, so two hands meet and no longer
 * cross (the shears, the rope, the axe, the sheaf, the fire), the elbows out a little from the ribs;
 * the left hand on a two-handed tool's grip in both poses. `tasks.test.ts` holds both.
 */
export const TASKS: Readonly<Record<TaskKind, TaskDef>> = {
  [TASK.cast]: {
    rate: 0.1,
    duty: 0.22,
    rise: 0.45,
    lag: 0,
    right: [pose(-0.361, 0.097, -0.084, 0.901), pose(-2.48, 0.27, 0.05, 1.57)],
    left: still(EASY_L),
    lean: [0.04, -0.02],
    knee: [0.1, 0.12],
    head: [0.12, -0.08],
    turn: [0.05, -0.28],
    grip: [0.9, 0.9, 0.2],
  },
  [TASK.scatter]: {
    rate: 0.25,
    duty: 0.4,
    rise: 0.5,
    lag: 0,
    right: [pose(0.04, -0.06, 0, 0.82), pose(-1.15, 0, 0.08, 0)],
    left: still(pose(-0.102, -0.361, 0.078, 1.175)),
    lean: [0.08, 0.12],
    knee: [0.1, 0.16],
    head: [0.25, 0.18],
    turn: [-0.16, 0.14],
    grip: [0.7, -0.25, 0.8],
  },
  [TASK.pour]: {
    rate: 0.08,
    duty: 0.65,
    rise: 0.2,
    lag: 0,
    right: [pose(0, 0, -0.05, 0.15), pose(0.25, 0, -0.1, 0)],
    left: still(EASY_L),
    lean: [0.1, 0.2],
    knee: [0.1, 0.14],
    head: [0.3, 0.38],
    turn: [0, 0.06],
    grip: [0.9, 0.9, 0.2],
  },
  [TASK.snip]: {
    rate: 0.5,
    duty: 0.5,
    rise: 0.5,
    lag: 0,
    right: [pose(-0.717, 0.418, -0.281, 0.714), pose(-0.633, 0.652, -0.474, 0.838)],
    left: still(pose(-0.675, -0.648, 0.525, 0.456)),
    lean: [0.12, 0.12],
    knee: [0.1, 0.1],
    head: [0.3, 0.32],
    turn: [0, 0],
  },
  [TASK.draw]: {
    rate: 0.45,
    duty: 1,
    rise: 0.5,
    lag: 0.5,
    right: [pose(-1.169, 0.295, -0.547, 1.034), pose(-0.499, 0.891, -0.613, 0.506)],
    left: [pose(-1.169, -0.295, 0.547, 1.034), pose(-0.499, -0.891, 0.613, 0.506)],
    lean: [0.05, 0.12],
    knee: [0.1, 0.18],
    head: [0.2, 0.25],
    turn: [0.11, -0.11],
    grip: [0.85, 0.85, 0.85],
  },
  [TASK.chop]: {
    rate: 0.42,
    duty: 0.6,
    rise: 0.72,
    lag: 0,
    right: [pose(-0.53, 0.664, -0.367, 0.444), pose(-2.09, 0.31, 0.04, 1.93)],
    left: [pose(-0.342, -0.74, -0.217, 1.119), pose(-2.045, -0.076, 1.124, 1.484)],
    lean: [0.24, 0.02],
    knee: [0.2, 0.12],
    head: [0.3, 0],
    turn: [0.05, -0.2],
    grip: [0.95, 0.95, 0.95],
  },
  [TASK.saw]: {
    rate: 1.1,
    duty: 1,
    rise: 0.5,
    lag: 0,
    // The teeth ride level along the plank on the sawhorse (`SAWHORSE_TOP`) through the stroke.
    right: [pose(0.181, 0.109, -0.134, 1.372), pose(-0.983, -0.004, -0.063, 0.115)],
    left: still(pose(-0.761, -0.066, 0.084, 0)),
    lean: [0.15, 0.18],
    knee: [0.15, 0.15],
    head: [0.35, 0.35],
    turn: [0, 0],
    grip: [0.9, 0.9, -0.2],
  },
  [TASK.sow]: {
    rate: 0.5,
    duty: 1,
    rise: 0.4,
    lag: 0,
    right: [pose(0.1, -0.06, 0, 0.95), pose(-1.28, -0.74, 0.06, 0)],
    left: still(EASY_L),
    lean: [0.05, 0.05],
    knee: [0.1, 0.12],
    head: [0.1, 0],
    turn: [-0.2, 0.26],
    grip: [0.6, -0.25, 0.4],
  },
  [TASK.hoe]: {
    rate: 0.7,
    duty: 1,
    rise: 0.6,
    lag: 0,
    right: [pose(-0.536, 0.27, -0.097, 1.258), pose(-0.638, 0.414, -0.223, 0.361)],
    left: [pose(-0.612, -1.08, 0.068, 1.067), pose(-0.657, -1.031, 0.1, 0.764)],
    lean: [0.16, 0.26],
    knee: [0.15, 0.25],
    head: [0.3, 0.4],
    turn: [0.05, -0.08],
    grip: [0.9, 0.9, 0.9],
  },
  [TASK.scythe]: {
    rate: 0.35,
    duty: 1,
    rise: 0.5,
    lag: 0,
    right: still(pose(-0.673, 0.234, -0.152, 0.218)),
    left: still(pose(-0.299, -0.326, -0.148, 1.613)),
    lean: [0.2, 0.26],
    knee: [0.2, 0.2],
    head: [0.3, 0.3],
    turn: [0.45, -0.45],
  },
  [TASK.bind]: {
    rate: 0.3,
    duty: 0.8,
    rise: 0.5,
    lag: 0,
    right: [pose(-0.78, -0.58, 0.13, 0), pose(-0.464, 0.725, -0.353, 0.448)],
    left: [pose(-0.75, 0.17, 0.29, 0), pose(-0.464, -0.725, 0.353, 0.448)],
    lean: [0.55, 0.62],
    knee: [0.25, 0.3],
    head: [0.35, 0.35],
    turn: [0, 0],
    grip: [0.3, 0.6, 0.45],
  },
  [TASK.warm]: {
    rate: 0.12,
    duty: 0.35,
    rise: 0.5,
    lag: 0,
    right: [pose(-1.087, 0.173, -0.154, 0.296), pose(-0.783, 0.696, -0.818, 0.492)],
    left: [pose(-1.087, -0.173, 0.154, 0.296), pose(-0.783, -0.696, 0.818, 0.492)],
    lean: [0.06, 0.06],
    knee: [0.08, 0.08],
    head: [0.05, 0.05],
    turn: [0, 0],
    grip: [-0.35, 0.05, -0.2],
  },
  [TASK.browse]: {
    rate: 0.11,
    duty: 0.45,
    rise: 0.5,
    lag: 0,
    right: still(pose(0.05, 0, -0.06, 0.25)),
    left: [EASY_L, pose(-0.875, -0.083, 0.088, 0.636)],
    lean: [0.03, 0.1],
    knee: [0.06, 0.08],
    head: [0.15, 0.25],
    turn: [0.02, -0.14],
    grip: [0.85, 0.85, 0.1],
  },
  [TASK.haul]: {
    rate: 0,
    duty: 1,
    rise: 1,
    lag: 0,
    right: [pose(-2.537, 0.217, -0.207, 0), pose(-0.079, 0.964, -0.63, 1.275)],
    left: [pose(-2.009, -0.092, 0.373, 0.645), pose(-0.292, -0.519, 0.005, 0.792)],
    lean: [0.05, -0.34],
    knee: [0.08, 0.42],
    head: [-0.3, 0.1],
    turn: [0, 0],
  },
  [TASK.steady]: {
    rate: 0,
    duty: 1,
    rise: 1,
    lag: 0,
    right: [pose(-0.464, 0.343, 0.027, 1.316), pose(-1.694, 0.224, -0.006, 0)],
    left: [pose(-0.482, -0.318, -0.051, 0.64), pose(-1.441, -0.212, -0.005, 0)],
    lean: [-0.06, 0.42],
    knee: [0.1, 0.24],
    head: [0.02, 0.12],
    turn: [0, 0],
  },
  [TASK.call]: {
    rate: 0,
    duty: 1,
    rise: 1,
    lag: 0,
    right: [pose(-1.239, -0.06, -0.237, 0), pose(-3.024, 0.096, 0.084, 0)],
    left: still(pose(-0.983, -0.487, -0.07, 1.951)),
    lean: [0.14, -0.05],
    knee: [0.18, 0.04],
    head: [0.05, -0.2],
    turn: [0, 0],
    grip: [0, -0.3, 0.3],
  },
  [TASK.taper]: {
    rate: 0,
    duty: 1,
    rise: 0.5,
    lag: 0,
    right: [pose(-0.568, 0.092, 0.106, 0.968), pose(-2.323, 0.008, -0.028, 0.383)],
    left: still(pose(-0.1, 0.006, 0.123, 0.2)),
    lean: [0.02, -0.03],
    knee: [0.08, 0.02],
    head: [0.05, -0.4],
    turn: [0, 0],
  },
  [TASK.shelter]: {
    rate: 0,
    duty: 1,
    rise: 0.5,
    lag: 0,
    right: [pose(-0.568, 0.092, 0.106, 0.968), pose(-0.569, 0.319, 0.044, 0.682)],
    left: [pose(-0.1, 0.006, 0.123, 0.2), pose(-1.011, -0.276, -0.003, 0.908)],
    lean: [0.02, 0.14],
    knee: [0.08, 0.2],
    head: [0.05, 0.34],
    turn: [0, 0],
    grip: [0.85, 0.85, 0.15],
  },
  [TASK.ring]: {
    rate: 0,
    duty: 1,
    rise: 1,
    lag: 0,
    right: [pose(-2.543, 0.408, -0.128, 0), pose(-0.661, 0.414, 0.066, 0.425)],
    left: [pose(-2.16, -0.439, 0.093, 0.369), pose(-0.709, -0.386, -0.082, 0.031)],
    lean: [-0.03, 0.13],
    knee: [0.02, 0.34],
    head: [-0.34, 0.1],
    turn: [0, 0],
  },
  [TASK.spade]: {
    rate: 0,
    duty: 1,
    rise: 1,
    lag: 0,
    right: [pose(1.218, 0.089, -0.159, 1.931), pose(0.008, -0.075, -0.08, 0.371)],
    left: [pose(-1.077, -0.328, -0.031, 0), pose(-1.204, -0.28, -0.022, 0)],
    lean: [0.5, 0.08],
    knee: [0.42, 0.08],
    head: [0.1, 0],
    turn: [0, 0],
  },
};

/**
 * The share of a task's turn (the scythe's sweep, the sower's arc) the client turns the whole
 * figure by; the rig turns the rest through the spine, so the feet stay planted while the shoulders
 * swing.
 */
export const TURN_HIPS = 0.25;

/** The task kinds in order, for the shader's chain and the tests. */
export const TASK_KINDS: readonly TaskKind[] = Object.values(TASK);

/**
 * A hand's place in its stroke, 0 at rest to 1 at the peak: `seconds` the clock, `seed` the figure's,
 * `lag` a share of a cycle behind. The twin of the shader's `qTaskBeat`.
 */
export function taskBeat(def: TaskDef, seconds: number, seed: number, lag = 0): number {
  const c = seconds * def.rate + seed * 0.159 - lag;
  const u = c - Math.floor(c);
  if (u >= def.duty) return 0;
  const v = u / def.duty;
  return v < def.rise ? smooth(0, def.rise, v) : 1 - smooth(def.rise, 1, v);
}

function smooth(a: number, b: number, x: number): number {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

/** The body's part of a task at a moment: the bow at the hips and the turn. `phase` drives a driven one. */
export function taskBody(
  kind: number,
  seconds: number,
  seed: number,
  phase = 0,
): { beat: number; lean: number; turn: number } {
  const def = TASKS[kind as TaskKind] ?? TASKS[TASK.cast];
  const beat = def.rate > 0 ? taskBeat(def, seconds, seed) : Math.min(1, Math.max(0, phase));
  return {
    beat,
    lean: def.lean[0] + (def.lean[1] - def.lean[0]) * beat,
    turn: def.turn[0] + (def.turn[1] - def.turn[0]) * beat,
  };
}

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const v4 = (p: ArmPose): string => `vec4(${f(p.ax)}, ${f(p.ay)}, ${f(p.az)}, ${f(p.elbow)})`;

/** The beat as GLSL (`qTaskBeat`), beside the walk's functions. */
export function taskBeatGlsl(): string {
  return /* glsl */ `
float qTaskBeat(float c, float duty, float rise) {
  float u = fract(c);
  float v = u / duty;
  float up = smoothstep(0.0, rise, v);
  float down = 1.0 - smoothstep(rise, 1.0, v);
  return u >= duty ? 0.0 : (v < rise ? up : down);
}
`;
}

/**
 * The table as GLSL for `qRigSetup`: sets the right and the left hands' poses (`tRa`, `tRb`, `tLa`,
 * `tLb`, each `vec4(ax, ay, az, elbow)`), their beats (`tBeat`, `tBeatL`), and `wLean`, `tKnee` and
 * `tHead` from `kind`, `t` and `seed`, or from the motion's phase `ph` for a driven one.
 */
export function taskGlsl(): string {
  const rows = TASK_KINDS.map((k, i) => {
    const d = TASKS[k];
    const test =
      i === TASK_KINDS.length - 1 ? 'else' : `${i === 0 ? 'if' : 'else if'} (kind < ${f(k + 0.5)})`;
    return `${test} { tRate = ${f(d.rate)}; tDuty = ${f(d.duty)}; tRise = ${f(d.rise)}; tLag = ${f(d.lag)}; tRa = ${v4(d.right[0])}; tRb = ${v4(d.right[1])}; tLa = ${v4(d.left[0])}; tLb = ${v4(d.left[1])}; tLeanAB = vec2(${f(d.lean[0])}, ${f(d.lean[1])}); tKneeAB = vec2(${f(d.knee[0])}, ${f(d.knee[1])}); tHeadAB = vec2(${f(d.head[0])}, ${f(d.head[1])}); tTurnAB = vec2(${f(d.turn[0])}, ${f(d.turn[1])});${d.grip ? ` tGrip = vec3(${d.grip.map(f).join(', ')});` : ''} }`;
  });
  return `${rows.join('\n    ')}
    tBeat = tRate > 0.0 ? qTaskBeat(t * tRate + seed * 0.159, tDuty, tRise) : clamp(ph, 0.0, 1.0);
    tBeatL = tRate > 0.0 ? qTaskBeat(t * tRate + seed * 0.159 - tLag, tDuty, tRise) : tBeat;
    wLean = mix(tLeanAB.x, tLeanAB.y, tBeat);`;
}

/**
 * How far a sleeper's body is laid back (radians, negative is back), by `SLEEP` kind: sat
 * against a trunk, or flat on the grass. The client leans the body by it; the rig turns the legs to
 * lie along the ground.
 */
export const SLEEP_LEAN: readonly [number, number] = [-0.4, -1.5];

/**
 * How far a sleeper's body sits above where it stands, figure units, by `SLEEP` kind: the hips on
 * the ground against a trunk; the back on the grass lying flat.
 */
export const SLEEP_LIFT: readonly [number, number] = [-0.093, 0.022];

/** The legs of `MOTION.sleep` for the rig: out along the ground whichever way the body is laid. */
export function sleepLegsGlsl(): string {
  // Against a trunk the thighs turn forward by what the body's lean leaves of a right angle; flat,
  // they lie on along the body.
  const trunk = Number((-Math.PI / 2 - SLEEP_LEAN[0]).toFixed(3));
  return `knee = 0.06 + sin(t * 0.3 + seed + side) * 0.02;
      qAx = (kind < 0.5 ? ${f(trunk)} : -0.05) - knee * Q_SHIN_SHARE;
      qAz = side * 0.06;`;
}

/** The hem's turn for a sleeper, so it lies along the legs. */
export function sleepHemGlsl(): string {
  return `(kind < 0.5 ? ${f(Number((Math.PI / 2 + SLEEP_LEAN[0]).toFixed(3)))} : 0.05)`;
}

/**
 * Where a point of the figure's frame, held in the right or the left hand in `pose`, is on the
 * hanging arm: the inverse of `armPoint`, so a kit can build a tool on the forearm in the pose it is
 * used in and the rig carries it there.
 */
export function armRest(
  side: 1 | -1,
  pose: Readonly<ArmPose>,
  at: readonly [number, number, number],
): [number, number, number] {
  const shoulder = RIG_PIVOTS[side > 0 ? RIG.armL : RIG.armR];
  const elbow = RIG_PIVOTS[side > 0 ? RIG.forearmL : RIG.forearmR];
  const rx = (y: number, z: number, a: number): [number, number] => [
    y * Math.cos(a) - z * Math.sin(a),
    y * Math.sin(a) + z * Math.cos(a),
  ];
  let x = at[0] - shoulder[0];
  let y = at[1] - shoulder[1];
  let z = at[2] - shoulder[2];
  // Undo y, then z, then x (armPoint turns x, then z, then y).
  const cy = Math.cos(-pose.ay);
  const sy = Math.sin(-pose.ay);
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  const cz = Math.cos(-pose.az);
  const sz = Math.sin(-pose.az);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  [y, z] = rx(y, z, -pose.ax);
  x += shoulder[0] - elbow[0];
  y += shoulder[1] - elbow[1];
  z += shoulder[2] - elbow[2];
  [y, z] = rx(y, z, pose.elbow);
  return [x + elbow[0], y + elbow[1], z + elbow[2]];
}
