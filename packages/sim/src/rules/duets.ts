// What each of the things that take two keeps in its `data`, and what a hand can say to it (`duet.act`'s
// number): one table an act, for the sim that judges it (systems/duets/acts) and the screens that show it.
// A pair of entries is the first hand's and the other's.
import { LAMPS } from '@qoti/content';
import type { Duet, EntityId } from '../contracts';

// --- Raise the frame ------------------------------------------------------------------------------------------

/** Which call it is, how many there have been, the count the next begins, what is said of the last. */
export const FRAME_AT = { call: 0, made: 1, next: 2, says: 3 } as const;

// --- Light the walk -------------------------------------------------------------------------------------------

export const LAMPS_AT = {
  /** Lamps each has lit of their own. */
  lit: 0,
  /** What each is doing (`LAMP_DOES`), and since which count. */
  does: 2,
  since: 4,
  /** 1 while each flame burns. */
  flame: 6,
  /** The count each gets to the lamp they are walking to. */
  there: 8,
  /** The count the next gust comes (-1: no more of them), and how many have. */
  gust: 10,
  gusts: 11,
  /** The last gust each is done with, by the count it came: seen out behind a hand, or not. */
  past: 12,
  /** The count something was last lit, for a street nobody is lighting. */
  last: 14,
  /** Which of its lines the lamplighter says next. */
  says: 15,
} as const;

/** What a hand is doing: nothing, holding the flame to a wick, a hand round it, going back for a light. */
export const LAMP_DOES = { nothing: 0, wick: 1, shelter: 2, back: 3 } as const;

/** What it can say. */
export const LAMP_WORD = { toWick: 1, away: 2, shelter: 3, open: 4, back: 5, out: 6 } as const;

/** Counts from one lamp to the next, `far` tiles on along the road, at a careful walk. */
export const lampWalk = (far: number): number =>
  Math.max(LAMPS.walk[0], Math.min(LAMPS.walk[1], Math.round(far * LAMPS.pace)));

/** Lamps that are one hand's own: half of them, less the last, which is both's. */
export const ownLamps = (lamps: number): number => (lamps - 1) / 2;

/** The k-th lamp from a hand's own end, as it stands in `things` (whose first is the lamplighter). */
export const lampFrom = (d: Pick<Duet, 'things'>, hand: 0 | 1, k: number): EntityId =>
  d.things[hand === 0 ? 1 + k : d.things.length - 1 - k]!;
