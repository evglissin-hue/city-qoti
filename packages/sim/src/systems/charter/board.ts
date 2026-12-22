// What the Charter board shows when no Charter is pinned to it. A leaf (content and the rank's
// Charter only), so the Charter view and the charter system both read it without importing each other.
import type { CharterDef } from '@qoti/content';
import { content } from '@qoti/content';
import type { WorldState } from '../../contracts';
import { charterFrom } from '../../state/village';

/** The Charter that granted the rank the valley holds, or undefined at Hamlet. */
export function heldCharter(state: WorldState): CharterDef | undefined {
  return content.charters.find((c) => c.rank === state.charter.rank);
}

/**
 * Why the board shows no Charter: 'seal' while the Charter just claimed waits for its trial's seal,
 * 'top' when it is sealed (or needs no seal) and content holds no Charter after it. Null while a
 * Charter is on the board, or the next one is due on the charter system's next pass.
 */
export function boardWaiting(state: WorldState): 'seal' | 'top' | null {
  if (state.charter.charter !== '') return null;
  const held = heldCharter(state);
  if (held?.trial && !state.charter.sealed?.includes(held.id)) return 'seal';
  return charterFrom(state.charter.rank) === '' ? 'top' : null;
}
