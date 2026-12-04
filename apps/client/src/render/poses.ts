// P5 (the master's contract for the wave, docs/build/cycle-p5-richness.md): a resident staged in a
// scene the client draws, over the sim's own position and motion. The festival's dance (P4G) is the
// first; P5E's small doings by the hour and P5G's moments add theirs through the registry
// (`poseProviders.ts`, one line each). Providers are asked in priority order and the first pose
// wins; the agents layer eases a resident into it and back out. Looks only: a provider reads the
// shared Mirror, so both players see the same scene, and it never writes sim state.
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
}

/** What every provider reads in a frame (one object, refilled each frame). */
export interface PoseFrame {
  mirror: Mirror;
  /** The local clock in seconds: for smooth motion only, it is not shared between the two players. */
  now: number;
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
