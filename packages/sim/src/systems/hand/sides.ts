// The two sides of the table: who sits where, whose chair is being kept warm, and how long the cards lie
// there (docs/spec/23-two-at-the-table.md, 6: Nobody waits long).
import { HAND } from '@qoti/content';
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { Draft, SeatId } from '../../contracts';

export type Side = 0 | 1;
export const SIDES: readonly Side[] = [0, 1];

/** The side of the table a seat sits at, or -1. */
export function sideOf(d: Pick<Draft, 'sits'>, seat: SeatId): Side | -1 {
  return d.sits[0] === seat ? 0 : d.sits[1] === seat ? 1 : -1;
}

/** True when the helper plays this side: nobody's chair, or one they are keeping warm. */
export function helped(d: Pick<Draft, 'sits' | 'lent'>, side: Side): boolean {
  const who = d.sits[side];
  return who === -1 || d.lent.includes(who);
}

/** The tick an hour of the day after the deal begins at. */
function onSecondDay(d: Pick<Draft, 'opened'>, hour: number): number {
  return (d.opened + HAND.waitDay - 1) * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
}

/** The tick somebody takes an empty chair, and the tick whatever is unplayed is played. */
export function sitsInAt(d: Pick<Draft, 'opened'>): number {
  return onSecondDay(d, HAND.waitHour);
}

export function closesAt(d: Pick<Draft, 'opened'>): number {
  return onSecondDay(d, HAND.lastHour);
}
