// Whose hands are on it (docs/spec/23-two-at-the-table.md, 8): a founder's, or a resident's who lent one.
import type { Duet, DuetHand, Resident, SeatId, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { residentName } from '../../view/hamlet';
import { seatName } from '../chronicle/text';

export type HandIndex = 0 | 1;
export const HANDS: readonly HandIndex[] = [0, 1];

/** Both hands are on it and it has begun: the clock goes no faster than the beat. */
export function handsOn(state: WorldState): boolean {
  return (state.duets.now?.count ?? -1) >= 0;
}

/** Which hand a seat has on it, or null. */
export function handOf(d: Duet, seat: SeatId): HandIndex | null {
  return d.hands[0] === seat ? 0 : d.hands[1] === seat ? 1 : null;
}

/** The seats with a hand on it, first hand first. */
export function seatsOn(d: Duet): SeatId[] {
  return d.hands.filter((h): h is SeatId => h !== null && h !== -1);
}

/** A hand whose own seat has dropped, or null while everybody is here. */
export function dropped(state: WorldState, d: Duet): HandIndex | null {
  for (const i of HANDS) {
    const h = d.hands[i];
    if (h !== null && h !== -1 && !state.time.connected.includes(h)) return i;
  }
  return null;
}

/** Everything on it has landed; what is left of the act is standing back and looking. */
export function closing(d: Duet): boolean {
  return d.beat >= d.beats;
}

export function helperOf(state: WorldState, d: Pick<Duet, 'helper'>): Resident | null {
  return d.helper ? (findById(state.residents, d.helper) ?? null) : null;
}

/** Somebody by the name people call them: a founder's, or the given name of the resident. */
export function handName(state: WorldState, d: Duet, hand: DuetHand): string {
  if (hand === null) return '';
  if (hand !== -1) return seatName(state, hand);
  return helperOf(state, d)?.given ?? 'Somebody';
}

export function helperName(state: WorldState, d: Duet): string {
  const r = helperOf(state, d);
  return r ? residentName(r) : 'Somebody';
}
