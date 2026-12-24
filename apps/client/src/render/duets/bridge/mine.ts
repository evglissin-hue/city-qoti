// What this screen's own feet and hand have done on a bridge and the relay has not said back yet: a step is
// taken as the key goes down, and a loop comes out for as long as it is held.
import { BRIDGE } from '@qoti/content';
import { BRIDGE_AT, BRIDGE_NOW, BRIDGE_WORD, loopAt, type Duet } from '@qoti/sim';
import { TRUST } from '../mine';

export const mine: {
  /** Steps this hand's own feet have taken, and when the last of them was. */
  steps: number;
  stepAt: number;
  /** Its loop while its own hand is on it, or has just come off: where it was, since when, whether it pulls. */
  loop: { from: number; at: number; pulls: boolean } | null;
} = { steps: 0, stepAt: -99, loop: null };

export function forgetBridge(): void {
  mine.steps = 0;
  mine.stepAt = -99;
  mine.loop = null;
}

const other = (hand: 0 | 1): 0 | 1 => (hand === 0 ? 1 : 0);

/** How many steps a hand has taken on this screen. */
export function stepsOf(d: Duet, hand: 0 | 1, own: 0 | 1 | null): number {
  const n = d.data[BRIDGE_AT.steps + hand]!;
  return hand === own ? Math.max(n, mine.steps) : n;
}

/** How much of a loop a hand has out on this screen, at a count. */
export function loopOf(d: Duet, hand: 0 | 1, own: 0 | 1 | null, count: number): number {
  if (hand !== own || !mine.loop) return loopAt(d, hand, count);
  const { from, at, pulls } = mine.loop;
  return pulls ? Math.min(BRIDGE.most, from + (BRIDGE.pull * Math.max(0, count - at)) / 10) : from;
}

/** Which foot is next, as the word for it. */
export const footOf = (steps: number): number => (steps % 2 === 0 ? BRIDGE_WORD.left : BRIDGE_WORD.right);

/** Whether this screen's own feet may take a step now: one is out, and the other end's comes first. */
export function mayStep(d: Duet, hand: 0 | 1, count: number): boolean {
  const { data } = d;
  if (data[BRIDGE_AT.now] !== BRIDGE_NOW.walk || count < data[BRIDGE_AT.next]!) return false;
  // A step that has not come back by now never got there, and the foot goes back where it was.
  if (count - mine.stepAt > TRUST) mine.steps = Math.min(mine.steps, data[BRIDGE_AT.steps + hand]!);
  const n = stepsOf(d, hand, hand);
  return n < BRIDGE.steps && n <= data[BRIDGE_AT.steps + other(hand)]! && count - mine.stepAt >= BRIDGE.step;
}

/** Whether there is ribbon in this screen's hand to pull. */
export const mayTie = (d: Duet, count: number): boolean =>
  d.data[BRIDGE_AT.now] === BRIDGE_NOW.tie && count >= d.data[BRIDGE_AT.next]!;
