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
  /** Seated on the ground with the knees up, rounded over them: the hands on the knees. */
  ground: held(1, { ax: -0.265, ay: -0.29, az: 0.097, elbow: 1.566 }, [0.022, 0.178, 0.062], [0.16, 0, 0]),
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
} as const satisfies Record<string, HeldPose>;

/** Where the fiddle rests under the chin, on the left collarbone (the fiddle runs from here to `HELD.fiddle.at`). */
export const FIDDLE_CHIN: V3 = [0.024, 0.2195, 0.017];
