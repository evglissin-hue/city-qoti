// What one pair of hands does on this count of a thing that takes two (docs/spec/23-two-at-the-table.md, 8),
// going by what its own screen shows: the word on its way, the flame, the phrase as it was heard, which way
// the oak leans, the other one's foot. People, not clocks: a hair before or after, a slip now and then, and
// for somebody who gets everything wrong, wrong every time.
import { DUETS, LAMPS, OAK } from '@qoti/content';
import type { Duet } from '@qoti/sim';
import {
  BELL_NOW,
  BELLS_AT,
  BRIDGE_AT,
  BRIDGE_NOW,
  BRIDGE_WORD,
  LAMP_DOES,
  LAMP_WORD,
  LAMPS_AT,
  leanAt,
  loopAt,
  OAK_AT,
  OAK_NOW,
  OAK_WORD,
  ownLamps,
  phraseOf,
} from '../../../../packages/sim/src/rules/duets';

export type HandIndex = 0 | 1;

/** A die of the player's own: the same numbers give the same throw. */
export type Dice = (name: string, n: number, a?: number, b?: number, c?: number) => number;

export interface Hand {
  hand: HandIndex;
  /** Everything it does is wrong. */
  wrong: boolean;
  dice: Dice;
}

/** One time in how many a hand slips: a beat missed by a mile, a wrong bell, a spadeful too soon. */
const SLIPS = 14;

/** What the hand does now, or null while there is nothing for it to do. */
export function handDoes(d: Duet, h: Hand): number | null {
  switch (d.act) {
    case 'frame':
      return hauls(d, h);
    case 'lamps':
      return lights(d, h);
    case 'bells':
      return rings(d, h);
    case 'oak':
      return plants(d, h);
    case 'bridge':
      return opens(d, h);
    default:
      return null;
  }
}

/** On the foreman's word, give or take a few tenths of a second. */
function hauls(d: Duet, h: Hand): number | null {
  if (d.call < 0 || d.said[h.hand]) return null;
  const slip = h.wrong || h.dice('slip', SLIPS, d.data[1], h.hand) === 0;
  const off = slip ? DUETS.window + 4 : h.dice('beat', 8, d.data[1], h.hand) - 3;
  return d.count >= d.call + off ? 1 : null;
}

function lights(d: Duet, h: Hand): number | null {
  const { data } = d;
  const i = h.hand;
  const does = data[LAMPS_AT.does + i]!;
  const since = data[LAMPS_AT.since + i]!;
  const gust = data[LAMPS_AT.gust]!;
  const n = data[LAMPS_AT.gusts]!;
  if (data[LAMPS_AT.flame + i] === 0)
    return does === LAMP_DOES.nothing && d.count > since + 6 ? LAMP_WORD.back : null;
  // The wind is heard before it is there; somebody slow has no hand up in time, and sees the flame go.
  const slow = h.wrong || h.dice('gust', SLIPS / 2, n, i) === 0;
  const blows = gust >= 0 && data[LAMPS_AT.past + i] !== gust;
  if (blows && d.count >= gust - LAMPS.gust.warned + 4 + h.dice('hears', 6, n, i)) {
    if (!slow && does !== LAMP_DOES.shelter) return LAMP_WORD.shelter;
    if (slow && d.count > gust + DUETS.window) return LAMP_WORD.out;
  }
  if (does === LAMP_DOES.shelter)
    return gust < 0 || d.count > gust + LAMPS.gust.lasts + 1 ? LAMP_WORD.open : null;
  if (does !== LAMP_DOES.nothing || d.count < data[LAMPS_AT.there + i]! + 2) return null;
  // Nobody starts on a wick with the wind coming.
  if (blows && gust - d.count < LAMPS.takes + 2 && data[LAMPS_AT.lit + i]! < ownLamps(d.beats)) return null;
  return LAMP_WORD.toWick;
}

function rings(d: Duet, h: Hand): number | null {
  const { data } = d;
  const now = data[BELLS_AT.now];
  const got = data[BELLS_AT.got]!;
  const last = data[BELLS_AT.last]!;
  if (now === BELL_NOW.peal)
    return (d.count - data[BELLS_AT.next]!) % 6 === h.hand * 3 ? 1 + h.dice('peal', 3, d.count) : null;
  const leads = data[BELLS_AT.lead] === h.hand;
  if (now === BELL_NOW.lead && leads)
    return d.count >= last + 7 + h.dice('phrase', 6, d.beat, got)
      ? 1 + h.dice('note', 3, d.beat, got, h.hand)
      : null;
  if (now !== BELL_NOW.answer || leads) return null;
  if (d.count < last + 8 + h.dice('answer', 6, d.beat, got)) return null;
  const bell = phraseOf(d)[got]![0];
  // Five notes are harder to keep in one's head than three.
  const slip =
    h.wrong || h.dice('ear', 16 - 2 * data[BELLS_AT.want]!, d.beat, got, data[BELLS_AT.tries]!) === 0;
  return slip ? (bell % 3) + 1 : bell;
}

/** What a hand that cannot see has been told, and one that can has seen, some counts ago. */
const BREATH = 4;

function plants(d: Duet, h: Hand): number | null {
  const { data } = d;
  const now = data[OAK_AT.now];
  if (now === OAK_NOW.tread)
    return (d.count + h.hand * 3) % 7 === 0 && data[OAK_AT.trod + h.hand]! < OAK.treads
      ? OAK_WORD.tread
      : null;
  if (now !== OAK_NOW.fill) return null;
  const called = data[OAK_AT.called]!;
  if (data[OAK_AT.holds] === h.hand) {
    // Holding it, and blind: it goes the way it is told, one push a word.
    if (data[OAK_AT.call] === 0 || d.count !== called + BREATH) return null;
    const on = data[OAK_AT.call] === OAK_WORD.on;
    return on !== h.wrong ? OAK_WORD.on : OAK_WORD.off;
  }
  const lean = leanAt(d, d.count - 2);
  const off = Math.abs(lean);
  const soon = h.wrong || h.dice('spade', SLIPS, data[OAK_AT.thrown]!, h.hand) === 0;
  if (d.count >= data[OAK_AT.next]! + 3 && off <= (soon ? 100 : OAK.holds - 4)) return OAK_WORD.spade;
  if (off <= OAK.holds - 4 || d.count < called + BREATH * 2 + 1 || d.count < data[OAK_AT.next]!) return null;
  return lean > 0 ? OAK_WORD.off : OAK_WORD.on;
}

function opens(d: Duet, h: Hand): number | null {
  const { data } = d;
  const i = h.hand;
  const other = i === 0 ? 1 : 0;
  if (d.count < data[BRIDGE_AT.next]! + 2) return null;
  if (data[BRIDGE_AT.now] === BRIDGE_NOW.walk) {
    const mine = data[BRIDGE_AT.steps + i]!;
    if (mine > data[BRIDGE_AT.steps + other]!) return null;
    if (d.count < data[BRIDGE_AT.stepAt + i]! + 5 + h.dice('step', 5, mine, i)) return null;
    const left = mine % 2 === 0;
    // Somebody who gets it wrong puts the other foot down first, which goes nowhere, and then the right one.
    if (h.wrong && d.count % 3 !== 0) return left ? BRIDGE_WORD.right : BRIDGE_WORD.left;
    return left ? BRIDGE_WORD.left : BRIDGE_WORD.right;
  }
  const pulls = data[BRIDGE_AT.pulls + i] === 1;
  const loop = loopAt(d, i, d.count);
  const theirs = loopAt(d, other, d.count - 2);
  // About as big as the other one's, by eye; the first to pull goes for two thirds of it.
  const eye = h.wrong ? 40 : h.dice('eye', 17, d.missed, data[BRIDGE_AT.says]!, i) - 8;
  const want = Math.max(62, theirs) + eye;
  if (!pulls && loop < want - 6 && d.count >= data[BRIDGE_AT.since + i]! + 5) return BRIDGE_WORD.pull;
  return pulls && loop >= want ? BRIDGE_WORD.leave : null;
}
