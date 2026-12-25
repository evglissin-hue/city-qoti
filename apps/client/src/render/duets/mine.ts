// What this screen's own hand has done and the relay has not said back yet. A pull shows on one's own rope
// the instant the key goes down; the sim's word for it comes a wire's length later and agrees.
import { DUETS } from '@qoti/content';

/**
 * Counts this screen's word stands against the relay's: the longest wire there and back, and a little. What has
 * not come back by then never got there (a hand put out in the moment somebody dropped), and the sim is right.
 */
export const TRUST = 2 * DUETS.lag + 4;

export const mine: {
  /** The hand this seat has on it, or null when it only looks on. */
  hand: 0 | 1 | null;
  /** The last thing it did: which call it answered (the act's own count of them), and when, on this clock. */
  did: { call: number; at: number; value: number } | null;
} = { hand: null, did: null };

export function forget(): void {
  mine.hand = null;
  mine.did = null;
}
