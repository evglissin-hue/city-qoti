// P4A: what the peek card is looking at. The inspect tool sets it after the pointer rests on a
// building or a resident, and clears it when the pointer moves on, a key is pressed or a tool is
// chosen. A module-level signal: the tool and the panel meet here without a new session contract.
import { signal } from '@preact/signals';

export interface PeekTarget {
  kind: 'building' | 'resident';
  id: number;
  /** Where the pointer rests, in client pixels. */
  x: number;
  y: number;
}

/** After this long (ms) at rest the peek card shows. */
export const PEEK_DWELL = 450;

export const peek = signal<PeekTarget | null>(null);

export function clearPeek(): void {
  if (peek.value) peek.value = null;
}
