// P4A: what the peek card is looking at. The inspect tool sets it after the pointer rests on a
// building or a resident, and clears it when the pointer moves on, a key is pressed or a tool is
// chosen. A module-level signal: the tool and the panel meet here without a new session contract.
// P8D: a sign over a building (any idle tool) and the ground kinds (the inspect tool) answer too.
import { signal } from '@preact/signals';
import type { GroundKind } from './peekWords';

export interface PeekTarget {
  /** P8D: 'sign' and the ground kinds added. */
  kind: 'building' | 'resident' | 'sign' | GroundKind;
  /**
   * The building or resident id; for a sign, its building; for a decor piece or a note, its id; for
   * a road, lot, field, water or tree, the tile index (z * size + x).
   */
  id: number;
  /** Where the pointer rests, in client pixels. */
  x: number;
  y: number;
  /** P8D: a sign standing for a merged group: every building in it (the lead first). */
  group?: number[];
}

/** After this long (ms) at rest the peek card shows. */
export const PEEK_DWELL = 450;

/** P8D: after this long (ms) at rest on a sign over a building, the sign's card shows. */
export const SIGN_DWELL = 350;

export const peek = signal<PeekTarget | null>(null);

export function clearPeek(): void {
  if (peek.value) peek.value = null;
}
