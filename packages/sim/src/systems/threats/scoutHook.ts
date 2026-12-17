// The scout's readers for the views (P12C), as scout.ts registers them. A leaf with no imports of its
// own (gapHook.ts's pattern): the edition, the threat view and the agent frame read the scout through
// it, so those views never import the raids' planner, whose imports run back through the views. The
// threats system loads scout.ts with the pipeline; unregistered, the scout is nowhere and says nothing.
import type { WorldState } from '../../contracts';

/** Where the scout is now (systems/threats/scout.ts, `scoutAt`). */
export interface ScoutSpot {
  x: number;
  z: number;
  tile: number;
  /** The way he faces, as a step (dx, dz). */
  heading: [number, number];
}

export interface ScoutReaders {
  at(state: WorldState): ScoutSpot | null;
  prints(state: WorldState): number[] | undefined;
  news(state: WorldState, day: number): string | null;
}

/** The registered readers; null until scout.ts loads. */
export const scoutHook: { readers: ScoutReaders | null } = { readers: null };
