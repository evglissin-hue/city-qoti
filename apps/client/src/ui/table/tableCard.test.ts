// @vitest-environment happy-dom
// The card as a player meets it: three lines, a light on the ground, a stamp, a corner to fold, a back
// to turn to, and out of the way when the corner is needed.
import type { TableLane, TableLine, TableView } from '@qoti/sim';
import { signal } from '@preact/signals';
import { h } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../app/session';
import { setAudio, silentAudio, type SoundCueId } from '../../audio/api';
import { mockGuide } from '../mocks/seasons';
import { mockSession, mockView, type MockSession } from '../mocks/session';
import { mockCard, mockTable } from '../mocks/table';
import { GuidePanel } from '../panels/Guide';
import { mount, settle, type Mounted } from '../test/dom';
import { TableCard } from './TableCard';
import { tableKey, TURN_IN_MS, TURN_OUT_MS } from './turn';

let view: Mounted | null = null;
let cues: SoundCueId[] = [];

beforeEach(() => {
  localStorage.clear();
  cues = [];
  setAudio({ ...silentAudio, cue: (id) => void cues.push(id) });
  // The turn is tried on its own below; everywhere else the other face is simply there.
  document.documentElement.classList.add('reduced-motion');
});

afterEach(() => {
  view?.unmount();
  view = null;
  setAudio(silentAudio);
  vi.useRealTimers();
  document.documentElement.classList.remove('reduced-motion');
});

type Mode = 'solo' | 'pair';

function sitDown(table: TableView | null = mockCard, mode: Mode = 'pair'): MockSession {
  const mock = mockSession();
  mock.session.mirror.table.value = table;
  const mirror = mock.session.mirror;
  if (mode === 'solo') mirror.seats.value = mirror.seats.value.slice(0, 1);
  (mock.session.target as { mode: string }).mode = mode === 'solo' ? 'solo' : 'online';
  return mock;
}

const show = async (session: Session) => (view = await mount(h(TableCard, { session })));
const face = () => view!.get('table-card').getAttribute('data-face');

/** The card with these lanes stamped, as the sim sends it. */
function stamped(card: TableView, done: Partial<Record<TableLane, Partial<TableLine>>>): TableView {
  const lines = card.lines.map((l) => ({ ...l, ...done[l.lane] }));
  return { ...card, lines, clear: lines.every((l) => l.done !== undefined) };
}

describe('the face of the card', () => {
  it('prints a line for each lane with its picture, its count and what would do it', async () => {
    await show(sitDown().session);
    expect(face()).toBe('asks');
    for (const l of mockCard.lines) {
      const li = view!.get(`card-line-${l.lane}`);
      expect(li.classList.contains(`lane-${l.lane}`)).toBe(true);
      expect(li.querySelector('.card-text')!.textContent).toBe(l.text);
      expect(li.querySelector('.card-closes')!.textContent).toBe(l.closes);
      expect(li.querySelector('.card-mark svg')).toBeTruthy();
    }
    // Printed as wide as its picture, and read out in full.
    expect(view!.get('card-line-both').querySelector('.card-count')!.textContent).toBe('22/30');
    expect(view!.get('card-ask-both').textContent).toContain('22 of 30.');
    expect(view!.get('card-line-hearth').querySelector('.card-count')).toBeNull();
    expect(view!.get('card-turn').textContent).toMatch(/behind it/);
  });

  it('lights a line on the ground under the pointer or the keyboard, and puts it out after', async () => {
    const mock = sitDown();
    await show(mock.session);
    const lit = () => mock.calls.filter((c) => c.method === 'highlight').at(-1)?.args[0];
    const li = view!.get('card-line-hearth');
    await act(() => void li.dispatchEvent(new MouseEvent('mouseenter')));
    expect(lit()).toMatchObject({ x: 53, z: 48, tone: 'hearth', lit: true });
    await act(() => void li.dispatchEvent(new MouseEvent('mouseleave')));
    expect(lit()).toBeNull();
    await act(() => void li.dispatchEvent(new FocusEvent('focusin', { bubbles: true })));
    expect(lit()).toMatchObject({ x: 53 });
    // Whatever was lit goes out with the card.
    view!.unmount();
    view = null;
    await settle();
    expect(lit()).toBeNull();
  });

  it('says what the County counts under the line for both, and opens the board', async () => {
    const mock = sitDown();
    const goal = { id: 'a', text: '30 residents', lane: 'shared', value: 22, target: 30, done: false };
    mock.session.mirror.charter.value = {
      charter: 'village',
      rank: 'hamlet',
      next: 'village',
      ready: false,
      goals: [goal, { ...goal, id: 'b', text: '5 wishes', value: 5, target: 5, done: true }],
    } as never;
    await show(mock.session);
    expect(view!.get('card-toward').textContent).toBe('Village Charter, 1 of 2');
    expect(view!.get('card-toward').title).toContain('22 of 30 residents');
    await view!.click('card-toward');
    expect(mock.session.ui.panel.value).toBe('charter');
  });

  it('calls the morning after a walk what it is, and holds everything that was noticed', async () => {
    const lanes: TableLane[] = ['hearth', 'hearth', 'hearth', 'ledger', 'ledger'];
    const noticed = lanes.map((lane, i) => ({ key: `walk:${i}`, lane }));
    // And under it the one thing the town would ask of the two of them.
    await show(sitDown(mockTable([...noticed, { key: 'duets:oak', lane: 'both' }])).session);
    expect(view!.text()).toContain('What you noticed');
    expect(view!.root.querySelectorAll('.card-line')).toHaveLength(6);
    expect(view!.root.querySelector('.card-lines')!.classList.contains('many')).toBe(true);
  });

  it('is no part of a creative valley, and waits for the first deal in one dry line', async () => {
    const quiet = mockSession(mockView({ settings: { ...mockView().settings, mode: 'sandbox' } }));
    quiet.session.mirror.table.value = mockCard;
    await show(quiet.session);
    expect(view!.find('table-corner')).toBeNull();
    view!.unmount();
    await show(sitDown(null).session);
    expect(face()).toBe('waiting');
    expect(view!.get('card-waiting').textContent).toBe('The card is dealt at six.');
  });
});

describe('done', () => {
  it('lands a stamp once, with its thump, in the ink of whoever did it', async () => {
    const mock = sitDown();
    await show(mock.session);
    expect(cues).toEqual([]);
    mock.session.mirror.table.value = stamped(mockCard, { hearth: { done: 1600, by: [1] } });
    await settle();
    const li = view!.get('card-line-hearth');
    expect(li.getAttribute('data-done')).toBe('true');
    expect(li.querySelector('.card-stamp')!.classList.contains('landing')).toBe(true);
    expect(li.querySelector('.stamp-hour')!.textContent).toBe('14:00');
    expect(li.textContent).toContain('Done at 14:00, by Bo.');
    expect(li.querySelector<HTMLElement>('.card-stamp')!.style.getPropertyValue('--seat')).toBe('#3f7f7a');
    // Nothing to put off about a thing that is done.
    expect(view!.find('card-aside-hearth')).toBeNull();
    expect(cues).toEqual(['stamp']);
    // The same card again, or the card seen again after a book, is not another thump.
    mock.session.mirror.table.value = { ...mock.session.mirror.table.value! };
    await settle();
    view!.unmount();
    await show(mock.session);
    expect(cues).toEqual(['stamp']);
    expect(view!.root.querySelector('.card-stamp.landing')).toBeNull();
  });

  it('leaves dry what was stamped before the seat sat down', async () => {
    await show(sitDown(stamped(mockCard, { ledger: { done: 900, by: [0] } })).session);
    expect(view!.get('card-line-ledger').querySelector('.card-stamp')).toBeTruthy();
    expect(cues).toEqual([]);
  });

  it('holds the thump for a seat that has the back up, until it turns the card', async () => {
    const mock = sitDown();
    await show(mock.session);
    await view!.click('card-turn');
    mock.session.mirror.table.value = stamped(mockCard, { both: { done: 2000, by: [0, 1] } });
    await settle();
    expect(cues).toEqual([]);
    await view!.click('feed-fold');
    expect(cues).toEqual(['stamp']);
    expect(view!.get('card-line-both').textContent).toContain('by both of you');
  });

  it('clears in one dry line once the last stamp has been looked at', async () => {
    const mock = sitDown();
    await show(mock.session);
    vi.useFakeTimers();
    const all = { done: 2400, by: [0 as const] };
    await act(() => {
      mock.session.mirror.table.value = stamped(mockCard, { hearth: all, ledger: all, both: all });
    });
    await act(() => void vi.advanceTimersByTime(500));
    expect(face()).toBe('asks');
    await act(() => void vi.advanceTimersByTime(2500));
    expect(face()).toBe('clear');
    expect(view!.get('card-stamps').querySelectorAll('.card-stamp')).toHaveLength(3);
    expect(view!.get('card-clear').textContent!.length).toBeGreaterThan(10);
    expect(view!.find('card-line-hearth')).toBeNull();
    // What was done is still there to read, and the rest will keep.
    expect(view!.get('card-token-hearth').title).toContain(mockCard.lines[0]!.text);
    // Morning: another card.
    await act(() => {
      mock.session.mirror.table.value = { ...mockCard, day: 4, clear: false };
    });
    await act(() => void vi.advanceTimersByTime(50));
    expect(face()).toBe('asks');
    expect(view!.get('table-card').classList.contains('dealt')).toBe(true);
  });

  it('never names a partner to a founder alone', async () => {
    const by = { done: 1000, by: [0 as const] };
    const mock = sitDown(stamped(mockCard, { hearth: by, ledger: { done: 1100 } }), 'solo');
    await show(mock.session);
    expect(view!.root.innerHTML).not.toMatch(/partner|both of you|the two of you|Bo\b/);
    expect(view!.get('card-line-hearth').textContent).toContain('Done at 11:00.');
    expect(view!.get('card-line-ledger').textContent).toContain('by itself');
  });
});

describe('not tonight', () => {
  it('folds the corner and puts that very line away', async () => {
    const mock = sitDown();
    await show(mock.session);
    await view!.click('card-aside-ledger');
    expect(view!.get('card-line-ledger').classList.contains('folding')).toBe(true);
    await act(() => new Promise((r) => setTimeout(r, 200)));
    expect(mock.submitted).toEqual([{ t: 'table.setAside', lane: 'ledger', key: 'larder:fuel' }]);
  });
});

describe('the back', () => {
  it('is the feed, and turns face up again by its own corner', async () => {
    const mock = sitDown();
    await show(mock.session);
    expect(view!.find('alerts')).toBeNull();
    await view!.click('card-turn');
    expect(face()).toBe('back');
    expect(view!.get('alerts').textContent).toContain('Wanted in the lanes');
    await view!.click('feed-fold');
    expect(face()).toBe('asks');
  });

  it('turns edge-on first when things may move', async () => {
    document.documentElement.classList.remove('reduced-motion');
    const mock = sitDown();
    await show(mock.session);
    await view!.click('card-turn');
    expect(view!.get('table-card').classList.contains('turning-out')).toBe(true);
    await act(() => new Promise((r) => setTimeout(r, TURN_OUT_MS + 30)));
    expect(face()).toBe('back');
    expect(view!.get('table-card').classList.contains('turning-in')).toBe(true);
    await act(() => new Promise((r) => setTimeout(r, TURN_IN_MS + 40)));
    expect(view!.get('table-card').className).not.toContain('turning');
  });
});

describe('out of the way', () => {
  it('folds to its marks under a book, and keeps the line in hand while its book is open', async () => {
    const mock = sitDown();
    await show(mock.session);
    mock.session.ui.panel.value = 'chronicle';
    await settle();
    expect(face()).toBe('strip');
    expect(view!.root.querySelectorAll('.card-token')).toHaveLength(3);
    expect(view!.get('card-token-hearth').title).toContain('A lantern anywhere on it.');
    mock.session.ui.panel.value = null;
    await settle();
    await view!.click('card-ask-ledger');
    expect(mock.session.ui.panel.value).toBe('balances');
    expect(mock.session.ui.lens.value).toBe('ledger');
    expect(view!.get('card-in-hand').textContent).toContain('Buy some in');
    // Put down with the book.
    mock.session.ui.panel.value = null;
    await settle();
    expect(face()).toBe('asks');
    expect(mock.session.ui.tableInHand.value).toBeNull();
  });

  it('keeps the ground lit under the line in hand until its tool is put down or it is done', async () => {
    const mock = sitDown();
    const active = signal('inspect');
    (mock.session as unknown as { tools: unknown }).tools = {
      active,
      tool: () => ({ lane: 'hearth' }),
      select: (id: string) => (active.value = id),
    };
    const lit = () => mock.calls.filter((c) => c.method === 'highlight').at(-1)?.args[0] ?? null;
    const line = { ...mockCard.lines[0]!, take: { tool: 'decor', variant: 'lantern' } };
    mock.session.mirror.table.value = { ...mockCard, lines: [line, ...mockCard.lines.slice(1)] };
    await show(mock.session);
    await view!.click('card-ask-hearth');
    expect(active.value).toBe('decor');
    expect(view!.get('card-line-hearth').classList.contains('held')).toBe(true);
    expect(lit()).toMatchObject({ lit: true, tone: 'hearth' });
    active.value = 'inspect';
    await settle();
    expect(lit()).toBeNull();
    expect(view!.get('card-line-hearth').classList.contains('held')).toBe(false);
    // Done while the tool is still out: the light goes, whatever else is in hand.
    await view!.click('card-ask-hearth');
    expect(lit()).toMatchObject({ lit: true });
    const done = { ...line, done: line.since + 10, by: [0 as const] };
    mock.session.mirror.table.value = { ...mockCard, lines: [done, ...mockCard.lines.slice(1)] };
    await settle();
    expect(lit()).toBeNull();
  });

  it('folds down when asked, stays so on this browser, and unfolds again', async () => {
    const mock = sitDown();
    await show(mock.session);
    await view!.click('card-fold');
    expect(face()).toBe('strip');
    view!.unmount();
    const again = sitDown();
    await show(again.session);
    expect(face()).toBe('strip');
    await view!.click('card-fold');
    expect(face()).toBe('asks');
  });
});

describe('while the first days run', () => {
  const both = (session: Session) => h('div', null, h(GuidePanel, { session }), h(TableCard, { session }));

  it("lays the guide's list where the card lies, with the same back, and nothing else beside it", async () => {
    const mock = sitDown(null);
    mock.session.mirror.guide.value = mockGuide;
    view = await mount(both(mock.session));
    await view.click('guide-letter-close');
    expect(view.root.querySelectorAll('.table-corner')).toHaveLength(1);
    expect(face()).toBe('guide');
    expect(view.get('guide-card')).toBeTruthy();
    await view.click('card-turn');
    expect(view.root.querySelectorAll('.table-corner')).toHaveLength(1);
    expect(face()).toBe('back');
    expect(view.find('guide-card')).toBeNull();
    await view.click('feed-fold');
    expect(view.get('guide-card')).toBeTruthy();
    mock.session.ui.panel.value = 'chronicle';
    await settle();
    expect(face()).toBe('strip');
    // Under the book it keeps the job in hand: its name, and how it is done.
    const task = mockGuide.tasks!.find((t) => t.lens === 'hearth' && !t.done)!;
    expect(view.get('guide-in-hand').textContent).toBe(`${task.title}${task.hint}`);
  });

  it('tells a seat that put its list away why there is no card yet', async () => {
    const mock = sitDown(null);
    mock.session.mirror.guide.value = { ...mockGuide, hidden: [true, false] };
    view = await mount(both(mock.session));
    expect(view.find('guide-card')).toBeNull();
    expect(view.get('card-waiting').textContent).toContain('Your partner');
  });
});

describe('by keyboard', () => {
  it('takes the card up with its key, walks it with the arrows, and turns it with the key again', async () => {
    const mock = sitDown();
    await show(mock.session);
    const on = () => document.activeElement?.getAttribute('data-testid');
    expect(tableKey(mock.session)).toBe(true);
    expect(on()).toBe('card-ask-hearth');
    const press = (key: string) =>
      act(() => {
        document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      });
    await press('ArrowDown');
    expect(on()).toBe('card-aside-hearth');
    await press('ArrowDown');
    expect(on()).toBe('card-ask-ledger');
    await press('ArrowUp');
    await press('ArrowUp');
    expect(on()).toBe('card-ask-hearth');
    tableKey(mock.session);
    await settle();
    expect(face()).toBe('back');
    expect(document.activeElement?.closest('.table-card')).toBeTruthy();
    await press('Escape');
    expect(document.activeElement?.closest('.table-card') ?? null).toBeNull();
  });

  it('leaves the key alone when nothing lies on the table', async () => {
    expect(tableKey(mockSession().session)).toBe(false);
  });
});
