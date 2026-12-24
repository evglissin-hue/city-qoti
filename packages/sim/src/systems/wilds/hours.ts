// When in its one night of the year each of the three does what it said: some hours apart, in the order of
// `WILD_POWERS`. The clock asks here too (../../speed.ts), and the client, which starts gathering mist a
// little before. Reads the slice and nothing else.
import { WILDS } from '@qoti/content';
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { WildMove, WorldState } from '../../contracts';

/** The ticks either side of a move that belong to it: half an hour of getting ready and half an hour of settling. */
export const WILD_HOUR = TICKS_PER_HOUR / 2;

type Moves = readonly Pick<WildMove, 'due'>[];

/** The hour of the night a move is made in, by its place among the year's. */
export function hourOfTurn(k: number): number {
  return WILDS.nightHours[k] ?? WILDS.nightHours[0];
}

/** The tick a move is made at. Before midnight it is still the day before. */
export function tickOfTurn(moves: Moves, k: number): number {
  const hour = hourOfTurn(k);
  const day = hour >= 12 ? moves[k]!.due - 1 : moves[k]!.due;
  return day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
}

/** Whether one of the three is at it, or just about to be, or has only just let go. */
export function valleyAtWork(state: Pick<WorldState, 'tick' | 'wilds'>): boolean {
  const { moves } = state.wilds;
  for (let k = 0; k < moves.length; k++) {
    const m = moves[k]!;
    if (m.standing !== 'foretold' && m.standing !== 'made') continue;
    if (Math.abs(state.tick - tickOfTurn(moves, k)) <= WILD_HOUR) return true;
  }
  return false;
}
