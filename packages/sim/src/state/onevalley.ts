// P12 slice (P12.0, save version 13): one valley (src/contracts/onevalley.ts). A fresh valley, sandbox
// or standard, starts with no marks; the turn-out lives on `projects` (state/community.ts) and the
// goods shipped and put first on the carrier (state/zones.ts).
import { MARK_KINDS } from '../constants';
import type { Mark, MarkKind, WorldState } from '../contracts';

/** The P12 slice of a fresh WorldState. */
export function emptyOneValleySlices(): Pick<WorldState, 'marks'> {
  return { marks: [] };
}

/** The valley's mark of a kind, or undefined while that trouble has cost it nothing. */
export function markOf(state: WorldState, kind: MarkKind): Mark | undefined {
  for (const m of state.marks) if (m.kind === kind) return m;
  return undefined;
}

/** Keeps `state.marks` in MARK_KINDS order (call after adding one). */
export function sortMarks(state: WorldState): void {
  state.marks.sort((a, b) => MARK_KINDS.indexOf(a.kind) - MARK_KINDS.indexOf(b.kind));
}
