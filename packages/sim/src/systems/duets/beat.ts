// Two hands on one beat (docs/spec/23-two-at-the-table.md, 8). A call falls due on a count; each hand says
// when it pulled, by the count its own screen stood at, and the beat is judged when both have spoken or
// when the longest wire has had its time. A hand that went before the call spoils it there and then: a rope
// pulled early is not a rope pulled twice.
import { DUETS } from '@qoti/content';
import type { Duet, DuetStroke, DuetWhy, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { type HandIndex, HANDS } from './hands';

/** How far a hand's word is from the beat, or null when it has not spoken. */
function off(d: Duet, hand: HandIndex): number | null {
  const said = d.said[hand];
  return said ? said[0] - d.call : null;
}

/** The present call as it stands: how it came out, or null while there is still something to wait for. */
export function judge(d: Duet, window: number = DUETS.window): DuetStroke | null {
  if (d.call < 0) return null;
  const at = d.count;
  const e: [number | null, number | null] = [off(d, 0), off(d, 1)];
  const early = HANDS.filter((i) => e[i] !== null && e[i]! < -window);
  if (early.length > 0) return stroke(at, 'early', early);
  if (e[0] !== null && e[1] !== null) {
    const late = HANDS.filter((i) => e[i]! > window);
    if (late.length > 0) return stroke(at, 'late', late);
    const near = Math.max(Math.abs(e[0]), Math.abs(e[1]));
    return { count: at, why: near <= DUETS.true ? 'true' : 'good' };
  }
  if (at <= d.call + window + DUETS.lag) return null;
  const silent = HANDS.filter((i) => e[i] === null || e[i]! > window);
  return e[0] === null && e[1] === null ? { count: at, why: 'none' } : stroke(at, 'late', silent);
}

function stroke(count: number, why: DuetWhy, hands: readonly HandIndex[]): DuetStroke {
  return { count, why, hand: hands.length > 1 ? 2 : hands[0]! };
}

/** The call is answered (or was not): nothing is due until the next. */
export function closeCall(d: Duet, s: DuetStroke): void {
  d.struck = s;
  d.call = -1;
  d.said = [null, null];
  d.idle = s.why === 'none' ? d.idle + 1 : 0;
}

/** Whether the hand came down on it. */
export const landed = (s: DuetStroke): boolean => s.why === 'true' || s.why === 'good';

/**
 * How a resident's hand answers the call: counts off the beat. It leans on it like anybody's, a hair before
 * or after, and one time in `DUETS.late` it is plainly late, but never twice running and never on the last
 * beat of all (somebody has to be reliable).
 */
export function residentsHand(state: WorldState, d: Duet, window: number = DUETS.window): number {
  const n = d.beat + d.missed;
  const late =
    d.beat < d.beats - 1 &&
    d.struck !== null &&
    landed(d.struck) &&
    roll(state, `duet-late-${d.act}`, DUETS.late, n, d.helper) === 0;
  return late ? window + 3 : roll(state, `duet-hand-${d.act}`, 5, n, d.helper) - 2;
}
