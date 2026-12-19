// The state slice (save version 12): gatherings (src/contracts/gatherings.ts). A fresh valley, sandbox
// or standard, starts with none and nothing held.
import type { GatheringsState, WorldState } from '../contracts';

export function emptyGatherings(): GatheringsState {
  return { list: [], last: [], firsts: [] };
}

/** The P9 slice of a fresh WorldState. */
export function emptyGatheringsSlices(): Pick<WorldState, 'gatherings'> {
  return { gatherings: emptyGatherings() };
}
