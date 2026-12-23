// This seat's own taper (docs/spec/23-two-at-the-table.md, 8): what the hand is doing on this screen, the
// instant it does it. It goes by the same rules the sim judges by, on the same counts (systems/duets/acts/
// lamps.ts), so what the relay says a moment later is what has been seen already; where the two part, the
// sim is right, and this comes round to it.
import { DUETS, LAMPS } from '@qoti/content';
import { LAMP_DOES, LAMPS_AT, ownLamps, type Duet } from '@qoti/sim';

/** One of the two, as this screen has them. */
export interface Taper {
  lit: number;
  /** What the hand is doing (`LAMP_DOES`), and since which count. */
  does: number;
  since: number;
  burns: boolean;
  /** The count they get to the lamp they are walking to. */
  there: number;
}

export function taperOf(d: Duet, hand: 0 | 1): Taper {
  const { data } = d;
  return {
    lit: data[LAMPS_AT.lit + hand]!,
    does: data[LAMPS_AT.does + hand]!,
    since: data[LAMPS_AT.since + hand]!,
    burns: data[LAMPS_AT.flame + hand] === 1,
    there: data[LAMPS_AT.there + hand]!,
  };
}

/** Counts this screen's word stands against the relay's: the longest wire there and back, and a little. */
const TRUST = 2 * DUETS.lag + 4;

export const mine: {
  taper: Taper | null;
  /** The count this screen last changed it on. */
  at: number;
  /** The last gust this hand is done with, by the count it came: seen out behind it, or not. */
  past: number;
  /** Where the pointer holds the flame, in the world, or null while nothing does. */
  aim: [number, number, number] | null;
} = { taper: null, at: -99, past: -1, aim: null };

export function forgetTaper(): void {
  Object.assign(mine, { taper: null, at: -99, past: -1, aim: null });
}

/** Whether a gust is on this street at a count. */
export const blowing = (d: Duet, count: number): boolean => {
  const gust = d.data[LAMPS_AT.gust]!;
  return gust >= 0 && count >= gust && count < gust + LAMPS.gust.lasts;
};

/** What this seat's hand can be told to do. */
export type TaperWord = 'wick' | 'away' | 'shelter' | 'open' | 'back';

/** Does it here; false when the hand cannot. */
export function say(d: Duet, word: TaperWord, count: number): boolean {
  const t = mine.taper;
  if (!t) return false;
  const nothing = t.does === LAMP_DOES.nothing;
  const to = (does: number): boolean => {
    t.does = does;
    t.since = count;
    mine.at = count;
    return true;
  };
  switch (word) {
    case 'wick':
      return t.burns && nothing && count >= t.there && to(LAMP_DOES.wick);
    case 'away':
      return t.does === LAMP_DOES.wick && to(LAMP_DOES.nothing);
    case 'shelter':
      return t.burns && t.does !== LAMP_DOES.shelter && to(LAMP_DOES.shelter);
    case 'back':
      return !t.burns && nothing && to(LAMP_DOES.back);
    case 'open': {
      if (t.does !== LAMP_DOES.shelter) return false;
      if (t.there > t.since) t.there += count - t.since;
      const gust = d.data[LAMPS_AT.gust]!;
      if (gust >= 0 && t.since <= gust + DUETS.window && count >= gust + LAMPS.gust.lasts - LAMPS.gust.early)
        mine.past = gust;
      return to(LAMP_DOES.nothing);
    }
  }
}

export type TaperNews = 'lit' | 'out' | 'again';

/** Moves this seat's own taper on to `count`; what came of it, if anything did. */
export function stepTaper(
  d: Duet,
  hand: 0 | 1,
  count: number,
  walk: (k: number) => number,
): TaperNews | null {
  const sim = taperOf(d, hand);
  if (!mine.taper || count - mine.at > TRUST) mine.taper = { ...sim };
  const t = mine.taper;
  const own = ownLamps(d.beats);
  const change = (over: Partial<Taper>): void => {
    Object.assign(t, over, { since: count });
    mine.at = count;
  };
  if (t.does === LAMP_DOES.wick && t.lit < own && count - t.since >= LAMPS.takes) {
    const lit = t.lit + 1;
    change({ lit, does: LAMP_DOES.nothing, there: count + walk(lit) });
    return 'lit';
  }
  if (t.does === LAMP_DOES.back && count - t.since >= LAMPS.again) {
    change({ burns: true, does: LAMP_DOES.nothing, there: count + LAMPS.walk[0] });
    return 'again';
  }
  // The wind has it when it has come and nobody's hand has: here and now, and not when the relay says so.
  const gust = d.data[LAMPS_AT.gust]!;
  if (gust >= 0 && mine.past !== gust && count > gust + DUETS.window) {
    if (t.does === LAMP_DOES.shelter && t.since <= gust + DUETS.window) return null;
    mine.past = gust;
    if (!t.burns) return null;
    change({ burns: false, does: LAMP_DOES.nothing });
    return 'out';
  }
  return null;
}
