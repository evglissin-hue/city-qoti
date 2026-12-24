// What is said of a walk away from it: the letter that brings it up, and the lines in the evening's edition.
import { WALK } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { EditionLine, Noticed, SimEvent, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { eveningView } from '../../src/view/evening';
import { residentName } from '../../src/view/hamlet';
import { walkEditionLines } from '../../src/view/walkPage';
import { companionFor } from '../../src/systems/walk/companion';
import { walkArrives } from '../../src/systems/walk/pace';
import { at, DAY, evening, go, HOUR, PAIR, pass, piece, SOLO } from './kit';

const letters = (events: readonly SimEvent[]): string[] =>
  events.flatMap((e) => (e.e === 'notify' && e.kind === 'letter' && /lantern/.test(e.text) ? [e.text] : []));

describe('the letter', () => {
  // Two days and a half of the town.
  it('comes at four on the first fair afternoon with a card on the table, once', { tags: ['long'] }, () => {
    const { state } = evening(9);
    pass(state, 10); // Before the first card.
    state.weather.today = 'storm';
    expect(letters(pass(state, at(DAY, 16.5) - state.tick))).toEqual([]);
    expect(state.walk.told).toBe(-1);
    pass(state, at(DAY + 1, 15.5) - state.tick);
    state.weather.today = 'clear';
    const [text, ...more] = letters(pass(state, HOUR));
    expect(more).toEqual([]);
    expect(text).toContain('the pair of you');
    expect(text!.split('\n').pop()).toBe(residentName(findById(state.residents, state.walk.told)!));
    pass(state, at(DAY + 2, 15.5) - state.tick);
    state.weather.today = 'clear';
    expect(letters(pass(state, HOUR))).toEqual([]);
  });

  it('says nothing of two to somebody on their own, and whoever wrote it comes along if they can', () => {
    const { state } = evening(15.5, SOLO);
    state.table.day = DAY;
    const [text] = letters(pass(state, HOUR));
    expect(text).toContain('You will not go alone');
    expect(text).not.toContain('pair');
    pass(state, at(DAY, 17.1) - state.tick);
    const others = state.residents.filter((r) => r.stage === 'adult' && r.activity.kind !== 'task');
    for (const r of others.slice(0, 3)) {
      state.walk.told = r.id;
      expect(companionFor(state)!.id).toBe(r.id);
    }
    // Only the once: after that it is whoever lends a hand that day.
    state.walk.walks = 1;
    const usual = companionFor(state)!.id;
    state.walk.told = others.find((r) => r.id !== usual)!.id;
    expect(companionFor(state)!.id).toBe(usual);
  });

  it('is not sent to anybody who has been out already', () => {
    const { state } = evening(15.5);
    state.table.day = DAY;
    state.walk.walks = 1;
    expect(letters(pass(state, HOUR))).toEqual([]);
    expect(state.walk.told).toBe(0);
  });
});

describe('the edition', () => {
  function walked(seats = PAIR, both = seats.length > 1): WorldState {
    const { state } = evening(16.9, seats);
    pass(state, HOUR / 2);
    piece(state, 'bench', 88, 72);
    go(state, { t: 'walk.point', x: 40, z: 50 });
    go(state, { t: 'walk.point', x: 88, z: 70 });
    expect(go(state, { t: 'walk.setOff' })).toBeNull();
    if (both) go(state, { t: 'walk.join' }, 1);
    return state;
  }
  const lines = (s: WorldState): string[] => walkEditionLines(s, DAY).map((l: EditionLine) => l.text);

  it('says who went where, and what they saw of it', () => {
    const state = walked();
    pass(state, walkArrives(state.walk.now!) - state.tick + 30);
    // Still sitting: at nine the paper goes out all the same.
    expect(lines(state)).toHaveLength(1);
    expect(lines(state)[0]).toMatch(
      /^Ada and Bo went out with a lantern each, down .+ as far as .+, and could find nothing to put right\./,
    );
    go(state, { t: 'walk.leave' });
    go(state, { t: 'walk.leave' }, 1);
    const s = { kind: 'dark', day: DAY, by: 0 } as Noticed;
    state.walk.last!.noticed = 2;
    expect(lines(state)[0]).toMatch(/, and noticed two things\.$/);
    state.walk.last!.lap = true;
    expect(lines(state)[0]).toMatch(/^The street came out for Ada and Bo tonight, down /);
    expect(s.day).toBe(state.walk.last!.day);
    // And it leads the evening's own page.
    pass(state, at(DAY, 21) + 10 - state.tick);
    const page = eveningView(state)!;
    expect(page.tally.day).toBe(DAY);
    expect(page.lines[0]!.text).toMatch(/^The street came out for/);
    expect(page.lines[0]!.seats).toEqual([0, 1]);
  });

  it('names whoever came along with somebody on their own', () => {
    const state = walked(SOLO);
    pass(state, 60 * WALK.pace);
    const name = residentName(findById(state.residents, state.walk.now!.companion!)!);
    go(state, { t: 'walk.leave' });
    expect(lines(state)[0]).toContain(`Ada went out with a lantern, ${name} for company, `);
  });

  it('credits whoever put right what was noticed, each with what they did', () => {
    const { state } = evening(20);
    const row = (id: number, kind: string, by: number[], day = DAY): Noticed =>
      ({
        id,
        kind,
        lane: 'hearth',
        tile: 5000 + id,
        at: 0,
        subject: `tile:${id}`,
        text: '',
        closes: '',
        who: 0,
        by: 0,
        day: DAY - 1,
        from: 0,
        done: { day, by },
      }) as Noticed;
    expect(lines(state)).toEqual([]);
    state.walk.noticed = [row(1, 'dark', [0]), row(2, 'loud', [1]), row(3, 'view', [0]), row(4, 'empty', [])];
    const [line] = walkEditionLines(state, DAY);
    expect(line!.text).toBe(
      'Ada saw to a light on a dark stretch and somewhere to look at the water from, Bo to a quiet supper where there was none, and the town to somebody home in an empty house, as noticed on the walk.',
    );
    expect(line!.seats).toEqual([0, 1]);
    expect(line!.refs).toContain('tile:5001');
    // Yesterday's news is not today's.
    state.walk.noticed = [row(1, 'dark', [0], DAY - 1)];
    expect(lines(state)).toEqual([]);
    state.walk.noticed = [
      row(1, 'dark', [0, 1]),
      row(2, 'bare', [0, 1]),
      row(3, 'view', [0, 1]),
      row(4, 'stood', [0, 1]),
    ];
    expect(lines(state)[0]).toBe(
      'Ada and Bo saw to a light on a dark stretch, something to look at where there was nothing and two more besides, as noticed on the walk.',
    );
  });
});
