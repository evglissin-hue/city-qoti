// What the town has settled at its meetings (docs/spec/23-two-at-the-table.md, 5), as the modules ask that
// already draw or sound the thing a custom bends: the bell, the lamps, the shutters, the carts.
import type { MeetingView, SettledCustom } from '@qoti/sim';

/** The slice of the Mirror it reads; a reader without one has settled nothing. */
export interface SettledReads {
  readonly meeting?: { readonly value: MeetingView | null };
}

/** The settled custom with this id, or undefined. */
export function customIn(m: SettledReads, id: string): SettledCustom | undefined {
  return m.meeting?.value?.settled.find((c) => c.id === id);
}
