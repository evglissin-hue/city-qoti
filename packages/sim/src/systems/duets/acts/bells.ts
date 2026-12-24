// Ring them in (docs/spec/23-two-at-the-table.md, 8): the three bells of a tower, low in a frame on the grass
// before they go up. One of the two makes up a phrase, of three notes and then four and then five; the other
// gives it back. It is the order that is judged and never the time; a wrong note is rung all the same, and
// then the phrase is heard again. After the third of them they both ring everything at once.
import { BELLS, bellTunes, DUETS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { Building, Duet, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { BELL_NOW, BELLS_AT, phraseOf, STROKES } from '../../../rules/duets';
import { findById } from '../../../state/entities';
import { dayIndex } from '../../economy/time';
import { doorTile } from '../../movement/api';
import type { DuetAct } from '../act';
import { clearing } from '../ground';
import { type HandIndex, HANDS } from '../hands';
import { foremanOf } from '../people';

const TOWER = 'bell-tower';

function tower(state: WorldState): Building | null {
  return state.buildings.find((b) => b.def === TOWER && b.stage === 'built') ?? null;
}

const other = (hand: number): HandIndex => (hand === 0 ? 1 : 0);

/** A bell is struck: it is written down for the other screen, which rings it in its own time. */
function strike(d: Duet, hand: HandIndex, bell: number, at: number): void {
  const { data } = d;
  const i = data[BELLS_AT.strokes]! % STROKES;
  data[BELLS_AT.log + i * 2] = hand * 10 + bell;
  data[BELLS_AT.log + i * 2 + 1] = at;
  data[BELLS_AT.strokes]!++;
  data[BELLS_AT.last] = d.count;
}

function phase(d: Duet, now: number, next: number): void {
  d.data[BELLS_AT.now] = now;
  d.data[BELLS_AT.next] = next;
}

/** What one hand does to a bell, while it is that hand's turn. */
function ring(state: WorldState, d: Duet, hand: HandIndex, bell: number, at: number): void {
  const { data } = d;
  strike(d, hand, bell, at);
  const now = data[BELLS_AT.now];
  if (now === BELL_NOW.peal) return;
  if (now === BELL_NOW.lead) {
    const k = data[BELLS_AT.got]!;
    data[BELLS_AT.notes + k * 2] = bell;
    // In the time it was rung in, and never two notes on one count.
    data[BELLS_AT.notes + k * 2 + 1] = k === 0 ? at : Math.max(at, data[BELLS_AT.notes + k * 2 - 1]! + 1);
    data[BELLS_AT.got] = k + 1;
    if (k + 1 < data[BELLS_AT.want]!) return;
    data[BELLS_AT.got] = 0;
    phase(d, BELL_NOW.answer, d.count);
    return;
  }
  const k = data[BELLS_AT.got]!;
  data[BELLS_AT.says] = roll(state, 'duet-bells-says', 97, data[BELLS_AT.strokes]!, dayIndex(state.tick));
  if (data[BELLS_AT.notes + k * 2] !== bell) {
    d.missed++;
    data[BELLS_AT.tries]!++;
    d.struck = { count: d.count, why: 'late', hand, off: [null, null] };
    // Whoever made it up rings it again, in the time they rang it in.
    phase(d, BELL_NOW.again, d.count + BELLS.again);
    return;
  }
  data[BELLS_AT.got] = k + 1;
  if (k + 1 < data[BELLS_AT.want]!) return;
  d.beat++;
  d.struck = { count: d.count, why: 'true', off: [null, null] };
  data[BELLS_AT.got] = 0;
  data[BELLS_AT.tries] = 0;
  const round = ++data[BELLS_AT.round]!;
  data[BELLS_AT.lead] = other(data[BELLS_AT.lead]!);
  if (round < BELLS.phrases.length) data[BELLS_AT.want] = BELLS.phrases[round]!;
  phase(d, BELL_NOW.rest, d.count + BELLS.rest);
}

/** The phrase a neighbor begins with. */
function tuneOf(state: WorldState, d: Duet): readonly (readonly [number, number])[] {
  const list = bellTunes[d.data[BELLS_AT.want]!]!;
  return list[roll(state, 'duet-bells-tune', list.length, d.tile, d.data[BELLS_AT.round]!)]!;
}

/** What a neighbor's hand does on this count. */
function lendHand(state: WorldState, d: Duet, hand: HandIndex): boolean {
  const { data } = d;
  const now = data[BELLS_AT.now];
  const from = data[BELLS_AT.next]!;
  const k = data[BELLS_AT.got]!;
  if (now === BELL_NOW.peal) {
    if (d.count < data[BELLS_AT.last]! + 2 || (d.count - from) % 5 !== hand * 2) return false;
    strike(d, hand, 1 + roll(state, 'duet-bells-peal', 3, d.count, d.helper), d.count);
    return true;
  }
  const lead = data[BELLS_AT.lead]!;
  if (now === BELL_NOW.lead && lead === hand) {
    const [bell, at] = tuneOf(state, d)[k]!;
    if (d.count < from + 7 + at) return false;
    ring(state, d, hand, bell, d.count);
    return true;
  }
  if (now !== BELL_NOW.answer || lead === hand) return false;
  // In the time it was given, after a breath; and once in a while with one of them somewhere else.
  const notes = phraseOf(d);
  const [bell, at] = notes[k]!;
  if (d.count < from + 12 + at - notes[0]![1]) return false;
  const slips =
    data[BELLS_AT.tries] === 0 &&
    k === 1 + roll(state, 'duet-bells-where', notes.length - 1, data[BELLS_AT.round]!, d.helper) &&
    roll(state, 'duet-bells-slip', DUETS.late / 2, data[BELLS_AT.round]!, d.helper) === 0;
  ring(state, d, hand, slips ? (bell % 3) + 1 : bell, d.count);
  return true;
}

/** The last phrase of it, in the time it was made up in, less anybody's long thoughts between two notes. */
function tuneLeft(d: Duet): number[] {
  const out: number[] = [];
  let when = 0;
  let last = 0;
  phraseOf(d).forEach(([bell, at], i) => {
    if (i > 0) when += Math.max(BELLS.keeps[0], Math.min(BELLS.keeps[1], at - last));
    last = at;
    out.push(bell, when);
  });
  return out;
}

export const bells: DuetAct = {
  id: 'bells',

  moment(state) {
    const b = tower(state);
    const at = b && clearing(state, 'bells', doorTile(b), BELLS.ground, BELLS.reach);
    return b && at !== null ? { tile: at, subject: b.id } : null;
  },

  thing: () => 'the tower',

  begin(state, d) {
    d.beats = BELLS.phrases.length + 1;
    d.things = [foremanOf(state, d)?.id ?? 0];
    d.data = Array.from({ length: BELLS_AT.log + STROKES * 2 }, () => 0);
    d.data[BELLS_AT.want] = BELLS.phrases[0]!;
    d.data[BELLS_AT.last] = d.count;
    // Whoever took the ropes first has the first word.
    d.data[BELLS_AT.lead] = 0;
    phase(d, BELL_NOW.rest, d.count + DUETS.settle);
  },

  may(_state, d, hand, n) {
    const { data } = d;
    if (n < 1 || n > 3) return false;
    const now = data[BELLS_AT.now];
    const turn =
      now === BELL_NOW.peal ||
      (now === BELL_NOW.lead && data[BELLS_AT.lead] === hand) ||
      (now === BELL_NOW.answer && data[BELLS_AT.lead] !== hand);
    return turn;
  },

  does: (state, _ctx, d, hand, n, at) => ring(state, d, hand, n, at),

  tick(state, _ctx, d) {
    const { data } = d;
    let news = false;
    for (const i of HANDS) if (d.hands[i] === -1 && lendHand(state, d, i)) news = true;
    const now = data[BELLS_AT.now];
    const next = data[BELLS_AT.next]!;
    if (now === BELL_NOW.rest && d.count >= next) {
      const all = data[BELLS_AT.round]! >= BELLS.phrases.length;
      data[BELLS_AT.last] = d.count;
      phase(d, all ? BELL_NOW.peal : BELL_NOW.lead, d.count);
      return true;
    }
    if (now === BELL_NOW.again) {
      const notes = phraseOf(d);
      if (d.count < next + notes[notes.length - 1]![1] - notes[0]![1] + 6) return news;
      data[BELLS_AT.last] = d.count;
      data[BELLS_AT.got] = 0;
      phase(d, BELL_NOW.answer, d.count);
      return true;
    }
    if (now === BELL_NOW.peal && d.count >= next + BELLS.peal) {
      d.beat++;
      return true;
    }
    if (now !== BELL_NOW.peal && d.count - data[BELLS_AT.last]! > BELLS.idle) d.idle = DUETS.idle;
    return news;
  },

  stands: (state, d) => findById(state.buildings, d.subject)?.stage === 'built',

  finish(_state, _ctx, d) {
    const x = (d.tile % MAP_SIZE) + 0.5;
    const z = Math.floor(d.tile / MAP_SIZE) + 0.5;
    return {
      thing: 'the tower',
      plaque: { x, z: z + 0.6, rot: 0 },
      picture: { focus: [x, z], radius: 3.4 },
      refs: d.things[0] ? [d.things[0]] : [],
      tune: tuneLeft(d),
    };
  },
};
