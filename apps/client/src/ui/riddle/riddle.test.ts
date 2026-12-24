// @vitest-environment happy-dom
// The riddle's board as a seat sees it: its own half as it found it and only the count of the other's, both
// halves for a founder alone, the pencil, one person asked a day, the page and the two hands; a clue unfolded
// in a book; and what lies on the table while there is a riddle on.
import { riddleById } from '@qoti/content';
import type { Command, Riddle, RiddleClue, RiddleView, SeatView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Session } from '../../app/session';
import { mockSession } from '../mocks/session';
import { PursePanel } from '../panels/Purse';
import { tableObjects } from '../table/objects';
import { mount, settle, type Mounted } from '../test/dom';
import { RiddlePanel } from './Board';
import { markSpot } from './Marks';
import { RiddlePages } from './RiddlePages';

/** The second day of a summer, at nine. */
const DAY = 7;
const TICK = DAY * 4800 + (9 - 6) * 200;

const clue = (id: number, half: RiddleClue['half'], over: Partial<RiddleClue> = {}): RiddleClue => ({
  id,
  half,
  kind: half === 'numbers' ? 'purse' : 'toward',
  from: DAY,
  text: `Clue number ${id} says something true.`,
  ref: half === 'numbers' ? { kind: 'panel', panel: 'purse' } : { kind: 'tile', tile: 192 * 40 + 50 },
  leaves: [],
  ...over,
});

const seat = (n: 0 | 1, name: string, lens: 'hearth' | 'ledger', connected = true): SeatView =>
  ({ seat: n, name, color: 0xd9822b, lens, connected }) as unknown as SeatView;

let people: number[] = [];

function riddle(over: Partial<Riddle> = {}): Riddle {
  return {
    id: 'flowers-at-the-well',
    reason: 'newcomer',
    season: 1,
    opened: DAY - 1,
    culprit: people[0]!,
    other: 0,
    tile: 192 * 40 + 50,
    thing: 0,
    words: [
      ['who', 'Pecan'],
      ['spot', 'the well'],
      ['arrived', 'the spring of year 1'],
    ],
    suspects: [...people].sort((a, b) => a - b),
    halves: [
      [0, 'sights'],
      [1, 'numbers'],
    ],
    clues: [
      clue(1, 'numbers', { found: { seat: 1, tick: TICK } }),
      clue(2, 'numbers'),
      clue(3, 'sights', { found: { seat: 0, tick: TICK } }),
      clue(4, 'sights'),
      clue(5, 'sights', { from: DAY + 1, text: '', ref: undefined }),
    ],
    nights: [],
    been: [],
    out: null,
    asked: [],
    crossed: [],
    stage: 'open',
    hands: [],
    ...over,
  };
}

function table(
  over: Partial<Riddle> = {},
  view: Partial<RiddleView> = {},
  me: 0 | 1 = 0,
  seats = [seat(0, 'Ada', 'hearth'), seat(1, 'Bo', 'ledger')],
): { session: Session; submitted: Command[] } {
  const { session, submitted } = mockSession();
  (session as { seat: number }).seat = me;
  people = [...session.mirror.residents.values()]
    .filter((r) => r.stage !== 'child')
    .slice(0, 6)
    .map((r) => r.id);
  session.mirror.seats.value = seats;
  session.mirror.tick.value = TICK;
  session.mirror.riddle.value = { now: riddle(over), past: [], question: 'Whose are the flowers?', ...view };
  session.ui.panel.value = 'riddle';
  return { session, submitted };
}

let view: Mounted | null = null;
beforeEach(() => localStorage.clear());
afterEach(() => {
  view?.unmount();
  view = null;
});

const text = () => document.body.textContent ?? '';
const click = async (id: string) => {
  (view!.get(id) as HTMLButtonElement).click();
  await settle();
};

describe('half each', () => {
  it('shows what this seat found, and only how much the other one has', async () => {
    const { session } = table();
    view = await mount(h(RiddlePanel, { session }));
    expect(text()).toContain('Clue number 3');
    expect(document.body.innerHTML).not.toContain('Clue number 1');
    expect(document.body.innerHTML).not.toContain('Clue number 2');
    expect(view.get('riddle-stack').textContent).toContain('Bo has one of these');
    expect(text()).toContain('Whose are the flowers?');
  });

  it('is the other way round for the other seat', async () => {
    const { session } = table({}, {}, 1);
    view = await mount(h(RiddlePanel, { session }));
    expect(text()).toContain('Clue number 1');
    expect(document.body.innerHTML).not.toContain('Clue number 3');
    expect(view.get('riddle-stack').textContent).toContain('Ada has one of these');
  });

  it('shows a founder alone both halves, and never speaks of anybody else', async () => {
    const { session } = table(
      {
        halves: [
          [0, 'numbers'],
          [0, 'sights'],
        ],
      },
      {},
      0,
      [seat(0, 'Ada', 'hearth')],
    );
    view = await mount(h(RiddlePanel, { session }));
    expect(text()).toContain('Clue number 1');
    expect(text()).toContain('Clue number 3');
    expect(document.querySelector('[data-testid="riddle-stack"]')).toBeNull();
    expect(text()).not.toMatch(/partner|both of you/);
  });

  it('shows the other half as well while whoever holds it is away, and who brought it in', async () => {
    const { session } = table(
      { clues: [clue(1, 'numbers', { found: { seat: 1, tick: TICK, by: 'Tansy Crabtree' } })] },
      {},
      0,
      [seat(0, 'Ada', 'hearth'), seat(1, 'Bo', 'ledger', false)],
    );
    view = await mount(h(RiddlePanel, { session }));
    expect(text()).toContain('Clue number 1');
    expect(text()).toContain('brought in by Tansy Crabtree');
  });
});

describe('the six', () => {
  it('take pencil, and one of them may be asked a day', async () => {
    const { session, submitted } = table();
    view = await mount(h(RiddlePanel, { session }));
    const who = people[2]!;
    await click(`riddle-face-${who}`);
    await click('riddle-cross');
    expect(submitted.at(-1)).toEqual({ t: 'riddle.cross', who, on: true });
    await click('riddle-ask');
    expect(submitted.at(-1)).toEqual({ t: 'riddle.name', who });
  });

  it('are asked no more today once either of you has', async () => {
    const { session } = table();
    session.mirror.riddle.value = {
      ...session.mirror.riddle.value!,
      now: riddle({
        asked: [{ who: people[1]!, day: DAY, by: 1, says: 'No. I was at the bandstand.', leaves: [] }],
      }),
    };
    view = await mount(h(RiddlePanel, { session }));
    expect(text()).toContain('No. I was at the bandstand.');
    await click(`riddle-face-${people[2]!}`);
    expect((view.get('riddle-ask') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the page and the choice', () => {
  const page = () => {
    const def = riddleById.get('flowers-at-the-well')!;
    return { title: def.title, paragraphs: ['"Oh," says Pecan. "Is that not what you do here?"'] };
  };

  it('lays what they told over the board, with a place for each of your hands', async () => {
    const { session, submitted } = table({ stage: 'named' }, { page: page() });
    view = await mount(h(RiddlePanel, { session }));
    expect(view.get('riddle-page').textContent).toContain('Is that not what you do here?');
    expect(text()).toContain('It takes both your hands on the same one.');
    await click('riddle-keep');
    expect(submitted.at(-1)).toEqual({ t: 'riddle.settle', answer: 'keep' });
  });

  it('takes a hand back that is laid already, and says when somebody will lay the other', async () => {
    const { session, submitted } = table(
      { stage: 'named', hands: [[0, 'keep']] },
      { page: page(), lender: { id: 1, name: 'Tansy Crabtree' } },
      0,
      [seat(0, 'Ada', 'hearth'), seat(1, 'Bo', 'ledger', false)],
    );
    view = await mount(h(RiddlePanel, { session }));
    expect(text()).toContain('Tansy Crabtree will lay the other hand on yours.');
    await click('riddle-keep');
    expect(submitted.at(-1)).toEqual({ t: 'riddle.settle', answer: null });
  });

  it('says how it ended, and lies on the table until this seat has seen it', async () => {
    const { session } = table(
      { stage: 'settled', answer: 'tell' },
      { page: page(), end: 'By the evening there were eleven pies.' },
    );
    const lying = () => tableObjects.find((o) => o.id === 'riddle')!.shown(session);
    session.ui.panel.value = null;
    expect(lying()).toBe(true);
    session.ui.panel.value = 'riddle';
    view = await mount(h(RiddlePanel, { session }));
    expect(text()).toContain('By the evening there were eleven pies.');
    expect(text()).toContain('Told.');
    expect(lying()).toBe(false);
  });
});

describe('a clue where it lies', () => {
  it("is a folded slip in its book, unfolds there, and is this seat's to find or not there at all", async () => {
    const { session, submitted } = table({}, {}, 1);
    session.ui.panel.value = 'purse';
    view = await mount(h(PursePanel, { session }));
    expect(document.body.innerHTML).not.toContain('Clue number 2');
    await click('clue-slip-2');
    expect(submitted.at(-1)).toEqual({ t: 'riddle.find', clue: 2 });
    view.unmount();
    const other = table({}, {}, 0);
    view = await mount(h(PursePanel, { session: other.session }));
    expect(document.querySelector('[data-testid="clue-slips"]')).toBeNull();
  });

  it('is on the ground only where there is ground to it', () => {
    const { session } = table();
    expect(markSpot(session.mirror, clue(9, 'sights'))).toEqual({ x: 50.5, z: 40.5 });
    expect(markSpot(session.mirror, clue(9, 'numbers'))).toBeNull();
  });
});

describe('the Storybook', () => {
  it('keeps every riddle the town has had, and what came of it', async () => {
    const { session } = table(
      {},
      {
        past: [
          {
            id: 'flowers-at-the-well',
            season: 1,
            who: 'Pecan Hollins',
            answer: 'keep',
            reason: 'newcomer',
            words: [
              ['who', 'Pecan'],
              ['spot', 'the well'],
              ['arrived', 'the spring of year 1'],
            ],
          },
          { id: 'four-in-the-morning', season: 2, words: [] },
        ],
      },
    );
    view = await mount(h(RiddlePages, { session }));
    expect(text()).toContain('It was Pecan Hollins. Nobody else knows.');
    expect(text()).toContain('Nobody found out.');
    (view.get('riddle-pages').querySelector('button') as HTMLButtonElement).click();
    await settle();
    expect(view.get('riddle-story').textContent).toContain('Is that not what you do here?');
    expect(view.get('riddle-story').textContent).not.toMatch(/[{}]/);
  });
});
