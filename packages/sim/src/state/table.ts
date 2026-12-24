// The slices of docs/spec/23-two-at-the-table.md (save version 15; src/contracts/{table,walk,keepsakes,
// riddle,meeting,hand,wilds,duets}.ts). A fresh valley, sandbox or standard, has nothing on the table,
// no walk taken, nothing remembered, no riddle, no petition, no hand dealt, no regard from the river,
// the wood or the hill, and nothing done together yet. `migrate15.ts` gives an older valley the same.
import type { WorldState } from '../contracts';

export type TableSlices = Pick<
  WorldState,
  'table' | 'walk' | 'keepsakes' | 'riddle' | 'meeting' | 'hand' | 'wilds' | 'duets'
>;

/** The slices of a fresh WorldState. */
export function emptyTableSlices(): TableSlices {
  return {
    table: {
      day: -1,
      lines: [],
      aside: [],
      lately: [],
      opened: [],
      stamped: 0,
      clear: 0,
      clearSeason: { season: 0, days: 0 },
      cleared: -1,
    },
    walk: { now: null, last: null, noticed: [], next: 1, walks: 0, putRight: 0, told: -1 },
    keepsakes: { orphans: [], written: 0, lost: 0, lately: [] },
    riddle: { now: null, past: [], owed: [] },
    meeting: { now: null, settled: [], heard: [], back: null },
    hand: { draft: null, season: null, past: [], seen: [] },
    wilds: { regard: [0, 0, 0], pending: [0, 0, 0], deeds: [], moves: [], past: [], bed: [], laidBy: [] },
    duets: { now: null, over: null, ready: [], done: [], came: 0 },
  };
}
