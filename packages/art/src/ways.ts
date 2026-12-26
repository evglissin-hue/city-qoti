// How people walk apart from one another: ways one can name (the brisk one, the plodder, the prim one), not noise on
// one walk. A way is chosen for life by the client (`gaitTraits` in the client's render/gait.ts), and its numbers are
// here once: what the hips do (`hips`, which the client turns the whole figure by and the rig takes back out of the
// legs and the shoulders) and what the rig alone draws with them (the rest). The rig reads them from a small table of
// uniforms (`WAY_ROWS`), by the way's number in the instance's gait (`packPosture`).

/** The ways of walking, by number. 0 is the plain walk every other is a turn of. */
export const WAY = {
  plain: 0,
  /** Somebody with somewhere to be: long quick steps, bent elbows, leaning into it. */
  brisk: 1,
  /** No hurry at all: long lazy steps, loose arms, looking about. */
  stroller: 2,
  /** Heavy feet set down flat, the weight going from side to side over them. */
  plodder: 3,
  /** A spring in the step: up on the toes, the arms light. */
  light: 4,
  /** A sailor's roll: the feet apart, the whole trunk going over each. */
  roller: 5,
  /** Short neat steps on a line, the elbows in, little swing, very upright. */
  prim: 6,
  /** The chest out, the shoulders turning, the arms held off the sides. */
  swagger: 7,
  /** An old person's: careful, close to the ground, bent a little. */
  old: 8,
  /** A child's: high knees, arms everywhere, always looking at something. */
  child: 9,
} as const;
export type Way = (typeof WAY)[keyof typeof WAY];

/** What a way is to the rig. Angles are radians. */
export interface WayShape {
  /** The pelvis's turn with the leg and its drop to the swinging side, either way (the client's `twist` and `sway`). */
  hips: readonly [turn: number, drop: number];
  /** The chest's own turn the other way, and how far the trunk goes over the standing foot. */
  chest: number;
  over: number;
  /** The elbow's bend with the arm back, and how much more it closes as the arm comes forward. */
  elbow: readonly [rest: number, close: number];
  /** How far the arms are carried off the sides. */
  off: number;
  /** The foot's roll from heel to toe and its clearance, times the plain walk's; the swinging knee's fold, the same. */
  feet: number;
  knee: number;
  /** The toes' turn out, and the leg's own slant outward (below 0 the feet come down on a line). */
  toes: number;
  width: number;
  /** How far the hand is closed (`qGrip`). */
  grip: number;
  /** How much they look about as they go, 0 to 1. */
  look: number;
  /** The knees' bend all through the step (the client lets the hips down by it: `walkBody`). */
  bend: number;
  /** The back's bow forward (below 0 the chest is out), and how the head is carried on it (positive looks down). */
  bow: number;
  nod: number;
}

export const WAYS: Readonly<Record<Way, WayShape>> = {
  [WAY.plain]: {
    hips: [0.076, 0.042],
    chest: 0.07,
    over: 0.014,
    elbow: [0.26, 0.44],
    off: 0.012,
    feet: 1,
    knee: 1,
    toes: 0.12,
    width: 0,
    grip: 0.25,
    look: 0.35,
    bend: 0.02,
    bow: 0,
    nod: 0,
  },
  [WAY.brisk]: {
    hips: [0.09, 0.04],
    chest: 0.1,
    over: 0.008,
    elbow: [0.72, 0.6],
    off: 0.015,
    feet: 1.2,
    knee: 1.04,
    toes: 0.08,
    width: -0.01,
    grip: 0.6,
    look: 0.1,
    bend: 0.02,
    bow: 0.075,
    nod: 0.03,
  },
  [WAY.stroller]: {
    hips: [0.066, 0.052],
    chest: 0.05,
    over: 0.026,
    elbow: [0.12, 0.26],
    off: 0.024,
    feet: 0.95,
    knee: 0.88,
    toes: 0.18,
    width: 0.01,
    grip: 0.1,
    look: 1,
    bend: 0,
    bow: -0.055,
    nod: -0.04,
  },
  [WAY.plodder]: {
    hips: [0.045, 0.062],
    chest: 0.045,
    over: 0.075,
    elbow: [0.3, 0.2],
    off: 0.055,
    feet: 0.34,
    knee: 0.84,
    toes: 0.26,
    width: 0.04,
    grip: 0.4,
    look: 0.12,
    bend: 0.17,
    bow: 0.1,
    nod: 0.12,
  },
  [WAY.light]: {
    hips: [0.092, 0.038],
    chest: 0.085,
    over: 0.006,
    elbow: [0.38, 0.6],
    off: 0.05,
    feet: 1.5,
    knee: 1.26,
    toes: 0.1,
    width: -0.015,
    grip: -0.05,
    look: 0.5,
    bend: 0,
    bow: -0.03,
    nod: -0.03,
  },
  [WAY.roller]: {
    hips: [0.08, 0.082],
    chest: 0.055,
    over: 0.145,
    elbow: [0.34, 0.34],
    off: 0.1,
    feet: 0.85,
    knee: 0.92,
    toes: 0.25,
    width: 0.06,
    grip: 0.35,
    look: 0.4,
    bend: 0.08,
    bow: 0.01,
    nod: 0,
  },
  [WAY.prim]: {
    hips: [0.064, 0.03],
    chest: 0.024,
    over: 0.002,
    elbow: [0.98, 0.16],
    off: -0.004,
    feet: 1.05,
    knee: 0.96,
    toes: 0.04,
    width: -0.045,
    grip: 0.2,
    look: 0.2,
    bend: 0,
    bow: -0.04,
    nod: -0.06,
  },
  [WAY.swagger]: {
    hips: [0.1, 0.052],
    chest: 0.16,
    over: 0.036,
    elbow: [0.44, 0.3],
    off: 0.17,
    feet: 1.05,
    knee: 1,
    toes: 0.24,
    width: 0.035,
    grip: 0.5,
    look: 0.55,
    bend: 0.02,
    bow: -0.07,
    nod: -0.05,
  },
  [WAY.old]: {
    hips: [0.042, 0.034],
    chest: 0.03,
    over: 0.034,
    elbow: [0.56, 0.14],
    off: 0.045,
    feet: 0.42,
    knee: 0.68,
    toes: 0.18,
    width: 0.03,
    grip: 0.4,
    look: 0.28,
    bend: 0.2,
    bow: 0.09,
    nod: 0.06,
  },
  [WAY.child]: {
    hips: [0.1, 0.05],
    chest: 0.1,
    over: 0.034,
    elbow: [0.4, 0.62],
    off: 0.12,
    feet: 1.25,
    knee: 1.34,
    toes: 0.1,
    width: 0,
    grip: -0.05,
    look: 1,
    bend: 0.04,
    bow: 0.02,
    nod: -0.05,
  },
};

/** The ways in order of their numbers. */
export const WAY_IDS: readonly Way[] = Object.values(WAY);

/** A way's numbers, for one the rig is told (the plain walk for none). */
export function wayShape(way: number | undefined): WayShape {
  return WAYS[(way ?? WAY.plain) as Way] ?? WAYS[WAY.plain];
}

/**
 * The table as the rig's uniforms hold it, four rows of four numbers a way: hips' turn and drop, chest, over; the
 * elbow's two, off, grip; feet, knee, toes, width; look, bend, bow, nod.
 */
export const WAY_STRIDE = 4;
export const WAY_ROWS: readonly (readonly [number, number, number, number])[] = WAY_IDS.flatMap((w) => {
  const s = WAYS[w];
  return [
    [s.hips[0], s.hips[1], s.chest, s.over],
    [s.elbow[0], s.elbow[1], s.off, s.grip],
    [s.feet, s.knee, s.toes, s.width],
    [s.look, s.bend, s.bow, s.nod],
  ] as const;
});
