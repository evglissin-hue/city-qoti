// The views of docs/spec/23-two-at-the-table.md that are their slice, copied as it stands: the things that
// take two; and the card, the walk and the wilds, which add what is worked out from the
// rest of the state. The hand's, the meeting's and the riddle's have files of their own (./hand.ts,
// ./meeting.ts, ./riddle.ts).
import type { DuetsView, TableView, WalkView, WildsView, WorldState } from '../contracts';

/** A deep copy of a slice (plain JSON values), so a view never shares state. */
function copy<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function tableView(state: WorldState): TableView {
  const t = state.table;
  return {
    day: t.day,
    lines: copy(t.lines),
    clear: t.lines.length > 0 && t.lines.every((l) => l.done !== undefined),
    clearDays: t.clearSeason.days,
    opened: copy(t.opened),
  };
}

export function walkView(state: WorldState): WalkView {
  const w = state.walk;
  return {
    now: copy(w.now),
    last: copy(w.last),
    noticed: copy(w.noticed),
    sights: [],
    walks: w.walks,
    putRight: w.putRight,
  };
}

export { riddleView } from './riddle';
export { handView } from './hand';

export function wildsView(state: WorldState): WildsView {
  return { powers: [], moves: [], past: copy(state.wilds.past) };
}

export function duetsView(state: WorldState): DuetsView {
  return copy(state.duets);
}
