// @vitest-environment happy-dom
// The chapter cards (playtest item 13, then the Town's): when one shows (only after its Charter is
// sealed, once per seat, valley and chapter), what it says, where it leads and how to read it again.
import { content } from '@qoti/content';
import type { TrialView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../app/session';
import {
  chapterDone,
  chapterKey,
  chapterOpen,
  chaptersDone,
  chapterSeen,
  chapterStory,
  chapterUnseen,
  markChapterSeen,
} from '../chapter';
import { GoalPill } from '../GoalPill';
import { mockCharter } from '../mocks/village';
import { mockVillageSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { chapterMade, chapterNext, ChapterPanel } from './Chapter';
import { CharterPanel } from './Charter';

let view: Mounted | null = null;
beforeEach(() => {
  try {
    localStorage.clear();
  } catch {
    // Not available: the tests that need it will say so.
  }
});
afterEach(() => {
  view?.unmount();
  view = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const trial = (status: TrialView['status'], charter = 'village'): TrialView => ({
  kind: 'winter',
  name: 'The First Winter',
  blurb: 'Keep every home warm and fed.',
  charter,
  season: 3,
  year: 1,
  status,
  measured: [],
});

function sessionWith(status: TrialView['status'] | null, seat: 0 | 1 = 0): Session {
  const { session } = mockVillageSession(seat);
  const m = session.mirror;
  m.trial.value = status ? trial(status) : null;
  m.charter.value = { ...mockCharter, rank: 'village', next: null, ready: false };
  return session;
}

describe('the Village chapter trigger', () => {
  it('stays closed until the Village trial has passed', async () => {
    for (const status of ['upcoming', 'running', 'failed', null] as const) {
      const session = sessionWith(status);
      view = await mount(h(ChapterPanel, { session }));
      expect(view.find('chapter'), String(status)).toBeNull();
      expect(session.ui.chapter.value).toBe(false);
      view.unmount();
    }
    // Another Charter's trial does not close this chapter.
    const other = sessionWith('passed');
    other.mirror.trial.value = trial('passed', 'town');
    expect(chapterDone(other.mirror)).toBe(false);
  });

  it('opens by itself once the trial has passed, and is remembered for the seat', async () => {
    const session = sessionWith('passed');
    expect(chapterSeen('mock', 0)).toBe(false);
    view = await mount(h(ChapterPanel, { session }));
    expect(view.find('chapter')).not.toBeNull();
    expect(chapterSeen('mock', 0)).toBe(true);
    expect(localStorage.getItem(chapterKey('mock', 0))).toBe('1');
    await view.click('chapter-close');
    expect(session.ui.chapter.value).toBe(false);
    expect(view.find('chapter')).toBeNull();
  });

  it('shows once per seat: a return visit stays quiet, the other seat still sees it', async () => {
    markChapterSeen('mock', 0);
    const again = sessionWith('passed', 0);
    view = await mount(h(ChapterPanel, { session: again }));
    expect(view.find('chapter')).toBeNull();
    view.unmount();
    const partner = sessionWith('passed', 1);
    view = await mount(h(ChapterPanel, { session: partner }));
    expect(view.find('chapter')).not.toBeNull();
  });

  it('still works when storage is blocked', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(chapterSeen('mock', 0)).toBe(false);
    expect(() => markChapterSeen('mock', 0)).not.toThrow();
    view = await mount(h(ChapterPanel, { session: sessionWith('passed') }));
    expect(view.find('chapter')).not.toBeNull();
  });

  it('can be read again from the Charter board and from the goal pill', async () => {
    markChapterSeen('mock', 0);
    const session = sessionWith('passed');
    view = await mount(h('div', null, h(CharterPanel, { session }), h(ChapterPanel, { session })));
    expect(view.find('chapter')).toBeNull();
    await view.click('open-chapter');
    expect(session.ui.chapter.value).toBe(true);
    expect(view.find('chapter')).not.toBeNull();
    await view.click('chapter-close');
    view.unmount();

    view = await mount(h('div', null, h(GoalPill, { session }), h(ChapterPanel, { session })));
    expect(view.get('goal-pill').textContent).toContain('Village chapter complete');
    await view.click('goal-pill');
    expect(session.ui.chapter.value).toBe(true);
    await view.click('goal-pill');
    expect(session.ui.chapter.value).toBe(false);
  });

  it('offers the title screen flow from the card', async () => {
    const session = sessionWith('passed');
    const calls: string[] = [];
    session.onNewValley = () => calls.push('new');
    view = await mount(h(ChapterPanel, { session }));
    await view.click('chapter-new-valley');
    expect(calls).toEqual(['new']);
    expect(session.ui.chapter.value).toBe(false);
  });
});

describe('the chapter numbers', () => {
  it('counts what the mirror holds', () => {
    const session = sessionWith('passed');
    const m = session.mirror;
    const town = { ...m.town.value!, population: 41, households: 12, wishesGranted: 9 };
    m.town.value = { ...town, festivals: { held: 3, bestStars: 4 } };
    const story = chapterStory(m);
    expect(story).toMatchObject({
      residents: 41,
      households: 12,
      wishes: 9,
      festivalsHeld: 3,
      bestStars: 4,
      founded: 'Year 1, Spring',
    });
    let plaques = 0;
    for (const a of m.achievements.values()) if (a.unlocked) plaques++;
    expect(story.plaques).toBe(plaques);
    let patterns = 0;
    for (const p of m.patterns.values()) if (p.discovered) patterns++;
    expect(story.patterns).toBe(patterns);
    expect(story.species).toBe(m.fieldGuide.size);
    const latest = [...m.chronicle.value].sort((a, b) => b.tick - a.tick)[0];
    expect(story.headline).toBe(latest ? latest.text : null);
    expect(story.homes).toBeGreaterThan(0);
  });

  it('counts what is still open against the content totals', () => {
    const session = sessionWith('passed');
    const m = session.mirror;
    m.renown.value = { points: 12, level: 1, name: 'Spoken Of', next: 30, log: [] };
    const open = chapterOpen(m);
    expect(open.renownToNext).toBe(18);
    expect(open.plaques.of).toBe(content.achievements.length);
    expect(open.species.of).toBe(content.wildlife.length);
    expect(open.patterns.of).toBe(content.patterns.length);
    m.renown.value = { points: 150, level: 5, name: 'Storied', next: null, log: [] };
    expect(chapterOpen(m).renownToNext).toBeNull();
  });

  it('says the honest things, and no em dashes', async () => {
    const session = sessionWith('passed');
    view = await mount(h(ChapterPanel, { session }));
    const text = view.get('chapter').textContent ?? '';
    expect(text).toContain('The Village chapter');
    expect(text).not.toContain('later update');
    expect(view.get('chapter-next').textContent).toContain('Town Charter');
    expect(text).toContain('Found a new valley');
    expect(text).toContain('Every valley');
    expect(text).not.toMatch(/\u2014/);
  });
});

describe('the chapter in a solo valley', () => {
  it('counts the one founder, and the pair in a valley for two', async () => {
    const solo = sessionWith('passed');
    expect(solo.target.mode).toBe('solo');
    view = await mount(h(ChapterPanel, { session: solo }));
    const alone = view.get('chapter').textContent ?? '';
    expect(alone).toContain(`${chapterMade(true)} `);
    expect(alone).not.toMatch(/two of you|you both|partner/i);
    view.unmount();
    const pair = sessionWith('passed');
    pair.target.mode = 'online';
    pair.ui.chapter.value = true; // Seen once already by this seat: read again, as from the Charter board.
    view = await mount(h(ChapterPanel, { session: pair }));
    expect(view.get('chapter').textContent).toContain('Here is what the two of you made in ');
    expect(chapterMade(false)).toBe('Here is what the two of you made in');
  });
});

const townTrial = (status: TrialView['status'], measured: [string, number][] = []): TrialView => ({
  kind: 'raid',
  name: 'The Gang at the Gate',
  blurb: 'See the gang off.',
  charter: 'town',
  season: 1,
  year: 2,
  status,
  measured,
});

/** A valley whose Village is sealed and whose Town Charter is on the board, claimed or sealed. */
function townSession(stage: 'posted' | 'claimed' | 'sealed', seat: 0 | 1 = 0): Session {
  const { session } = mockVillageSession(seat);
  const m = session.mirror;
  if (stage === 'posted') {
    m.trial.value = trial('passed');
    m.charter.value = { ...mockCharter, rank: 'village', next: 'town', charter: 'town', sealed: ['village'] };
  } else if (stage === 'claimed') {
    m.trial.value = townTrial('upcoming');
    m.charter.value = {
      ...mockCharter,
      rank: 'town',
      next: null,
      charter: '',
      goals: [],
      sealed: ['village'],
    };
  } else {
    m.trial.value = townTrial('passed');
    m.charter.value = {
      ...mockCharter,
      rank: 'town',
      next: null,
      charter: '',
      goals: [],
      sealed: ['village', 'town'],
    };
    m.era.value = { era: 'steam', since: 44, opens: { hearth: ['The clinic'], ledger: ['The steam mill'] } };
  }
  return session;
}

describe('chapters read what the County sealed', () => {
  it("keeps the Village chapter through the Town's trial", () => {
    const m = townSession('claimed').mirror;
    expect(chapterDone(m)).toBe(true);
    expect(chapterDone(m, 'town')).toBe(false);
    expect(chaptersDone(m)).toEqual(['village']);
  });

  it("closes the Town chapter at the Town's seal, and only the latest arrives by itself", async () => {
    const session = townSession('sealed');
    const m = session.mirror;
    expect(chaptersDone(m)).toEqual(['village', 'town']);
    expect(chapterUnseen(m, 'mock', 0)).toBe('town');
    view = await mount(h(ChapterPanel, { session }));
    const card = view.get('chapter');
    expect(card.getAttribute('data-chapter')).toBe('town');
    expect(card.textContent).toContain('The Town chapter');
    expect(card.textContent).toContain('saw the gang off');
    // Both are remembered: the older one is read from the board, never sprung on the seat later.
    expect(chapterSeen('mock', 0)).toBe(true);
    expect(chapterSeen('mock', 0, 'town')).toBe(true);
    expect(chapterKey('mock', 0, 'town')).not.toBe(chapterKey('mock', 0));
    expect(chapterUnseen(m, 'mock', 0)).toBeNull();
    expect(chapterUnseen(m, 'mock', 1)).toBe('town');
  });

  it('a seat that read the Village chapter still gets the Town one', async () => {
    markChapterSeen('mock', 0);
    const session = townSession('sealed');
    view = await mount(h(ChapterPanel, { session }));
    expect(view.get('chapter').getAttribute('data-chapter')).toBe('town');
  });

  it('reads a muster as a muster', async () => {
    const session = townSession('sealed');
    session.mirror.trial.value = townTrial('passed', [['muster', 1]]);
    view = await mount(h(ChapterPanel, { session }));
    const text = view.get('chapter').textContent ?? '';
    expect(text).toContain('stood its muster');
    expect(text).not.toContain('gang');
  });

  it('the board keeps both chapters to read again', async () => {
    markChapterSeen('mock', 0);
    markChapterSeen('mock', 0, 'town');
    const session = townSession('sealed');
    view = await mount(h('div', null, h(CharterPanel, { session }), h(ChapterPanel, { session })));
    expect(view.find('chapter')).toBeNull();
    await view.click('open-chapter');
    expect(view.get('chapter').getAttribute('data-chapter')).toBe('village');
    await view.click('chapter-close');
    await view.click('open-chapter-town');
    expect(view.get('chapter').getAttribute('data-chapter')).toBe('town');
  });
});

describe('where a chapter leads', () => {
  it('the Village chapter leads to the Town Charter once it is posted', async () => {
    const session = townSession('posted');
    view = await mount(h(ChapterPanel, { session }));
    expect(view.get('chapter-next').textContent).toContain('pinned to the board');
    await view.click('chapter-next-open');
    expect(session.ui.chapter.value).toBe(false);
    expect(session.ui.panel.value).toBe('charter');
  });

  it('says what is true at every stage, and never the old excuse', () => {
    const posted = townSession('posted').mirror.charter.value;
    const claimed = townSession('claimed').mirror.charter.value;
    const sealed = townSession('sealed').mirror;
    expect(chapterNext('village', posted, null).button).toBe('See the Town Charter');
    expect(chapterNext('village', claimed, null).text).toContain('the Town chapter');
    expect(chapterNext('village', claimed, null).button).toBeUndefined();
    expect(chapterNext('village', null, null).text).toContain('writing out the Town Charter');
    const town = chapterNext('town', sealed.charter.value, sealed.era.value);
    expect(town.text).toContain('The Age of Steam has begun');
    expect(town.text).toContain('Market Town Charter comes in a later update');
    expect(town.button).toBe('See what the age opened');
    expect(chapterNext('town', sealed.charter.value, null).button).toBeUndefined();
    for (const line of [
      chapterNext('village', posted, null),
      chapterNext('village', claimed, null),
      chapterNext('village', null, null),
      town,
    ]) {
      expect(line.text).not.toMatch(/\u2014|!/);
      expect(line.text).not.toMatch(/The Town Charter comes in a later update/);
    }
  });
});
