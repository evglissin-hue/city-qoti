// Save version 14 to 15 (two at the table; docs/spec/21-networking-and-saves.md, Version changes).
// Frozen: it must turn a version 14 save into exactly what version 15 holds, whatever later cycles
// change in the systems or the content, so it reads no system code and no content. Idempotent: a slice
// already present is left alone.
//
// What it does: gives the valley the eight slices of docs/spec/23-two-at-the-table.md, all empty. A
// valley already a Village or more has each feature open in its own time (`table.opened`), and no place
// remembers anything yet: what happened before was not written down.
import type { SaveObject } from './version';

export function migrate14to15(save: SaveObject): SaveObject {
  return {
    ...save,
    saveVersion: 15,
    table: save.table ?? {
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
    walk: save.walk ?? { now: null, last: null, noticed: [], next: 1, walks: 0, putRight: 0, told: -1 },
    keepsakes: save.keepsakes ?? { orphans: [], written: 0, lost: 0, lately: [] },
    riddle: save.riddle ?? { now: null, past: [], owed: [] },
    meeting: save.meeting ?? { now: null, settled: [], heard: [], back: null },
    hand: save.hand ?? { draft: null, season: null, past: [], seen: [] },
    wilds: save.wilds ?? {
      regard: [0, 0, 0],
      pending: [0, 0, 0],
      deeds: [],
      moves: [],
      past: [],
      bed: [],
      laidBy: [],
    },
    duets: save.duets ?? { now: null, over: null, ready: [], done: [], came: 0 },
  };
}
