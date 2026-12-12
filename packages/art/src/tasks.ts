// P9J: the things people do with their hands (fishing, the well, the woodpile, the fields, a fire),
// said once. Each task is a stroke between two arm poses for each hand, with the body's bow at the
// hips, the knees, the head and a turn of the whole figure riding the same beat. The table below is
// written into the resident shader (`taskGlsl`, one branch for every task) and read by the client
// (`taskBeat`, `taskBody`), so the body the client leans and the arms the rig turns cannot part. A
// tool in the hand is built in the pose it is held in (`armRest` takes a point of that pose back to
// the hanging arm, where the kit builds it on the forearm), so the grip stays on the handle.
import { RIG, RIG_PIVOTS } from './rig';
import type { ArmPose } from './walk';

/**
 * P9J: the kinds of `MOTION.task`: what is being done. Some take a tool in the right hand (the kit's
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
} as const;
export type TaskKind = (typeof TASK)[keyof typeof TASK];

/** One task's stroke: two arm poses a hand, and the body's part, from `a` (rest) to `b` (the stroke's peak). */
export interface TaskDef {
  /** Strokes a second. */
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
}

const pose = (ax: number, ay: number, az: number, elbow: number): ArmPose => ({ ax, ay, az, elbow });
const still = (p: ArmPose): readonly [ArmPose, ArmPose] => [p, p];
/** The left arm hanging easy, the way it does standing. */
const EASY_L = pose(0, 0, 0.05, 0.25);

/**
 * The hands' poses were solved with `armPoint` for where each hand should be (and, for a tool held
 * in both, the left hand on the tool's own grip in both poses: `tasks.test.ts` holds them there).
 */
export const TASKS: Readonly<Record<TaskKind, TaskDef>> = {
  [TASK.cast]: {
    rate: 0.1,
    duty: 0.22,
    rise: 0.45,
    lag: 0,
    right: [pose(-0.38, 0.2, 0, 0.89), pose(-2.48, 0.27, 0.05, 1.57)],
    left: still(EASY_L),
    lean: [0.04, -0.02],
    knee: [0.1, 0.12],
    head: [0.12, -0.08],
    turn: [0, 0],
  },
  [TASK.scatter]: {
    rate: 0.25,
    duty: 0.4,
    rise: 0.5,
    lag: 0,
    right: [pose(0.04, -0.06, 0, 0.82), pose(-1.15, 0, 0.08, 0)],
    left: still(pose(-0.19, -0.46, -0.01, 1.09)),
    lean: [0.08, 0.12],
    knee: [0.1, 0.16],
    head: [0.25, 0.18],
    turn: [0, 0],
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
    turn: [0, 0],
  },
  [TASK.snip]: {
    rate: 0.5,
    duty: 0.5,
    rise: 0.5,
    lag: 0,
    right: [pose(-0.85, 0.49, -0.18, 0.53), pose(-0.85, 0.62, -0.18, 0.6)],
    left: still(pose(-1.05, -0.52, 0.17, 0)),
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
    right: [pose(-1.29, 0.56, 0.25, 0.86), pose(-0.99, 0.6, -0.14, 0)],
    left: [pose(-1.29, -0.56, -0.25, 0.86), pose(-0.99, -0.6, 0.14, 0)],
    lean: [0.05, 0.12],
    knee: [0.1, 0.18],
    head: [0.2, 0.25],
    turn: [0, 0],
  },
  [TASK.chop]: {
    rate: 0.42,
    duty: 0.6,
    rise: 0.72,
    lag: 0,
    right: [pose(-0.87, 0.57, -0.13, 0), pose(-2.09, 0.31, 0.04, 1.93)],
    // P11A: the left hand solved again for the new arm (its shoulder is nearer the middle).
    left: [pose(-0.17, -0.66, -0.15, 1.33), pose(-1.34, -1.42, -0.05, 1.46)],
    lean: [0.24, 0.02],
    knee: [0.2, 0.12],
    head: [0.3, 0],
    turn: [0, 0],
  },
  [TASK.saw]: {
    rate: 1.1,
    duty: 1,
    rise: 0.5,
    lag: 0,
    // P9J: the teeth ride level along the plank on the sawhorse (`SAWHORSE_TOP`) through the stroke.
    right: [pose(0.17, 0.2, 0, 1.39), pose(-0.94, 0.1, 0, 0.2)],
    left: still(pose(-0.77, -0.15, 0, 0)),
    lean: [0.15, 0.18],
    knee: [0.15, 0.15],
    head: [0.35, 0.35],
    turn: [0, 0],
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
    turn: [-0.1, 0.15],
  },
  [TASK.hoe]: {
    rate: 0.7,
    duty: 1,
    rise: 0.6,
    lag: 0,
    right: [pose(-0.6, 0.4, -0.06, 1.17), pose(-0.89, 0.34, 0.03, 0)],
    // P11A: the left hand solved again for the new arm.
    left: [pose(-0.42, -0.8, -0.37, 1.29), pose(-0.45, -0.78, -0.2, 1.09)],
    lean: [0.16, 0.26],
    knee: [0.15, 0.25],
    head: [0.3, 0.4],
    turn: [0, 0],
  },
  [TASK.scythe]: {
    rate: 0.35,
    duty: 1,
    rise: 0.5,
    lag: 0,
    right: still(pose(-0.81, 0.33, -0.09, 0)),
    // P11A: the left hand solved again for the new arm.
    left: still(pose(-0.25, -0.17, -0.09, 1.67)),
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
    right: [pose(-0.78, -0.58, 0.13, 0), pose(-0.83, 0.5, 0, 0)],
    left: [pose(-0.75, 0.17, 0.29, 0), pose(-0.83, -0.5, 0, 0)],
    lean: [0.55, 0.62],
    knee: [0.25, 0.3],
    head: [0.35, 0.35],
    turn: [0, 0],
  },
  [TASK.warm]: {
    rate: 0.12,
    duty: 0.35,
    rise: 0.5,
    lag: 0,
    right: [pose(-1.27, 0.21, 0.11, 0), pose(-1.28, 0.41, 0.11, 0)],
    left: [pose(-1.27, -0.21, -0.11, 0), pose(-1.28, -0.41, -0.11, 0)],
    lean: [0.06, 0.06],
    knee: [0.08, 0.08],
    head: [0.05, 0.05],
    turn: [0, 0],
  },
  [TASK.browse]: {
    rate: 0.11,
    duty: 0.45,
    rise: 0.5,
    lag: 0,
    right: still(pose(0.05, 0, -0.06, 0.25)),
    left: [EASY_L, pose(-0.9, -0.2, 0.05, 0.6)],
    lean: [0.03, 0.1],
    knee: [0.06, 0.08],
    head: [0.15, 0.25],
    turn: [0, 0],
  },
};

/**
 * P11C: the share of a task's turn (the scythe's sweep, the sower's arc) the client turns the whole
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

/** The body's part of a task at a moment: the bow at the hips and the turn. */
export function taskBody(
  kind: number,
  seconds: number,
  seed: number,
): { beat: number; lean: number; turn: number } {
  const def = TASKS[kind as TaskKind] ?? TASKS[TASK.cast];
  const beat = taskBeat(def, seconds, seed);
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
 * `tHead` from `kind`, `t` and `seed`.
 */
export function taskGlsl(): string {
  const rows = TASK_KINDS.map((k, i) => {
    const d = TASKS[k];
    const test =
      i === TASK_KINDS.length - 1 ? 'else' : `${i === 0 ? 'if' : 'else if'} (kind < ${f(k + 0.5)})`;
    return `${test} { tRate = ${f(d.rate)}; tDuty = ${f(d.duty)}; tRise = ${f(d.rise)}; tLag = ${f(d.lag)}; tRa = ${v4(d.right[0])}; tRb = ${v4(d.right[1])}; tLa = ${v4(d.left[0])}; tLb = ${v4(d.left[1])}; tLeanAB = vec2(${f(d.lean[0])}, ${f(d.lean[1])}); tKneeAB = vec2(${f(d.knee[0])}, ${f(d.knee[1])}); tHeadAB = vec2(${f(d.head[0])}, ${f(d.head[1])}); tTurnAB = vec2(${f(d.turn[0])}, ${f(d.turn[1])}); }`;
  });
  return `${rows.join('\n    ')}
    tBeat = qTaskBeat(t * tRate + seed * 0.159, tDuty, tRise);
    tBeatL = qTaskBeat(t * tRate + seed * 0.159 - tLag, tDuty, tRise);
    wLean = mix(tLeanAB.x, tLeanAB.y, tBeat);`;
}

/**
 * P9J: how far a sleeper's body is laid back (radians, negative is back), by `SLEEP` kind: sat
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
