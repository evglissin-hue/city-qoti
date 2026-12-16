// P7 slices (P7.0): the town's wish memory, Village projects and the County Show
// (src/contracts/community.ts). A fresh valley, sandbox or standard, starts them empty.
import type { TurnOutState, WorldState } from '../contracts';

/** How many years of County Show results a valley keeps (the oldest goes first). */
export const SHOW_YEARS_KEPT = 8;

/** P12 (P12.0): no turn-out called, and none ever. */
export function emptyTurnOut(): TurnOutState {
  return { active: null, lastSeason: -1 };
}

/** The P7 slices of a fresh WorldState. */
export function emptyCommunitySlices(): Pick<WorldState, 'wishMemory' | 'projects' | 'show'> {
  return {
    wishMemory: [],
    projects: { active: null, done: [], turnOut: emptyTurnOut() },
    show: { results: [] },
  };
}
