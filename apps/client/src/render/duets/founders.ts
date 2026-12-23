// The two of you, where the screen needs you as people: figures of the town's own make that no resident is,
// drawn by the agents layer from an id the way a visitor's is, in a scarf of the seat's color.
import type { SeatId } from '@qoti/sim';
import type { StagedPose } from '../poses';

/** Clear of every resident, guest and scout, and still a whole number in an agent frame's floats. */
export const FOUNDER_ID_BASE = 15_900_000;
/** A look apiece that sits well beside the other's: ids whose rolls come out as two grown-ups. */
const LOOKS: readonly number[] = [11, 42, 77, 130];

export const founderId = (seat: SeatId): number => FOUNDER_ID_BASE + LOOKS[seat]! * 4 + seat;

export const isFounder = (id: number): boolean => id >= FOUNDER_ID_BASE;

/** What a founder wears for it: the scarf in the seat's color. */
export function scarf(color: number): Pick<StagedPose, 'wear' | 'wearTint'> {
  return { wear: ['scarf'], wearTint: color };
}
