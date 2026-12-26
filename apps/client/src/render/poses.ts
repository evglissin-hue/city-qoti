// A resident staged in a scene the client draws, over the sim's own position and motion. The
// festival's dance is the first; P5E's small doings by the hour and P5G's moments add theirs
// through the registry (`poseProviders.ts`, one line each). Providers are asked in priority order
// and the first pose wins; the agents layer eases a resident into it and back out. Looks only: a
// provider reads the shared Mirror, so both players see the same scene, and it never writes sim
// state.
import type { ExtraKind, PropKind } from '@qoti/art';
import type { Mirror } from '../state/mirror';

/** Where a staged resident stands and what the rig plays there. */
export interface StagedPose {
  /** World position, in tiles. */
  x: number;
  z: number;
  /** Facing, in radians (the agents layer's heading). */
  heading: number;
  /** The rig's motion: an `AgentAnim` from `@qoti/sim` (walk, work, ...) or a `MOTION` id from `@qoti/art`. */
  motion: number;
  /** Radians into the motion's cycle. */
  phase: number;
  /** The motion's kind: a trade's work motion, or the band's instrument (0 fiddle, 1 accordion, 2 drum). */
  kind?: number;
  /** Tiles off the ground (a hop). */
  lift?: number;
  /** A lean that replaces the motion's own (negative leans back, as the finale's look up). */
  lean?: number;
  /** Hands joined in a ring (`DANCE.ring` in @qoti/art): how far they are raised over the head, 0 to 1. */
  raise?: number;
  /**
   * In a talk the scene stages (render/chat.ts), how far through a phrase whoever has the word is (the `kind` its gesture), or
   * how the one who listens does, standing (`Say.heed`), 0 to 1.
   */
  through?: number;
  /**
   * Pieces worn for the scene on top of the resident's own clothes (a wedding's
   * flower crown, bouquet, buttonhole; a child's knit hat and scarf in the snow), over or in place
   * of their own: a head piece replaces their hat, a scarf their scarf. The rig carries them as it
   * does the everyday extras.
   */
  wear?: readonly ExtraKind[];
  /** Something held for the scene (a broom, a pipe, laundry), drawn with the figure. */
  prop?: PropKind;
  /** The cloth color for `wear` (hex); pieces with colors of their own ignore it. */
  wearTint?: number;
  /**
   * A seated pose that is not the resident's own sit on a bench (a picnic guest, a
   * tea party's), so no habit's paper or pipe comes out with it.
   */
  noHabit?: boolean;
  /**
   * A piece on the ground that goes with the work (the sawyer's sawhorse), drawn at
   * the figure's place, facing and scale but not with its arm or its bow, so it stays put.
   */
  ground?: PropKind;
}

/**
 * A resident the sim has indoors (so not in its agent frame) that a provider draws outdoors this
 * frame: a doorstep chore, a moment's guests. The agents layer adds them to the frame standing at
 * (x, z), and the same provider's `pose` stages them. Ids already outdoors are ignored.
 */
export interface ExtraFigure {
  id: number;
  /** World position (tiles) and facing (radians). */
  x: number;
  z: number;
  heading: number;
}

/** What every provider reads in a frame (one object, refilled each frame). */
export interface PoseFrame {
  mirror: Mirror;
  /**
   * The town's own time in seconds (townTime.ts), held while the game is paused: for smooth motion only, it is not
   * shared between the two players.
   */
  now: number;
  /** The page's clock in seconds as the band keeps it, held through a pause too (festivalDance.ts); `now` without it. */
  beat?: number;
  /** Whether a resident out of doors is drawn where the sim has them by now, or is still on their way (pace.ts). */
  there?(id: number): boolean;
  /** The residents in the sim's agent frame (outdoors) this frame; the rest are indoors. */
  outdoors: ReadonlySet<number>;
}

export interface PoseProvider {
  /** Its id; the registry lists providers in alphabetical order by id. */
  readonly id: string;
  /**
   * Lower is asked first: the festival (0) outranks a moment such as a wedding walk (10), which
   * outranks a doing by the hour (20).
   */
  readonly priority: number;
  /** Once a frame, before any resident: whether it may pose anyone this frame (a cheap skip). */
  frame(f: PoseFrame): boolean;
  /** The pose for one resident (never a baby) at its unstaged position this frame, or null. */
  pose(id: number, x: number, z: number, f: PoseFrame): StagedPose | null;
  /**
   * Residents the sim has indoors that this provider draws outdoors this frame (never a baby): push
   * them onto `out`. Each must then get a pose from this provider's `pose`, or it stands idle.
   */
  extras?(f: PoseFrame, out: ExtraFigure[]): void;
}

/**
 * The sim's agent frame (`stride` numbers a resident: id, x, z, level, heading, anim, carry, flags,
 * ...) with the extra figures appended as standing residents, each once and never one already in
 * `outdoors` (which gains their ids). Returns `frame` itself when nothing is added; otherwise a view
 * into `scratch.data`, grown when too small.
 */
export function appendExtras(
  frame: Float32Array,
  extras: readonly ExtraFigure[],
  outdoors: Set<number>,
  stride: number,
  idleAnim: number,
  level: (x: number, z: number) => number,
  scratch: { data: Float32Array },
): Float32Array {
  if (extras.length === 0) return frame;
  const size = frame.length + extras.length * stride;
  if (scratch.data.length < size) scratch.data = new Float32Array(size * 2);
  const out = scratch.data;
  out.set(frame);
  let o = frame.length;
  for (const e of extras) {
    if (outdoors.has(e.id)) continue;
    outdoors.add(e.id);
    out.fill(0, o, o + stride);
    out[o] = e.id;
    out[o + 1] = e.x;
    out[o + 2] = e.z;
    out[o + 3] = level(Math.floor(e.x), Math.floor(e.z));
    out[o + 4] = e.heading;
    out[o + 5] = idleAnim;
    o += stride;
  }
  return o === frame.length ? frame : out.subarray(0, o);
}

/** The providers in the order they are asked: by priority, then by id. */
export function poseOrder(providers: readonly PoseProvider[]): PoseProvider[] {
  return [...providers].sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The first pose any of the providers (already in order) gives a resident, or null. */
export function stagedPose(
  providers: readonly PoseProvider[],
  id: number,
  x: number,
  z: number,
  f: PoseFrame,
): StagedPose | null {
  for (const p of providers) {
    const pose = p.pose(id, x, z, f);
    if (pose) return pose;
  }
  return null;
}
