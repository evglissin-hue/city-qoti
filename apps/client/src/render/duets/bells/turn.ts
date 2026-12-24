// Whose turn the ropes are, as this screen knows it (docs/spec/23-two-at-the-table.md, 8). The sim's word on
// it comes a wire's length late, so a hand keeps count of its own notes: it cannot ring a fourth into a phrase
// of three, nor go on after one that was wrong, while the relay makes up its mind. And what of a phrase has
// been heard here, for the slate it is chalked on.
import { BELLS } from '@qoti/content';
import { BELL_NOW, BELLS_AT, phraseOf, STROKES, type Duet } from '@qoti/sim';
import { TRUST } from '../mine';

/** Counts after it was rung that the other end's stroke is rung here: the wire's unevenness is spent on it. */
export const LATE = 4;
/** Counts from the last note of a phrase to its being wiped off the slate, for the other hand to give back. */
const LOOKS = 6;

/** What this screen's own hand has rung in the turn it is in, and when it last rang anything. */
export const rung: { turn: number; notes: number[]; last: number } = { turn: -1, notes: [], last: -99 };

export function forgetRung(): void {
  rung.turn = -1;
  rung.notes = [];
  rung.last = -99;
}

/** The turn an act is at: a new one each time the ropes change hands. */
export function turnOf(d: Duet): number {
  const { data } = d;
  return (data[BELLS_AT.round]! * 100 + data[BELLS_AT.tries]!) * 10 + data[BELLS_AT.now]!;
}

/** Whether the ropes are a hand's just now. */
export function hasRopes(d: Duet, hand: 0 | 1): boolean {
  const now = d.data[BELLS_AT.now];
  const lead = d.data[BELLS_AT.lead];
  return (
    now === BELL_NOW.peal ||
    (now === BELL_NOW.lead && lead === hand) ||
    (now === BELL_NOW.answer && lead !== hand)
  );
}

/** What this hand has rung in this turn, the sim's word and its own together. */
function ownNotes(d: Duet): number {
  return Math.max(d.data[BELLS_AT.got]!, rung.turn === turnOf(d) ? rung.notes.length : 0);
}

/** Whether a stroke of `bell` by this screen's hand would count, at a count of its clock. */
export function mayRing(d: Duet, hand: 0 | 1, count: number): boolean {
  // Notes that have not come back by now were never heard there: they are to be rung again.
  if (rung.turn === turnOf(d) && count - rung.last > TRUST)
    rung.notes.length = Math.min(rung.notes.length, d.data[BELLS_AT.got]!);
  if (count < 0 || !hasRopes(d, hand) || count - rung.last < BELLS.apart) return false;
  if (d.data[BELLS_AT.now] === BELL_NOW.peal) return true;
  return ownNotes(d) < d.data[BELLS_AT.want]! && !strayed(d);
}

/** Whether the last thing it rang was not what it was given: the rest of that is not wanted. */
function strayed(d: Duet): boolean {
  if (d.data[BELLS_AT.now] !== BELL_NOW.answer || rung.turn !== turnOf(d)) return false;
  const notes = phraseOf(d);
  return rung.notes.some((bell, i) => notes[i]?.[0] !== bell);
}

/** Writes down what this hand has just rung. */
export function ring(d: Duet, bell: number, count: number): void {
  const turn = turnOf(d);
  if (rung.turn !== turn) {
    rung.turn = turn;
    rung.notes = [];
  }
  rung.notes.push(bell);
  rung.last = count;
}

/** One place on the slate: which bell (0: nothing yet), and how it is chalked. */
export interface Chalk {
  bell: number;
  how: 'blank' | 'note' | 'ghost' | 'wrong';
}

export interface Slate {
  notes: Chalk[];
  /** The whole of it is right, and has a line under it. */
  right: boolean;
}

/** The slate at a count, for a hand's own screen; null with nothing on it. */
export function slateOf(d: Duet, hand: 0 | 1, count: number): Slate | null {
  const { data } = d;
  switch (data[BELLS_AT.now]) {
    case BELL_NOW.rest: {
      // The one that has just come back the same: the number for the next is set already.
      const round = data[BELLS_AT.round]!;
      if (round === 0) return null;
      const notes = Array.from({ length: BELLS.phrases[round - 1]! }, (_, i) =>
        note(data[BELLS_AT.notes + i * 2]!),
      );
      return { notes, right: true };
    }
    case BELL_NOW.lead:
      return { notes: led(d, hand, count), right: false };
    case BELL_NOW.answer:
      return { notes: answered(d, hand, count), right: false };
    case BELL_NOW.again:
      return { notes: heardAgain(d, hand, count), right: false };
    default:
      return null;
  }
}

const note = (bell: number): Chalk => ({ bell, how: 'note' });
const BLANK: Chalk = { bell: 0, how: 'blank' };
const own = (d: Duet): readonly number[] => (rung.turn === turnOf(d) ? rung.notes : []);

/** A phrase as it is made up: one's own as it is rung, the other's as it is heard. */
function led(d: Duet, hand: 0 | 1, count: number): Chalk[] {
  const phrase = phraseOf(d);
  const mine = d.data[BELLS_AT.lead] === hand;
  return Array.from({ length: d.data[BELLS_AT.want]! }, (_, i) => {
    const [bell, at] = phrase[i] ?? [0, 0];
    if (mine) return own(d)[i] || bell ? note(own(d)[i] ?? bell) : BLANK;
    return bell && count >= at + LATE ? note(bell) : BLANK;
  });
}

/** The phrase given back: wiped once it has been heard, or left there faintly for a second try. */
function answered(d: Duet, hand: 0 | 1, count: number): Chalk[] {
  const { data } = d;
  const phrase = phraseOf(d);
  const listens = data[BELLS_AT.lead] === hand;
  const since = data[BELLS_AT.next]!;
  const again = data[BELLS_AT.tries]! > 0;
  if (!again && count < since + (listens ? 0 : LATE) + LOOKS) return phrase.map(([bell]) => note(bell));
  const theirs = listens ? strokesOf(d, data[BELLS_AT.lead] === 0 ? 1 : 0, since) : [];
  return phrase.map(([bell], i) => {
    const under: Chalk = again ? { bell, how: 'ghost' } : BLANK;
    if (listens) {
      const s = theirs[i];
      return s && count >= s[1] + LATE ? note(s[0]) : under;
    }
    if (i >= Math.max(own(d).length, data[BELLS_AT.got]!)) return under;
    const gave = own(d)[i] ?? bell;
    return { bell: gave, how: gave === bell ? 'note' : 'wrong' };
  });
}

/** What was given instead, as far as it went; and then the phrase once more, as it is heard. */
function heardAgain(d: Duet, hand: 0 | 1, count: number): Chalk[] {
  const { data } = d;
  const phrase = phraseOf(d);
  const next = data[BELLS_AT.next]!;
  if (count >= next - LOOKS)
    return phrase.map(([bell, at]) => (count >= next + at - phrase[0]![1] ? note(bell) : BLANK));
  const [bell, at] = strokesOf(d, data[BELLS_AT.lead] === 0 ? 1 : 0, 0).at(-1) ?? [0, 0];
  const right = data[BELLS_AT.got]!;
  const heard = count >= at + (data[BELLS_AT.lead] === hand ? LATE : 0);
  return phrase.map(([b], i) =>
    i < right ? note(b) : i === right && heard ? { bell, how: 'wrong' } : BLANK,
  );
}

/** What a hand has rung since a count, out of the log. */
function strokesOf(d: Duet, hand: 0 | 1, since: number): [bell: number, at: number][] {
  const { data } = d;
  const made = data[BELLS_AT.strokes]!;
  const out: [number, number][] = [];
  for (let k = Math.max(0, made - STROKES); k < made; k++) {
    const i = BELLS_AT.log + (k % STROKES) * 2;
    if (Math.floor(data[i]! / 10) === hand && data[i + 1]! >= since) out.push([data[i]! % 10, data[i + 1]!]);
  }
  return out;
}
