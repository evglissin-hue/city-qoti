// @vitest-environment happy-dom
// The card table played by click and by key, from either chair, with the other one taken, lent or empty.
import type { Command, HandView, SeatView } from '@qoti/sim';
import { h } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Session } from '../../app/session';
import { DEALT, mockDraft, mockHand, mockSeasonHand, mockSoloDraft, mockUnder } from '../mocks/hand';
import { mockSession, mockView } from '../mocks/session';
import { TableThings } from '../table/Things';
import { mount, settle, type Mounted } from '../test/dom';
import { HandPanel } from './CardTable';

let view: Mounted | null = null;
beforeEach(() => {
  localStorage.clear();
  // Things are where they are going at once: what moves is the stylesheet's business.
  document.documentElement.classList.add('reduced-motion');
});
afterEach(() => {
  view?.unmount();
  view = null;
  document.documentElement.classList.remove('reduced-motion');
});

interface Opened {
  session: Session;
  submitted: Command[];
  attending: (string | null)[];
}

async function open(
  hand: HandView,
  seat: 0 | 1 = 0,
  seats?: (all: SeatView[]) => SeatView[],
): Promise<Opened> {
  const mock = mockSession(mockView(), seat);
  const m = mock.session.mirror;
  m.hand.value = hand;
  m.tick.value = DEALT;
  if (seats) m.seats.value = seats(m.seats.value);
  const attending: (string | null)[] = [];
  (mock.session as unknown as { attend: (what: string | null) => void }).attend = (what) =>
    void attending.push(what);
  mock.session.ui.panel.value = 'hand';
  view = await mount(h(HandPanel, { session: mock.session }));
  return { session: mock.session, submitted: mock.submitted, attending };
}

const press = async (key: string) => {
  await act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
  await settle();
};
const card = (id: string) => view!.get(`hand-card-${id}`);
const where = (id: string) => card(id).dataset.at;
const absent = (all: SeatView[]) => all.map((s) => (s.seat === 1 ? { ...s, connected: false } : s));

describe('the draft on screen', () => {
  it('lies four in the hand, four backs across, and lifts one before it is kept', async () => {
    const d = mockDraft();
    const { submitted, attending } = await open(mockHand({ draft: d }));
    for (const id of d.hands[0]) expect(where(id)).toBe('hand');
    for (const id of d.hands[1]) expect(where(id)).toBe('fan');
    await view!.click(card('goose'));
    expect(submitted).toEqual([]);
    expect(card('goose').getAttribute('aria-pressed')).toBe('true');
    expect(attending.at(-1)).toBe('hand:2');
    await view!.click(card('goose'));
    expect(submitted).toEqual([{ t: 'hand.keep', card: 'goose' }]);
  });

  it('is played by the keys, ahead of the speeds', async () => {
    const { submitted, session } = await open(mockHand({ draft: mockDraft() }));
    let reached = false;
    const speeds = () => (reached = true);
    window.addEventListener('keydown', speeds);
    await press('3');
    expect(card('goose').classList).toContain('lifted');
    await press('ArrowRight');
    expect(card('two-ends').classList).toContain('lifted');
    await press('ArrowRight');
    expect(card('dry-summer').classList).toContain('lifted');
    await press('Enter');
    expect(submitted).toEqual([{ t: 'hand.keep', card: 'dry-summer' }]);
    expect(reached).toBe(false);
    window.removeEventListener('keydown', speeds);
    // Escape puts a card down first, and then leaves the table.
    await press('2');
    await press('Escape');
    expect(session.ui.panel.value).toBe('hand');
    await press('Escape');
    expect(session.ui.panel.value).toBeNull();
  });

  it('lets you think again until the other has chosen', async () => {
    const { submitted } = await open(mockHand({ draft: mockDraft({ picked: ['goose', null] }) }));
    expect(where('goose')).toBe('kept');
    expect(where('two-ends')).toBe('pile');
    await view!.click('hand-again');
    expect(where('two-ends')).toBe('hand');
    expect(card('goose').textContent).toContain('Put by');
    await view!.click(card('two-ends'));
    await view!.click(card('two-ends'));
    expect(submitted).toEqual([{ t: 'hand.keep', card: 'two-ends' }]);
    // The one already put by is no choice to send again.
    await view!.click('hand-again');
    await view!.click(card('goose'));
    await view!.click(card('goose'));
    expect(submitted).toHaveLength(1);
  });

  it('goes on when the round does, whoever chose last', async () => {
    const { session } = await open(mockHand({ draft: mockDraft({ picked: ['goose', null] }) }));
    const second = mockDraft({
      round: 2,
      hands: [
        ['tools-down', 'open-doors', 'hill-fair'],
        ['dry-summer', 'night-market', 'two-ends'],
      ],
      kept: [['goose'], ['players']],
    });
    await act(() => void (session.mirror.hand.value = mockHand({ draft: second })));
    await settle();
    expect(view!.get('hand').dataset.round).toBe('2');
    expect(where('goose')).toBe('kept');
    expect(where('open-doors')).toBe('hand');
    expect(where('two-ends')).toBe('fan');
  });

  it('lays one of the three down in the last round', async () => {
    const d = mockDraft({
      round: 4,
      hands: [[], []],
      kept: [
        ['goose', 'open-doors', 'hill-fair'],
        ['players', 'two-ends', 'night-market'],
      ],
    });
    const { submitted } = await open(mockHand({ draft: d }), 1);
    await press('2');
    expect(card('two-ends').textContent).toContain('Lay it down');
    await press('Enter');
    expect(submitted).toEqual([{ t: 'hand.lay', card: 'two-ends' }]);
  });

  it('shows which of theirs is up, and that they are away', async () => {
    const { session } = await open(mockHand({ draft: mockDraft() }));
    expect(view!.get('hand-doing').textContent).toBe('is choosing');
    await act(() => void (session.ui.cursors.value = new Map([[1, { x: 0, z: 0, tool: 'hand:1' }]])));
    await settle();
    expect(view!.get('hand-doing').textContent).toBe('has one up');
    await act(() => void (session.mirror.seats.value = absent(session.mirror.seats.value)));
    await settle();
    expect(view!.get('hand-doing').textContent).toBe('is away');
  });

  it('can ask somebody over to an empty chair, and to no other', async () => {
    const { submitted } = await open(mockHand({ draft: mockDraft() }), 0, absent);
    await view!.click('hand-sit');
    expect(submitted).toEqual([{ t: 'hand.sit' }]);
    view!.unmount();
    await open(mockHand({ draft: mockDraft() }));
    expect(view!.find('hand-sit')).toBeNull();
    view!.unmount();
    await open(mockHand({ draft: mockSoloDraft() }), 0, (all) => all.slice(0, 1));
    expect(view!.find('hand-sit')).toBeNull();
  });

  it('gives a founder alone somebody to play with, who has a word to say', async () => {
    await open(mockHand({ draft: mockSoloDraft() }), 0, (all) => all.slice(0, 1));
    expect(view!.get('hand-across').textContent).toContain('Marigold Fenwick');
    expect(view!.get('hand-says').textContent).toBe('I do not care for it.');
    expect(view!.text()).not.toMatch(/partner|Bo\b/);
  });
});

describe('the season on screen', () => {
  it('names itself, and says how each of the two is getting on and whose it was', async () => {
    await open(mockHand({ season: mockSeasonHand({ pairing: 'fiddle' }) }));
    expect(view!.get('hand-season-name').textContent).toBe('The Dry Summer of the Traveling Players');
    expect(view!.get('hand-pairing').textContent).toContain('Two Fiddles');
    expect(view!.get('hand-slip-dry-summer').textContent).toContain('You laid this');
    expect(view!.get('hand-slip-players').textContent).toContain('Bo laid this');
    expect(view!.get('hand-count-players').textContent).toBe('0 of 2 full houses');
  });

  it('gives toward what is given to, by the step or all there is', async () => {
    const debt = mockUnder('old-debt', { give: { what: 'coins', step: 10, most: 47 } });
    const { submitted } = await open(
      mockHand({ season: mockSeasonHand({ cards: [debt, mockUnder('goose')] }) }),
    );
    await view!.click('hand-give-old-debt');
    await view!.click('hand-give-all-old-debt');
    expect(submitted).toEqual([
      { t: 'hand.give', card: 'old-debt', n: 10 },
      { t: 'hand.give', card: 'old-debt', n: 40 },
    ]);
  });

  it('shows where one of them is, and gets out of the way to do it', async () => {
    const at = mockUnder('goose', { at: [40, 50] });
    const { session } = await open(
      mockHand({ season: mockSeasonHand({ cards: [at, mockUnder('players')] }) }),
    );
    await view!.click('hand-where-goose');
    expect(session.ui.panel.value).toBeNull();
  });

  it('is stamped when it is judged, and has nothing more to ask', async () => {
    const cards = [
      mockUnder('old-debt', { kept: true, met: true, give: undefined }),
      mockUnder('goose', { kept: false }),
    ];
    await open(mockHand({ season: mockSeasonHand({ cards }) }));
    expect(view!.get('hand-standing-old-debt').textContent).toBe('Brought off');
    expect(view!.get('hand-standing-goose').textContent).toBe('Not this time');
    expect(view!.get('hand-slip-goose').textContent).not.toContain('Seats, and a light.');
  });

  it('closes a bare table, onto the Chronicle when there have been seasons', async () => {
    const { session } = await open(mockHand());
    expect(session.ui.panel.value).toBeNull();
    view!.unmount();
    const past = [{ season: 0, name: 'The Goose’s Spring', cards: [] }];
    expect((await open(mockHand({ past }))).session.ui.panel.value).toBe('chronicle');
  });
});

describe('the hand beside the day’s card', () => {
  it('lies there while there is a draft or a season, and opens the table', async () => {
    const { session } = mockSession(mockView());
    session.mirror.hand.value = mockHand();
    view = await mount(h(TableThings, { session }));
    expect(view.find('table-object-hand')).toBeNull();
    await act(() => void (session.mirror.hand.value = mockHand({ draft: mockDraft() })));
    await settle();
    await view.click('table-object-hand');
    expect(session.ui.panel.value).toBe('hand');
    session.ui.panel.value = null;
    await act(() => void (session.mirror.hand.value = mockHand({ season: mockSeasonHand() })));
    await settle();
    expect(view.get('table-object-hand').getAttribute('title')).toContain(
      'The Dry Summer of the Traveling Players',
    );
    expect(view.root.querySelectorAll('.hand-thumb')).toHaveLength(2);
  });
});
