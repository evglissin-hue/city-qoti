// The arm poses that put a hand on something, said once. Each is solved with `armPoint` (walk.ts)
// for the new arm (its shoulder 0.031 from the middle, P11A) to a place in the figure's frame, its
// `at`, with the spine's bend the motion gives it (`spine`, radians: bow, lean, twist). The rig writes
// them into the resident shader (`armGlsl`), and `armPoses.test.ts` holds every hand to its place, so
// a body or a pose that moves cannot leave a hand off what it holds. A kit that builds a thing in a
// hand (a fiddle, a bundle) builds it at `at`.
import type { ArmPose } from './walk';

type V3 = readonly [number, number, number];

/** A held pose: the arm (`side` 1 the left, -1 the right), where its palm is, and the spine it is solved under. */
export interface HeldPose {
  side: 1 | -1;
  pose: Readonly<ArmPose>;
  at: V3;
  spine: V3;
}

const held = (side: 1 | -1, pose: ArmPose, at: V3, spine: V3 = [0, 0, 0]): HeldPose => ({
  side,
  pose,
  at,
  spine,
});

/**
 * The left arm's pose of each (the right is its mirror: `ay` and `az` turned round) where both hands
 * do the same; the right arm's own where only it does.
 */
export const HELD = {
  /** A bundle carried against the chest: the hands under its foot either side of the middle (`CARRY_AT`). */
  carry: held(1, { ax: -0.206, ay: -0.527, az: 0.233, elbow: 1.141 }, [0.017, 0.166, 0.058]),
  /** Seated on a bench, slouched a little: the hands on the thighs by the knees. */
  sit: held(1, { ax: -0.067, ay: -0.35, az: 0.092, elbow: 1.157 }, [0.024, 0.152, 0.05], [0.1, 0, 0]),
  /** Seated on the ground with the knees up and a hand at the mouth: the other hand on its knee. */
  ground: held(1, { ax: -0.153, ay: -0.397, az: 0.224, elbow: 2.008 }, [0.0205, 0.1965, 0.051], [0.12, 0, 0]),
  /** A crust or a cup at the mouth, in the right hand (it is the crust that is at the lips, not the hand), the elbow by the ribs. */
  bite: held(-1, { ax: -0.539, ay: 0.539, az: -0.688, elbow: 2.01 }, [-0.0069, 0.222, 0.0415]),
  /** The right hand to the hat's brim (a greeting, setting a hat straight): the elbow out and up. */
  hat: held(-1, { ax: -1.486, ay: -0.37, az: -0.659, elbow: 2.063 }, [-0.019, 0.25, 0.027]),
  /** The right hand over the eyes for a look at the sky, the back arched a little. */
  shade: held(-1, { ax: -1.495, ay: -0.243, az: -0.962, elbow: 1.747 }, [-0.006, 0.249, 0.034], [-0.1, 0, 0]),
  /** A clap: the hands meeting before the chest, and apart between claps. */
  clapIn: held(1, { ax: -0.361, ay: -0.666, az: 0.341, elbow: 1.331 }, [0.004, 0.18, 0.062], [0.09, 0, 0]),
  clapOut: held(1, { ax: -0.244, ay: -0.164, az: 0.105, elbow: 1.498 }, [0.03, 0.182, 0.06], [0.03, 0, 0]),
  /**
   * The fiddle: the left hand on its neck out to the left front at the shoulder's height, the elbow
   * under it (the fiddle runs from the chin, `FIDDLE_CHIN`, to this hand), and the right hand on the
   * bow before the chest at the middle of a stroke, both over the player's bow of 0.07.
   */
  fiddle: held(1, { ax: -0.916, ay: 0.422, az: 0.281, elbow: 1.206 }, [0.066, 0.212, 0.07], [0.07, 0, 0]),
  bow: held(-1, { ax: -0.384, ay: 0.501, az: -0.28, elbow: 1.913 }, [-0.012, 0.207, 0.052], [0.07, 0, 0]),
  /**
   * A concertina at the belly, the elbows bent by the ribs and the hands on its ends
   * (they draw it open and shut about this), over the player's bow of 0.07.
   */
  concertina: held(
    1,
    { ax: -0.213, ay: 0.134, az: -0.067, elbow: 1.503 },
    [0.042, 0.177, 0.058],
    [0.07, 0, 0],
  ),
  /**
   * A paper read seated (or held up standing): the elbows down by the ribs, the
   * forearms forward, a hand at each edge so the paper stands before the chest, not the face.
   */
  read: held(1, { ax: -0.154, ay: 0.176, az: -0.06, elbow: 1.502 }, [0.044, 0.175, 0.055], [0.05, 0, 0]),
  /**
   * Hands joined round a ring (`DANCE.ring`): out to the neighbor on either side at the hip's height, the elbows
   * easy, and up over the head as the ring closes on its middle. Two dancers whose middles are twice `ring.at[0]`
   * apart (figure units, side by side) have hold of each other.
   */
  ring: held(1, { ax: 0.159, ay: 0.247, az: 0.617, elbow: 0.83 }, [0.086, 0.152, 0.012], [0.03, 0, 0]),
  ringUp: held(1, { ax: -1.758, ay: 0.505, az: -0.517, elbow: 1.263 }, [0.082, 0.262, 0.02], [-0.04, 0, 0]),
  /** A ribbon from the maypole held up before the brow in the right hand (`DANCE.ribbon`): its end is at `ribbon.at`. */
  ribbon: held(
    -1,
    { ax: -1.951, ay: -0.719, az: -0.613, elbow: 1.098 },
    [-0.034, 0.272, 0.05],
    [-0.03, 0, 0],
  ),
  /** A hand held out low to whoever walks alongside: two whose middles are twice `partner.at[0]` apart have hold of each other. */
  partner: held(1, { ax: 0.368, ay: -0.052, az: 0.362, elbow: 0.782 }, [0.0655, 0.1375, 0.008]),
  /** A dancer's arm up, bent, the hand over the brow's height. */
  up: held(1, { ax: -1.645, ay: 1.601, az: 0.482, elbow: 1.699 }, [0.062, 0.262, 0.018]),
  /**
   * The ways of carrying one's arms (`MANNER` in materials.ts). Behind, the left hand holding the right low down, the
   * elbows back and not out (from in front, elbows that stand out are hands on hips); the arms folded, the right forearm under the left; the hands clasped below the belt; a hand
   * on the hip. (A hand in a pocket is `IN_POCKET`: it goes into the cloth.)
   */
  behindL: held(1, { ax: 0.301, ay: -1.263, az: -0.495, elbow: 0.885 }, [0.0055, 0.1405, -0.027]),
  behindR: held(-1, { ax: 0.193, ay: 1.17, az: 0.468, elbow: 0.665 }, [-0.0035, 0.136, -0.0245]),
  foldedL: held(1, { ax: -0.129, ay: -1.328, az: 0.443, elbow: 1.678 }, [-0.0165, 0.1905, 0.0295]),
  foldedR: held(-1, { ax: -0.096, ay: 1.415, az: -0.31, elbow: 1.416 }, [0.019, 0.1745, 0.0265]),
  claspedL: held(1, { ax: 0.08, ay: -0.999, az: 0.114, elbow: 1.11 }, [0.0045, 0.149, 0.0325]),
  claspedR: held(-1, { ax: 0.043, ay: 1.07, az: -0.103, elbow: 0.995 }, [-0.0025, 0.1455, 0.03]),
  onHip: held(1, { ax: 0.72, ay: -1.3, az: 0.05, elbow: 1.5 }, [0.0255, 0.1486, 0.0106]),
} as const satisfies Record<string, HeldPose>;

/**
 * A hand in a trouser pocket, the left (the right is its mirror): the palm where the wrist's own bend (`wrist`, as
 * `qWrist` in the rig) takes it, inside the cloth of the hip.
 */
export const IN_POCKET: HeldPose & { wrist: readonly [number, number] } = {
  ...held(1, { ax: 0.467, ay: -0.865, az: -0.136, elbow: 1.23 }, [0.0195, 0.1385, 0.0035]),
  wrist: [0, -0.55],
};

/**
 * What a hand says while its owner talks, each the left arm's (the right is its mirror) at the height of the
 * stroke. A gesture has a meaning: here is what I think (an open palm, or both), one and two and three (a finger
 * counted into the other palm), over there, who knows (a shrug), on my heart, and it was this big.
 */
export const SAID = {
  palm: held(1, { ax: -0.026, ay: -0.072, az: 0.116, elbow: 1.731 }, [0.0365, 0.1835, 0.05]),
  palms: held(1, { ax: -0.067, ay: -0.094, az: 0.328, elbow: 1.719 }, [0.041, 0.1875, 0.052]),
  cupped: held(1, { ax: 0.003, ay: -0.754, az: 0.281, elbow: 1.603 }, [0.009, 0.178, 0.047]),
  counts: held(1, { ax: -0.027, ay: -0.676, az: 0.242, elbow: 1.852 }, [0.01, 0.1905, 0.0445]),
  there: held(1, { ax: -0.617, ay: 0.394, az: -0.049, elbow: 1.362 }, [0.062, 0.2005, 0.062]),
  shrug: held(1, { ax: -0.068, ay: 0.522, az: 0.195, elbow: 1.723 }, [0.066, 0.186, 0.0385]),
  heart: held(1, { ax: 0.065, ay: -1.196, az: 0.316, elbow: 2.036 }, [-0.004, 0.1955, 0.0265]),
  wide: held(1, { ax: -0.125, ay: -0.11, az: 0.212, elbow: 1.743 }, [0.036, 0.19, 0.053]),
  wider: held(1, { ax: -0.225, ay: 0.267, az: 0.269, elbow: 1.724 }, [0.056, 0.195, 0.05]),
} as const satisfies Record<string, HeldPose>;

/**
 * The gestures of somebody talking (`MOTION.talk`'s kind, and `GESTURE_LEFT` more when the left hand leads): the client
 * chooses one for a phrase and says how far through it the talker is (`Gait.damp`), and the rig eases it in and out.
 */
export const GESTURE = {
  none: 0,
  palm: 1,
  palms: 2,
  count: 3,
  there: 4,
  shrug: 5,
  heart: 6,
  wide: 7,
} as const;
export type Gesture = (typeof GESTURE)[keyof typeof GESTURE];
export const GESTURE_LEFT = 8;

/**
 * Seated (`SEATED` and `SEATED_LOW` in materials.ts): where the hands are, under the spine each way of sitting has. On a
 * bench: on the thighs a little back from the knees for one who leans back; clasped between the knees with the elbows on them;
 * in the lap; on the seat's edge for a child. On the ground (the figure sits `SEAT_SINK` lower there than on a bench's
 * own height, the ground at `GROUND_Y`): round the shins; behind on the grass; on the knees; one on the grass at the side
 * and one in the lap.
 */
export const SEAT_SINK = 0.012;
export const GROUND_Y = 0.1235;
export const SEATS = {
  back: held(1, { ax: 0.115, ay: -0.603, az: 0.137, elbow: 1.073 }, [0.0225, 0.1525, 0.04], [-0.14, 0, 0]),
  elbows: held(1, { ax: -0.829, ay: -0.45, az: 0.444, elbow: 1.278 }, [0.0045, 0.151, 0.086], [0.75, 0, 0]),
  lapL: held(1, { ax: 0.121, ay: -1.005, az: 0.186, elbow: 1.297 }, [0.005, 0.1535, 0.0355], [0.08, 0, 0]),
  lapR: held(-1, { ax: 0.077, ay: 0.855, az: -0.042, elbow: 1.237 }, [-0.004, 0.151, 0.0335], [0.08, 0, 0]),
  edge: held(1, { ax: 0.404, ay: -0.607, az: 0.061, elbow: 0.913 }, [0.0345, 0.1315, 0.01], [0.12, 0, 0]),
  hugL: held(1, { ax: 0.298, ay: -1.716, az: 1.086, elbow: 0.85 }, [0.0055, 0.156, 0.0745], [0.32, 0, 0]),
  hugR: held(-1, { ax: -0.503, ay: 0.975, az: -0.794, elbow: 0.554 }, [-0.004, 0.1505, 0.0755], [0.32, 0, 0]),
  crossed: held(1, { ax: 0.368, ay: -0.246, az: 0.192, elbow: 1.557 }, [0.039, 0.1545, 0.034], [0.14, 0, 0]),
  lapSide: held(
    -1,
    { ax: 0.265, ay: 0.979, az: -0.172, elbow: 1.399 },
    [-0.012, 0.156, 0.032],
    [0.05, 0.18, 0],
  ),
} as const satisfies Record<string, HeldPose>;
/** The two that lean on the grass, with the wrist bent back so the palm lies on it. */
export const PROPPED = {
  behind: {
    ...held(1, { ax: -0.138, ay: 1.6, az: 0.347, elbow: 0.05 }, [0.0469, 0.1317, -0.0359], [-0.3, 0, 0]),
    wrist: [-1.2, 0],
    turn: 0.2,
  },
  side: {
    ...held(1, { ax: 0.398, ay: -0.316, az: 0.263, elbow: 0.673 }, [0.062, 0.1285, 0.004], [0.05, 0.18, 0]),
    wrist: [-1.1, 0],
    turn: -0.3,
  },
} as const satisfies Record<string, HeldPose & { wrist: readonly [number, number]; turn: number }>;

/** Where the fiddle rests under the chin, on the left collarbone (the fiddle runs from here to `HELD.fiddle.at`). */
export const FIDDLE_CHIN: V3 = [0.024, 0.2195, 0.017];
