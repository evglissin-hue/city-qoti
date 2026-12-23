// The two of you, where the screen needs you as people: figures of the town's own make that no resident is,
// drawn by the agents layer from an id the way a visitor's is, and dressed as you are dressed on an evening
// walk (founderLook.ts), with both hands free.
import type { Duet, SeatId } from '@qoti/sim';
import type { Mirror } from '../../state/mirror';
import { founderLook, type FigureLook } from '../founderLook';

/** Clear of every resident, guest and scout, and still a whole number in an agent frame's floats. */
export const FOUNDER_ID_BASE = 15_900_000;

export const founderId = (seat: SeatId): number => FOUNDER_ID_BASE + seat;

export const isFounder = (id: number): boolean => id >= FOUNDER_ID_BASE;

/** What a founder's figure wears: their coat, their hat and the long scarf in the seat's color. */
export function founderFigure(
  m: Pick<Mirror, 'seats'> | undefined,
  id: number,
  winter: boolean,
): FigureLook | null {
  if (!isFounder(id)) return null;
  const seat = (id - FOUNDER_ID_BASE) as SeatId;
  const row = m?.seats.value.find((s) => s.seat === seat);
  const look = founderLook(seat, row?.name ?? '', row?.color ?? 0xd9822b, winter);
  look.extras = look.extras.filter((x) => x.kind !== 'lantern');
  return look;
}

/** The figure a hand belongs to: a founder's own, or the resident who lent theirs. 0 while it is free. */
export function figureOf(d: Duet, hand: 0 | 1): number {
  const h = d.hands[hand];
  return h === null ? 0 : h === -1 ? d.helper : founderId(h);
}
