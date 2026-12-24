// What each of the things that take two keeps in its `data`, and what a hand can say to it (`duet.act`'s
// number): one table an act, for the sim that judges it (systems/duets/acts) and the screens that show it.
// A pair of entries is the first hand's and the other's.
import { BRIDGE, LAMPS } from '@qoti/content';
import type { Duet, EntityId, WorldState } from '../contracts';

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

// --- Plant the green's oak ------------------------------------------------------------------------------------

/** Stretches of the lean's course that are kept, the latest over the oldest: enough to look back a whole wire. */
export const BENDS = 14;

export const OAK_AT = {
  /** The hand that has hold of it; the other has the spade. */
  holds: 0,
  /** What is going on (`OAK_NOW`), and the count it goes by: when it ends, or the first the next may be thrown. */
  now: 1,
  next: 2,
  /** Spadefuls thrown, ever; the count the last was thrown on, and whether it stayed in (1). */
  thrown: 3,
  at: 4,
  stayed: 5,
  /** What was last called (`OAK_WORD`, 0 nothing since the last spadeful), when, and the last a neighbor has acted on. */
  call: 6,
  called: 7,
  heard: 8,
  /** Times each has trodden it in. */
  trod: 9,
  /** The count of the last thing anybody did, and the one it next wanders off another way at. */
  last: 11,
  until: 12,
  /** Which of its lines whoever knows about trees says next. */
  says: 13,
  /** Pushes there have been from whoever holds it: a screen that has sent one knows by this when it has landed. */
  pushed: 14,
  /**
   * Which way it leans, as it has gone: stretches there have been, and the last of them, three numbers each:
   * the count it began on, the lean it began with, and how far it goes in ten counts.
   */
  bends: 15,
  log: 16,
} as const;

export const OAK_NOW = { settle: 0, fill: 1, swap: 2, tread: 3 } as const;

/** What a hand can say: off whoever holds it, on to them (a push from one of them, a word from the other), a spadeful, a tread. */
export const OAK_WORD = { off: 1, on: 2, spade: 3, tread: 4 } as const;

/** How it leaned at a count, -100 to 100: all the way off whoever holds it, through true at 0, to all the way on them. */
export function leanAt(d: Pick<Duet, 'data'>, count: number): number {
  const { data } = d;
  const made = data[OAK_AT.bends]!;
  const oldest = Math.max(0, made - BENDS);
  for (let k = made - 1; k >= oldest; k--) {
    const i = OAK_AT.log + (k % BENDS) * 3;
    if (data[i]! > count && k > oldest) continue;
    const lean = data[i + 1]! + (data[i + 2]! * Math.max(0, count - data[i]!)) / 10;
    return Math.max(-100, Math.min(100, lean));
  }
  return 0;
}

/** The tile of the oak two people planted on the green, while it stands, or -1: nobody fells that one by the way. */
export function greenOak(state: Pick<WorldState, 'duets' | 'map'>): number {
  const row = state.duets.done.find((d) => d.act === 'oak');
  return row && state.map.tree[row.tile] ? row.tile : -1;
}

// --- Open the bridge ------------------------------------------------------------------------------------------

export const BRIDGE_AT = {
  /** What is going on (`BRIDGE_NOW`), the count it can be begun on, and the count of the last thing anybody did. */
  now: 0,
  next: 1,
  last: 2,
  /** Which of its lines is said next. */
  says: 3,
  /** Steps each has taken, and the count of the last of them. */
  steps: 4,
  stepAt: 6,
  /** Each one's loop: how much of it was out at a count, that count, and 1 while more is being pulled. */
  loop: 8,
  since: 10,
  pulls: 12,
  /** How many numbers that is. */
  length: 14,
} as const;

export const BRIDGE_NOW = { walk: 0, tie: 1 } as const;

/** What a hand can say: a foot down, left or right; its loop pulled at, and let be. */
export const BRIDGE_WORD = { left: 1, right: 2, pull: 3, leave: 4 } as const;

/** How much of a hand's loop is out at a count, of a hundred. */
export function loopAt(d: Pick<Duet, 'data'>, hand: 0 | 1, count: number): number {
  const { data } = d;
  const out = data[BRIDGE_AT.loop + hand]!;
  if (!data[BRIDGE_AT.pulls + hand]) return out;
  return Math.min(BRIDGE.most, out + (BRIDGE.pull * Math.max(0, count - data[BRIDGE_AT.since + hand]!)) / 10);
}

// --- Ring them in ---------------------------------------------------------------------------------------------

/** Strokes the log holds, the latest over the oldest: enough for two people ringing everything at once. */
export const STROKES = 8;

export const BELLS_AT = {
  /** What is going on (`BELL_NOW`), and the count it goes by: when a rest ends, when the rest of it began. */
  now: 0,
  next: 1,
  /** Phrases given back so far, the hand that makes this one up, and how many notes it has. */
  round: 2,
  lead: 3,
  want: 4,
  /**
   * Notes rung of it so far, by whoever has the turn (while it is rung again: those that were right before
   * the one that was not), and times it has been got wrong.
   */
  got: 5,
  tries: 6,
  /** The count of the last stroke, or of whatever began since. */
  last: 7,
  /** Which of its lines the keeper of the tower says next. */
  says: 8,
  /** Strokes there have ever been; the log below is written round and round by it. */
  strokes: 9,
  /** The phrase, a pair a note: the bell (1 the big one) and the count it was rung on. Five at the most. */
  notes: 10,
  /** The last strokes, a pair each: ten times the hand and the bell, and the count it was rung on. */
  log: 20,
} as const;

export const BELL_NOW = { rest: 0, lead: 1, answer: 2, again: 3, peal: 4 } as const;

/** The phrase as it was made up, as far as it has been. */
export function phraseOf(d: Pick<Duet, 'data'>): (readonly [bell: number, at: number])[] {
  const { data } = d;
  const n = data[BELLS_AT.now] === BELL_NOW.lead ? data[BELLS_AT.got]! : data[BELLS_AT.want]!;
  return Array.from({ length: n }, (_, i) => [
    data[BELLS_AT.notes + i * 2]!,
    data[BELLS_AT.notes + i * 2 + 1]!,
  ]);
}
