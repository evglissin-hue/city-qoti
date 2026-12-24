// The view of docs/spec/23-two-at-the-table.md that is its slice, copied as it stands, and what is worked out
// from the rest of the state: the card. The others have files of their own (./hand.ts, ./meeting.ts,
// ./riddle.ts, ./walk.ts, ./wilds.ts, ./duets.ts).
import type { TableView, WorldState } from '../contracts';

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

export { walkView } from './walk';

export { riddleView } from './riddle';
export { handView } from './hand';

export { wildsView } from './wilds';

export { duetsView } from './duets';
