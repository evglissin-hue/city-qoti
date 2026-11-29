// P4 (the master's stub, filled by P4G): where a resident at a live festival stands and how they move
// while the band plays. Client only and deterministic from the resident's id, the festival's site and
// the clock, so both seats see the same dance; the sim never hears of it (as the C4P motions).
// P4F's agents layer asks `festivalPose` for each full-detail resident while a festival is live and
// plays the motion it names; P4G's audio side sets the band's beat with `setFestivalBeat`.
import type { FestivalView } from '@qoti/sim';

/** The band's pulse: beats a minute and a downbeat's time on the same clock as `nowSec`. */
export interface FestivalBeat {
  bpm: number;
  t0: number;
}

let beat: FestivalBeat | null = null;

/** Set by the audio side while the festival band plays; null when it stops (the dance keeps a steady 116). */
export function setFestivalBeat(next: FestivalBeat | null): void {
  beat = next;
}

/** The band's beat, or null when no band is playing. */
export function festivalBeat(): FestivalBeat | null {
  return beat;
}

/** What a resident does at the festival: dance in a ring, clap at the edge, or play in the band. */
export type FestivalMotion = 'dance' | 'clap' | 'play';

export interface FestivalPose {
  /** Where they stand, in tiles (world x and z). */
  x: number;
  z: number;
  /** Facing, radians, as the agents layer's heading. */
  heading: number;
  motion: FestivalMotion;
  /** Where in the motion's cycle they are, 0 to 1 (a step, a clap, a bow). */
  phase: number;
  /** A small hop or lift off the ground, in tiles. */
  lift: number;
  /** For `play`: which instrument (0 fiddle, 1 accordion, 2 drum). */
  instrument?: number;
}

/**
 * The pose for resident `id` standing at (x, z) at `nowSec`, or null when they are not at a live
 * festival's site (they then walk, sit and talk as usual). The stub returns null: P4G fills it.
 */
export function festivalPose(
  _id: number,
  _x: number,
  _z: number,
  _nowSec: number,
  _festival: FestivalView | null,
): FestivalPose | null {
  return null;
}
