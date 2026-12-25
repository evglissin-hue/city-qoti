// @vitest-environment happy-dom
// The room at the hall, as a seat sees it: whose brief is on the table and whose is not, a hand laid and
// taken back, the seal in its beats, and what is left on the table and in the Town Book afterwards.
import { customById, petitionById } from '@qoti/content';
import type { Command, Meeting, MeetingView, SeatView, SettledCustom } from '@qoti/sim';
import { h } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../app/session';
import { computeAlerts } from '../alerts';
import { mockSession } from '../mocks/session';
import { TownBookPanel } from '../panels/TownBook';
import { onShelf } from '../shelf';
import { tableObjects } from '../table/objects';
import { mount, settle, type Mounted } from '../test/dom';
import { MeetingPanel } from './Meeting';
import {
  againWords,
  chairs,
  clearTable,
  edgeWords,
  filled,
  opensWords,
  sideWords,
  stampSeen,
} from './meetingState';

/** The second day of a summer, at three. */
const DAY = 7;
const TICK = DAY * 4800 + (15 - 6) * 200;
const MINE = 'Eight people sleep within earshot of the tavern. They have begun to know the words.';
const THEIRS = 'Nineteen people were at the tavern last night. Nobody sent for them.';

function meeting(over: Partial<Meeting> = {}): Meeting {
  const def = petitionById.get('late-tavern')!;
  const side = (i: 0 | 1, name: string, facts: string[]) => ({
    custom: def.sides[i].custom,
    by: i + 1,
    name,
    temper: 'warm' as const,
    asks: def.sides[i].asks.warm,
    facts,
  });
  return {
    petition: 'late-tavern',
    season: 1,
    posted: 6,
    opens: 7,
    closes: 10,
    sides: [side(0, 'Juniper Reed', [THEIRS]), side(1, 'Eglantine Greenwold', [MINE])],
    dealt: [
      [0, 1],
      [1, 0],
    ],
    hands: [],
    words: [],
    ...over,
  };
}

const row = (over: Partial<SettledCustom> = {}): SettledCustom => ({
  id: 'shutters-at-nine',
  petition: 'late-tavern',
  day: DAY,
  by: 'Eglantine Greenwold',
  against: 'Juniper Reed',
  people: [2, 1],
  seats: [0, 1],
  words: [],
  ...over,
});

const seat = (n: 0 | 1, name: string, connected = true): SeatView =>
  ({ seat: n, name, color: 0xd9822b, lens: 'hearth', connected }) as unknown as SeatView;

function table(
  view: Partial<MeetingView> = {},
  seats = [seat(0, 'Ada'), seat(1, 'Bo')],
): { session: Session; submitted: Command[] } {
  const { session, submitted } = mockSession();
  session.mirror.seats.value = seats;
  session.mirror.tick.value = TICK;
  session.mirror.meeting.value = { now: meeting(), settled: [], open: true, ...view };
  session.ui.panel.value = 'meeting';
  return { session, submitted };
}

/** The room after both hands have met on the shutters. */
const sealed = (over: Partial<SettledCustom> = {}): MeetingView => ({
  now: null,
  open: false,
  settled: [row(over)],
  last: meeting({
    hands: [
      [0, 1],
      [1, 1],
    ],
  }),
});

let view: Mounted | null = null;
beforeEach(() => {
  localStorage.clear();
  clearTable();
});
afterEach(() => {
  view?.unmount();
  view = null;
  vi.useRealTimers();
});

const text = () => document.body.textContent ?? '';

/** Lets `ms` go by on the test's own clock, and whatever that sets off be drawn. */
const passes = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('two briefs on one table', () => {
  it('shows a seat its own, when it takes it up, and never the other one', async () => {
    const { session } = table();
    view = await mount(h(MeetingPanel, { session }));
    expect(text()).not.toContain(MINE);
    (view.get('meeting-brief-left') as HTMLButtonElement).click();
    await settle();
    expect(text()).toContain(MINE);
    expect(document.body.innerHTML).not.toContain(THEIRS);
    expect(view.get('meeting-partner').textContent).toContain('Bo');
  });

  it('shows both sides of the petition to both of them', async () => {
    const { session } = table();
    view = await mount(h(MeetingPanel, { session }));
    for (const i of [0, 1] as const) {
      const sheet = view.get(`meeting-sheet-${i}`).textContent!;
      const def = petitionById.get('late-tavern')!.sides[i];
      for (const words of [def.name, def.asks.warm, def.gives, def.costs, def.seen])
        expect(sheet).toContain(words);
    }
    expect(view.get('meeting-sheet-1').textContent).toContain('Yours to argue');
    expect(view.get('meeting-sheet-0').textContent).toContain('Bo argues this');
  });

  it('gives a seat alone both, and no place for a hand until both have been heard', async () => {
    const { session, submitted } = table({ now: meeting({ dealt: [] }) }, [seat(0, 'Ada')]);
    view = await mount(h(MeetingPanel, { session }));
    const place = () => view!.get('meeting-place-0') as HTMLButtonElement;
    expect(place().disabled).toBe(true);
    for (const side of ['left', 'right']) {
      (view.get(`meeting-brief-${side}`) as HTMLButtonElement).click();
      await settle();
    }
    expect(place().disabled).toBe(false);
    place().click();
    expect(submitted).toEqual([{ t: 'meeting.hand', side: 0 }]);
    expect(text()).not.toMatch(/partner|both your hands|Bo\b/);
  });
});

describe('a hand on the table', () => {
  it('is laid, and taken back by the same place', async () => {
    const { session, submitted } = table();
    view = await mount(h(MeetingPanel, { session }));
    (view.get('meeting-place-1') as HTMLButtonElement).click();
    session.mirror.meeting.value = { ...session.mirror.meeting.value!, now: meeting({ hands: [[0, 1]] }) };
    await settle();
    expect(view.get('meeting-hand-0').dataset.side).toBe('1');
    (view.get('meeting-place-1') as HTMLButtonElement).click();
    expect(submitted).toEqual([
      { t: 'meeting.hand', side: 1 },
      { t: 'meeting.hand', side: null },
    ]);
  });

  it('is not laid while the hall is shut', async () => {
    const { session, submitted } = table({ open: false });
    view = await mount(h(MeetingPanel, { session }));
    const place = view.get('meeting-place-0') as HTMLButtonElement;
    expect(place.disabled).toBe(true);
    place.click();
    expect(submitted).toEqual([]);
    expect(view.get('meeting-edge').textContent).toContain('The hall opens at two today');
  });
});

describe('when the hall opens', () => {
  it('is said as one would say it', () => {
    expect(opensWords(4, 4)).toBe('The hall opens at two today');
    expect(opensWords(5, 4)).toBe('The hall opens at two tomorrow');
    expect(opensWords(6, 4)).toBe('The hall opens in two days, at two');
  });
});

describe('the seal', () => {
  it('comes down before anybody has won, then one of them says thank you, and then the other hears', async () => {
    const { session } = table({ now: meeting({ hands: [[1, 1]] }) });
    view = await mount(h(MeetingPanel, { session }));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    session.mirror.meeting.value = sealed();
    await passes(10);
    const def = petitionById.get('late-tavern')!;
    const won = def.sides[1].won;
    const lost = def.sides[0].lost.warm;
    expect(view.get('meeting-edge').textContent).toBe('Both hands on Shutters at nine.');
    expect(view.get('meeting-law').textContent).toContain('Shutters at nine');
    expect(text()).not.toContain(won);
    await passes(1700);
    expect(text()).toContain(won);
    expect(text()).not.toContain(lost);
    expect(view.get('meeting-edge').textContent).toContain('Settled. Eglantine Greenwold asked for it');
    await passes(2200);
    expect(text()).toContain(lost);
    expect(view.get('meeting-book')).toBeTruthy();
  });

  it('waits for a seat that was away, once, and lies on the table until then', async () => {
    const { session } = table(sealed());
    session.ui.panel.value = null;
    const [thing] = tableObjects.filter((o) => o.id === 'meeting');
    expect(thing!.shown(session)).toBe(true);
    expect(thing!.title(session)).toContain('Shutters at nine');
    thing!.open(session);
    view = await mount(h(MeetingPanel, { session }));
    await settle();
    expect(stampSeen(session)).toBe(true);
    expect(thing!.shown(session)).toBe(false);
    // The next season it is history, and the room says so by opening the book.
    session.mirror.tick.value = TICK + 6 * 4800;
    await settle();
    expect(session.ui.panel.value).toBe('town-book');
  });

  it('shows whose hand it was that was lent, and leaves the partner their own brief', async () => {
    const { session } = table(
      { ...sealed({ seats: [0], lent: 'Wick Tansy' }), last: meeting({ hands: [[0, 1]] }) },
      [seat(0, 'Ada'), seat(1, 'Bo', false)],
    );
    view = await mount(h(MeetingPanel, { session }));
    expect(view.get('meeting-hand--1').textContent).toContain('Wick');
    expect(view.get('meeting-hand--1').dataset.side).toBe('1');
    expect(view.get('meeting-partner').textContent).toContain('Bo');
  });
});

describe('the petition on the table beside the card', () => {
  it('is there while one is up, says how things stand, and is news again when a hand is laid', () => {
    const { session } = table({ open: false });
    const thing = tableObjects.find((o) => o.id === 'meeting')!;
    expect(thing.shown(session)).toBe(true);
    expect(thing.title(session)).toContain('The hall opens at two today');
    const before = thing.news!(session);
    session.mirror.meeting.value = { now: meeting({ hands: [[1, 0]] }), settled: [], open: true };
    expect(thing.title(session)).toContain('Bo has laid a hand on it');
    expect(thing.news!(session)).not.toBe(before);
    session.mirror.meeting.value = { now: null, settled: [], open: false };
    expect(thing.shown(session)).toBe(false);
  });
});

describe('the Town Book', () => {
  it('has a page for every custom: what became of it, who asked, who asked otherwise, and both your names', async () => {
    const { session } = table({ now: null, open: false, settled: [row()] });
    session.mirror.townBook.value = null;
    expect(onShelf(session, 'town-book')).toBe(true);
    view = await mount(h(TownBookPanel, { session }));
    const page = view.get('town-book-custom').textContent!;
    expect(page).toContain(customById.get('shutters-at-nine')!.def.book.slice(0, 24));
    expect(page).toContain('Eglantine Greenwold');
    expect(page).toContain('Juniper Reed');
    expect(view.get('town-book-sealed-by').textContent).toBe('Ada (you) and Bo');
    expect(view.get('town-book-settled-shutters-at-nine').textContent).toContain('Shutters at nine');
  });

  it('names no partner in a valley of one', async () => {
    const { session } = table({ now: null, open: false, settled: [row({ seats: [0] })] }, [seat(0, 'Ada')]);
    session.mirror.townBook.value = null;
    view = await mount(h(TownBookPanel, { session }));
    expect(view.get('town-book-sealed-by').textContent).toBe('Ada');
  });
});

describe('what is said at the table', () => {
  const seats = [seat(0, 'Ada'), seat(1, 'Bo')];
  const say = (m: Meeting, over: Partial<Parameters<typeof edgeWords>[0]> = {}) =>
    edgeWords({
      meeting: m,
      open: true,
      seats: chairs(m, seats, 0),
      names: ['Music till eleven', 'Shutters at nine'],
      tick: TICK,
      heard: false,
      ...over,
    });

  it('is what is wanted next, and of whom', () => {
    expect(say(meeting())).toMatch(/^Argue it out/);
    expect(say(meeting({ hands: [[1, 0]] }))).toBe('Bo has laid a hand on Music till eleven.');
    expect(say(meeting({ hands: [[0, 1]] }))).toContain('Now talk Bo round');
    expect(
      say(
        meeting({
          hands: [
            [0, 1],
            [1, 0],
          ],
        }),
      ),
    ).toMatch(/^A hand on each/);
  });

  it('is about the street or the tree it is about, and never a bare placeholder', () => {
    for (const p of petitionById.values()) {
      const words: Meeting['words'] = [
        ['street', 'Mill Lane'],
        ['tree', 'oak'],
      ];
      for (const s of p.sides)
        for (const temper of ['gruff', 'warm', 'quiet'] as const) {
          const said = sideWords(
            { custom: s.custom, by: 1, name: 'A B', temper, asks: '', facts: [] },
            words,
            'Thistlecombe',
          );
          for (const line of Object.values(said)) {
            expect(line, s.custom).not.toMatch(/[{}]/);
            expect(line.length, s.custom).toBeGreaterThan(0);
          }
        }
      expect(filled(p.title, words, 'Thistlecombe')).not.toMatch(/[{}]/);
    }
  });

  it('counts how often a paper has been up before', () => {
    expect(againWords(meeting())).toBe('');
    expect(againWords(meeting({ again: { times: 1, since: 2 } }))).toBe(
      'Put off in spring. Same papers, same nails.',
    );
    expect(againWords(meeting({ again: { times: 2, since: 2 } }))).toContain('Put off twice since spring');
    expect(againWords(meeting({ again: { times: 3, since: 2 } }))).toContain('three times');
  });
});

describe("the hall's word in the town's news", () => {
  it('opens the meeting while there is a petition to look at, and shows the way to the hall after', () => {
    const { session } = table();
    const letters = [
      { key: 1, kind: 'meeting', text: 'The hall is open.', tick: TICK, at: [4, 5] as [number, number] },
    ];
    const line = () => computeAlerts(session.mirror, letters).find((a) => a.key === 'letter-1')!;
    expect(line().action).toEqual({ kind: 'panel', panel: 'meeting' });
    session.mirror.meeting.value = { now: null, settled: [], open: false };
    expect(line().action).toEqual({ kind: 'place', x: 4, z: 5 });
  });
});
