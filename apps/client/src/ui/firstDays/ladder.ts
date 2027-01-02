// How much of a turn is said, and when. What is wanted comes first and by itself: a player who knows where the benches
// are kept wants to hear nothing else. Whoever has got no further after a while is shown where it goes, chalked out on
// the ground; and only whoever is still looking round after that is pointed at the button. It goes up and never down
// for as long as the one task lasts, and whoever asks for all of it has all of it at once.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Turn } from './coach';

/** 0: what is wanted. 1: where it goes as well. 2: the button, pointed at, and how it is done. */
export type Rung = 0 | 1 | 2;

/** This long without getting any further, and there is chalk on the ground, ms. */
export const CHALK_AFTER = 20_000;
/** And this long, and the button is pointed at. */
export const POINT_AFTER = 40_000;
const NEXT_AFTER: readonly number[] = [CHALK_AFTER, POINT_AFTER];

/**
 * What counts as getting further: another turn of the task, one more of a number, fewer paces to go. Opening a drawer
 * and shutting it again does not.
 */
export function furtherOf(turn: Turn | undefined): string {
  return turn ? `${turn.kind}:${turn.count?.[0] ?? ''}:${turn.paces ?? ''}` : '';
}

/**
 * The rung a task stands on, and the way to the top of it. The time only runs while the card is there to be read and
 * nobody is busy with something else.
 */
export function useLadder(
  task: string,
  turn: Turn | undefined,
  runs: boolean,
): { rung: Rung; all: () => void } {
  const [, look] = useState(0);
  const book = useRef({ at: '', spent: 0, rungs: new Map<string, Rung>() }).current;
  const at = `${task}:${furtherOf(turn)}`;
  if (book.at !== at) {
    book.at = at;
    book.spent = 0;
  }
  const rung = book.rungs.get(task) ?? 0;
  const climb = (to: Rung): void => {
    if ((book.rungs.get(task) ?? 0) >= to) return;
    book.rungs.set(task, to);
    look((n) => n + 1);
  };
  useEffect(() => {
    if (!runs || !task || rung === 2) return;
    const from = Date.now();
    const t = setTimeout(() => climb((rung + 1) as Rung), Math.max(0, NEXT_AFTER[rung]! - book.spent));
    return () => {
      clearTimeout(t);
      if (book.at === at) book.spent += Date.now() - from;
    };
  }, [at, runs, rung]);
  return { rung, all: () => climb(2) };
}
