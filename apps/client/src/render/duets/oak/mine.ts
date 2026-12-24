// What this screen's own hands have done to an oak and the relay has not said back yet: a push shows on the
// stem at once, and a spadeful is in the air before the sim has judged it.
import { OAK } from '@qoti/content';
import { leanAt, OAK_AT, OAK_NOW, OAK_WORD, type Duet } from '@qoti/sim';
import { TRUST } from '../mine';

export const mine: {
  /** Pushes of this hand's, each way it went (1 on to whoever holds it), and how many the sim had taken before them. */
  pushes: (1 | -1)[];
  from: number;
  /** The spadeful this hand has thrown last: which, and when on this clock. */
  threw: { nth: number; at: number } | null;
  /** Treads of this hand's own, by its own count of them. */
  trod: number;
  /** The count of the last thing it did. */
  last: number;
} = { pushes: [], from: 0, threw: null, trod: 0, last: -99 };

export function forgetOak(): void {
  mine.pushes = [];
  mine.from = 0;
  mine.threw = null;
  mine.trod = 0;
  mine.last = -99;
}

/** Whether this hand has hold of it, and not the spade. */
export const holds = (d: Duet, hand: 0 | 1): boolean => d.data[OAK_AT.holds] === hand;

/** Pushes the sim has not had yet; one it has not had by now it never will. */
function waiting(d: Duet, count: number): readonly (1 | -1)[] {
  return count - mine.last > TRUST ? [] : mine.pushes.slice(Math.max(0, d.data[OAK_AT.pushed]! - mine.from));
}

/** Which way it leans on this screen: as the sim has it, and this hand's pushes that are still on the wire. */
export function leanHere(d: Duet, hand: 0 | 1 | null, count: number): number {
  const lean = leanAt(d, count);
  if (hand === null || !holds(d, hand)) return lean;
  const more = waiting(d, count).reduce<number>((sum, way) => sum + way * OAK.push, 0);
  return Math.max(-100, Math.min(100, lean + more));
}

/** What a hand may say to it now, by this screen's own reckoning (the sim's rule: systems/duets/acts/oak.ts). */
export function mayDo(d: Duet, hand: 0 | 1, word: number, count: number): boolean {
  const { data } = d;
  if (count - mine.last < OAK.apart) return false;
  if (count - mine.last > TRUST) {
    // Whatever has not come back by now never got there: the sim is right.
    mine.trod = 0;
    mine.threw = null;
  }
  if (data[OAK_AT.now] === OAK_NOW.tread)
    return word === OAK_WORD.tread && Math.max(mine.trod, data[OAK_AT.trod + hand]!) < OAK.treads;
  if (data[OAK_AT.now] !== OAK_NOW.fill) return false;
  if (word === OAK_WORD.spade)
    return !holds(d, hand) && count >= data[OAK_AT.next]! && mine.threw?.nth !== data[OAK_AT.thrown];
  return word === OAK_WORD.off || word === OAK_WORD.on;
}

/** Writes it down. */
export function did(d: Duet, hand: 0 | 1, word: number, count: number): void {
  const { data } = d;
  mine.last = count;
  if (word === OAK_WORD.tread) mine.trod = Math.max(mine.trod, data[OAK_AT.trod + hand]!) + 1;
  else if (word === OAK_WORD.spade) mine.threw = { nth: data[OAK_AT.thrown]!, at: count };
  else if (holds(d, hand)) {
    const had = data[OAK_AT.pushed]!;
    // Those the sim has had are done with.
    mine.pushes = [...waiting(d, count)];
    mine.from = had;
    mine.pushes.push(word === OAK_WORD.on ? 1 : -1);
  }
}
