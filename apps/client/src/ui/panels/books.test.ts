import { content } from '@qoti/content';
// @vitest-environment happy-dom
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockAwayLetter } from '../mocks/hamlet';
import { swatchHex } from '../swatches';
import { mockSession, mockView } from '../mocks/session';
import { button, mount, settle, type Mounted } from '../test/dom';
import { AchievementsPanel } from './Achievements';
import { AlertsPanel } from './Alerts';
import { AwayLetterPanel } from './AwayLetter';
import { ChroniclePanel, chronicleDays } from './Chronicle';
import { CustomizePanel } from './Customize';
import { PatternBookPanel } from './PatternBook';
import { PeoplePanel } from './People';
import { WishesPanel } from './Wishes';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

describe('the townsfolk', () => {
  it('lists everyone with work and mood, filters, and finds a resident', async () => {
    const { session, calls } = mockSession();
    const all = [...session.mirror.residents.values()];
    view = await mount(h(PeoplePanel, { session }));
    expect(view.text()).toContain(`${all.length} residents`);
    expect(view.root.querySelectorAll('.people-list li')).toHaveLength(all.length);
    await view.click('people-children');
    expect(view.root.querySelectorAll('.people-list li')).toHaveLength(
      all.filter((r) => r.stage === 'child').length,
    );
    await view.click('people-all');
    const first = all[0]!;
    await view.click(`person-${first.id}`);
    expect(session.ui.selection.value).toEqual({ kind: 'resident', id: first.id });
    expect(calls.some((c) => c.method === 'focus')).toBe(true);
  });

  it('P9F: names each one by folk and tier, as a person, with no species word in sight', async () => {
    const { session } = mockSession();
    view = await mount(h(PeoplePanel, { session }));
    const text = view.text();
    // The mock town's Thistledowns are Meadowfolk settlers; "Meadowfolk, Settler" read as an echo.
    expect(text).toContain('Meadowfolk settler');
    const labels = [...view.root.querySelectorAll('.portrait')].map(
      (p) => p.getAttribute('aria-label') ?? '',
    );
    expect(labels.length).toBeGreaterThan(0);
    for (const l of labels) expect(l).toMatch(/^One of the \w+folk$/);
    for (const sp of content.species) {
      expect(text.toLowerCase()).not.toContain(sp.id);
      expect(labels.join(' ').toLowerCase()).not.toContain(sp.id);
    }
  });
});

describe('wishes', () => {
  it('lists every wish with who, lane and time left, and highlights the target area', async () => {
    const { session, calls } = mockSession();
    view = await mount(h(WishesPanel, { session }));
    const text = view.text();
    expect(text).toContain('3 wishes open, 2 granted so far');
    expect(text).toContain('bench by the river');
    expect(text).toContain('fresh fish');
    expect(view.root.querySelectorAll('li.wish')).toHaveLength(3);
    expect(view.root.querySelectorAll('.lane-tag.ledger')).toHaveLength(1);
    await view.click('wish-40');
    expect(session.ui.wishFocus.value).toBe(40);
    expect(calls.find((c) => c.method === 'highlight')?.args[0]).toEqual({
      x: 54,
      z: 49,
      radius: 4,
      tone: 'hearth',
    });
    await view.click('wish-40');
    expect(session.ui.wishFocus.value).toBeNull();
    expect(calls.filter((c) => c.method === 'highlight').pop()?.args[0]).toBeNull();
    await view.click(view.root.querySelector('li.wish button.who')!);
    expect(session.ui.selection.value).toEqual({ kind: 'resident', id: 12 });
  });

  it('says so gently when nobody wishes for anything', async () => {
    const { session } = mockSession(mockView({ wishes: [] }));
    view = await mount(h(WishesPanel, { session }));
    expect(view.text()).toContain('Nobody is wishing for anything right now');
  });
});

describe('the Pattern Book', () => {
  it('opens on the contents: found pages, hints, and blank pages still to come', async () => {
    const { session } = mockSession();
    view = await mount(h(PatternBookPanel, { session }));
    const text = view.text();
    expect(text).toContain(`2 of ${content.patterns.length} pages written`);
    expect(view.get('page-well-gathering-place').textContent).toContain('Well Gathering Place');
    expect(view.get('page-sitting-wall').textContent).toContain('A page not yet found');
    expect((view.get('page-pocket-park') as HTMLButtonElement).disabled).toBe(true);
    expect(text).toContain('Hints in the margin');
    expect(text).toContain(content.patternById.get('sitting-wall')!.hint);
  });

  it('shows a found page with flavor, date, credit and unlocks, and a hinted one with its hint', async () => {
    const { session, calls } = mockSession();
    view = await mount(h(PatternBookPanel, { session }));
    await view.click('page-well-gathering-place');
    let page = view.get('book-page').textContent ?? '';
    expect(page).toContain('Everyone needs water');
    expect(page).toContain('Spring 3');
    expect(page).toContain('you and Bo');
    expect(page).toContain('together');
    expect(page).toContain('Curved bench');
    await view.click(button(view.root, 'Show me the first one'));
    expect(calls.find((c) => c.method === 'highlight')?.args[0]).toMatchObject({ x: 57, z: 52 });
    await view.click('book-next');
    page = view.get('book-page').textContent ?? '';
    expect(page).toContain('Tree Place');
    expect(page).toContain('by Bo');
    await view.click('page-lantern-walk');
    page = view.get('book-page').textContent ?? '';
    expect(page).toContain('Not yet found');
    expect(page).toContain(content.patternById.get('lantern-walk')!.hint);
  });
});

describe('Lay it out', () => {
  it('shows on discovered pages with a layout and picks the layout tool', async () => {
    const { session } = mockSession();
    const picked: string[] = [];
    (session as { tools: unknown }).tools = {
      active: { value: 'decor' },
      select: (id: string) => picked.push(id),
    };
    session.ui.panel.value = 'patterns';
    view = await mount(h(PatternBookPanel, { session }));
    expect(view.find('pattern-lay-out')).toBeNull();
    await view.click('page-lantern-walk');
    expect(view.find('pattern-lay-out')).toBeNull();
    await view.click('page-well-gathering-place');
    const lay = view.get('pattern-lay-out');
    expect(lay.getAttribute('title')).toBe('Sketch this pattern as a plan you can approve');
    expect(lay.textContent).toBe('Lay it out');
    await view.click('pattern-lay-out');
    expect(picked).toEqual(['layout']);
    expect(session.ui.panel.value).toBeNull();
  });
});

describe('the Chronicle', () => {
  it('groups entries by day, newest first, as a gazette', async () => {
    const { session } = mockSession();
    view = await mount(h(ChroniclePanel, { session }));
    const text = view.text();
    expect(text).toContain('The Qoti Chronicle');
    expect(text).toContain('6 entries');
    const heads = [...view.root.querySelectorAll('.gazette-day-head')].map((e) => e.textContent);
    expect(heads).toEqual(['Spring, day 3, Year 1', 'Spring, day 2, Year 1', 'Spring, day 1, Year 1']);
    expect(text.indexOf('Well Gathering Place')).toBeLessThan(text.indexOf('founded'));
    expect(chronicleDays([])).toEqual([]);
  });
});

describe('plaques', () => {
  it('shows earned plaques first, with dates and who, and the rest as outlines', async () => {
    const { session } = mockSession();
    view = await mount(h(AchievementsPanel, { session }));
    expect(view.text()).toContain('5 of 26 earned');
    expect(view.get('plaque-well-met').className).toContain('earned');
    expect(view.get('plaque-well-met').textContent).toContain('you and Bo');
    expect(view.get('plaque-balanced-books').className).toContain('waiting');
    expect(view.get('plaque-balanced-books').textContent).toContain(
      content.achievementById.get('balanced-books')!.description,
    );
  });
});

describe('customization', () => {
  it('sends one build.customize per choice and shows it on the sketch', async () => {
    const { session, submitted } = mockSession();
    session.ui.customize.value = 6;
    view = await mount(h(CustomizePanel, { session }));
    expect(view.get('swatch-wall-butter').getAttribute('aria-checked')).toBe('true');
    await view.click('swatch-wall-rose');
    await view.click('swatch-roof-slate');
    await view.click('material-thatch');
    await view.click('detail-shutters');
    await view.click('swatch-wall-rose');
    expect(submitted).toEqual([
      { t: 'build.customize', id: 6, custom: { wall: 'rose' } },
      { t: 'build.customize', id: 6, custom: { roof: 'slate' } },
      { t: 'build.customize', id: 6, custom: { roofMaterial: 'thatch' } },
      { t: 'build.customize', id: 6, custom: { shutters: true } },
      { t: 'build.customize', id: 6, custom: { wall: null } },
    ]);
    const slate = swatchHex('roof', 'slate', '#000000');
    expect(
      view.root.querySelector(
        `svg.house-sketch rect[fill="${slate}"], svg.house-sketch path[fill="${slate}"]`,
      ),
    ).not.toBeNull();
  });

  it('offers flower colors for window boxes, and sends the one picked', async () => {
    const { session, submitted } = mockSession();
    session.ui.customize.value = 6;
    view = await mount(h(CustomizePanel, { session }));
    // The mock baker's workshop has window boxes on, so the flower row shows with Mixed as the default.
    expect(view.get('swatch-flowers-mixed').getAttribute('aria-checked')).toBe('true');
    await view.click('swatch-flowers-cornflower');
    expect(submitted).toEqual([{ t: 'build.customize', id: 6, custom: { windowFlowers: 'cornflower' } }]);
    expect(view.get('swatch-flowers-cornflower').getAttribute('aria-checked')).toBe('true');
  });

  it('writes the sign on Enter, trimmed to 24 characters', async () => {
    const { session, submitted } = mockSession();
    session.ui.customize.value = 6;
    view = await mount(h(CustomizePanel, { session }));
    const input = view.get('sign-input') as HTMLInputElement;
    expect(input.value).toBe('The Warm Loaf');
    input.value = '  Crumb and Daughters, Bakers to the Valley  ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    await view.click(button(view.root, 'Lovely'));
    expect(submitted).toEqual([
      { t: 'build.customize', id: 6, custom: { sign: 'Crumb and Daughters, Bak' } },
    ]);
    expect(session.ui.customize.value).toBeNull();
  });

  it('homes have no sign', async () => {
    const { session } = mockSession();
    session.ui.customize.value = 3;
    view = await mount(h(CustomizePanel, { session }));
    expect(view.find('sign-input')).toBeNull();
  });

  it('P9H: a home picks its seasonal dressing, for itself or its whole row', async () => {
    const { session, submitted } = mockSession();
    session.ui.customize.value = 3;
    view = await mount(h(CustomizePanel, { session }));
    expect(view.get('dressing-whim').getAttribute('aria-checked')).toBe('true');
    expect(view.find('dress-sketch')).toBeNull();
    await view.click('dressing-front');
    expect(submitted).toEqual([{ t: 'build.customize', id: 3, custom: { dressing: 'front' } }]);
    expect(view.get('dressing-front').getAttribute('aria-checked')).toBe('true');
    expect(view.find('dress-sketch')).not.toBeNull();
    expect(view.text()).toMatch(/This (spring|summer|autumn|winter): .+along the eaves/);
    // The row: the cottage next door (a short gap) comes too; the one down the lane does not.
    await view.click('dress-street');
    const street = submitted.slice(1);
    expect(street.some((c) => c.t === 'build.customize' && c.id === 4)).toBe(true);
    expect(street.some((c) => c.t === 'build.customize' && c.id === 5)).toBe(false);
    expect(street.every((c) => c.t === 'build.customize' && c.custom.dressing === 'front')).toBe(true);
    expect(view.find('program-pick')).toBeNull();
  });

  it('P9H: a shop has no seasonal dressing; the bandstand has a program', async () => {
    const { session, submitted } = mockSession();
    session.ui.customize.value = 6;
    view = await mount(h(CustomizePanel, { session }));
    expect(view.find('dressing-pick')).toBeNull();
    expect(view.find('program-pick')).toBeNull();
    view.unmount();
    const stand = { ...session.mirror.buildings.get(3)!, id: 77, def: 'bandstand' };
    session.mirror.buildings.set(77, stand);
    session.ui.customize.value = 77;
    view = await mount(h(CustomizePanel, { session }));
    expect(view.find('dressing-pick')).toBeNull();
    expect(view.get('tune-airs').getAttribute('aria-checked')).toBe('true');
    expect(view.text()).toContain('Rest the band');
    await view.click('tune-rest');
    expect(submitted).toEqual([{ t: 'build.customize', id: 77, custom: { tune: 'rest' } }]);
  });
});

describe('while you were away', () => {
  it('writes a letter: days away, what changed, the news and notes left', async () => {
    const { session } = mockSession();
    session.ui.letter.value = { ...mockAwayLetter, seat: 0 };
    view = await mount(h(AwayLetterPanel, { session }));
    const text = view.text();
    expect(text).toContain('Dear Ada,');
    expect(text).toContain('You were away for 2 days');
    expect(text).toContain('Residents');
    expect(text).toContain('380');
    expect(text).toContain('412');
    expect(text).toContain('The first bread in Qoti');
    expect(text).toContain('Smells better than the brickworks');
    expect(text).toContain('Bo and the valley');
    await view.click('letter-close');
    expect(session.ui.letter.value).toBeNull();
  });
});

describe('alerts', () => {
  it('Hearth hears about new wishes and pattern hints; Ledger no longer about one idle building', async () => {
    const { session } = mockSession();
    session.mirror.tick.value = 2 * 4800 + 100;
    view = await mount(h(AlertsPanel, { session }));
    let text = view.text();
    expect(text).toContain('Wanted in the lanes');
    expect(text).toContain('fresh fish');
    // P4B: the row says it short; the whole sentence is its tooltip.
    expect(text).toContain('3 hints in the Pattern Book');
    expect(text).not.toContain('Baker:');
    view.unmount();

    session.ui.lens.value = 'ledger';
    view = await mount(h(AlertsPanel, { session }));
    text = view.text();
    // P4B: one building's trouble is a sign over its roof, not a line here (the baker waits for inputs).
    expect(text).not.toContain('Baker');
    expect(text).not.toContain('fresh fish');
  });

  it('lists what is wanted first and counts only that; news waits under it', async () => {
    const { moreWords } = await import('./Alerts');
    expect(moreWords(2, 0)).toBe('and 2 more');
    expect(moreWords(2, 1)).toBe('and 2 more, and one bit of news');
    expect(moreWords(0, 3)).toBe('3 bits of news');
    const { session } = mockSession();
    session.mirror.tick.value = 2 * 4800 + 100;
    // A first sighting today is news: nothing is asked of anyone.
    session.mirror.fieldGuide.set('wren', {
      species: 'wren',
      count: 1,
      firstTick: session.mirror.tick.value - 50,
    } as never);
    const v = (view = await mount(h(AlertsPanel, { session })));
    const count = v.root.querySelector('.alert-count')!.textContent;
    const rows = () =>
      [...v.root.querySelectorAll('[data-testid^="alert-"]')].map((e) => e.getAttribute('data-testid'));
    expect(rows()).not.toContain('alert-species-wren');
    expect(v.get('feed-more').textContent).toMatch(/bit of news/);
    await v.click('feed-more');
    expect(rows()).toContain('alert-species-wren');
    expect(rows().indexOf('alert-species-wren')).toBe(rows().length - 1);
    expect(v.get('feed-news').textContent).toBe('News');
    // The count is the wants alone.
    expect(Number(count)).toBe(rows().length - 1);
  });

  it('warns about lean times and empty larders, and a dismissal sticks', async () => {
    const { session } = mockSession(
      mockView({
        budget: { treasury: -500, leanTimes: true, today: [], yesterday: [], season: [], lastSeason: null },
        stocks: { lines: [] },
      }),
    );
    session.ui.lens.value = 'ledger';
    view = await mount(h(AlertsPanel, { session }));
    expect(view.get('alert-lean').textContent).toContain('Lean times');
    await view.click(view.get('alert-lean').querySelector('.dismiss')!);
    expect(view.find('alert-lean')).toBeNull();
    expect(session.ui.dismissed.value.has('lean')).toBe(true);
  });

  it('stays quiet in a creative valley', async () => {
    const { session } = mockSession(mockView({ settings: { ...mockView().settings, mode: 'sandbox' } }));
    view = await mount(h(AlertsPanel, { session }));
    expect(view.find('alerts')).toBeNull();
  });
});
