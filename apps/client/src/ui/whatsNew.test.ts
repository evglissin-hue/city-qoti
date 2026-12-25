// @vitest-environment happy-dom
// The note on what is new: the data each cycle fills in, which entries a browser is shown, and the
// letter itself, read once and put away.
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeCard, seasonsEscape } from '../app/seasonsHook';
import { cardQueue, cardTitle, CARDS, isQuiet, pileEntries, postQuietly } from './cards';
import { mockVillageSession } from './mocks/session';
import { WhatsNewPanel } from './panels/WhatsNew';
import { mount, type Mounted } from './test/dom';
import { markNewsRead, readSeen, shortDay, unreadNews, WHATS_NEW, type NewsEntry } from './whatsNew';

const entry = (date: string): NewsEntry => ({ date, lines: [`Something changed on ${date}.`] });
const LOG = [entry('2027-03-01'), entry('2027-02-01'), entry('2027-01-01'), entry('2026-12-01')];

describe('the note on what is new: its entries', () => {
  it('stand newest first, one a day, each a few plain sentences', () => {
    expect(WHATS_NEW.length).toBeGreaterThan(0);
    const dates = WHATS_NEW.map((e) => e.date);
    for (const d of dates) expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect([...dates].sort().reverse()).toEqual(dates);
    expect(new Set(dates).size).toBe(dates.length);
    for (const e of WHATS_NEW) {
      expect(e.lines.length, e.date).toBeGreaterThanOrEqual(1);
      expect(e.lines.length, e.date).toBeLessThanOrEqual(6);
      for (const line of e.lines) {
        expect(line, e.date).toMatch(/[.!?]$/);
        expect(line.length, line).toBeLessThanOrEqual(140);
        // Written for players: no em dashes, and no cycle ids or file names.
        expect(line, line).not.toMatch(/\u2014/);
        expect(line, line).not.toMatch(/\b(?:[CIPRV]\d{1,2}[A-Z]?|[a-z]+\.(?:ts|tsx|css))\b/);
      }
    }
  });
});

describe('the note on what is new: what a browser is shown', () => {
  it('shows a new player nothing, since nothing is new to them', () => {
    expect(unreadNews(LOG, null, false)).toEqual([]);
  });

  it('shows a player from before the notes only the newest', () => {
    expect(unreadNews(LOG, null, true)).toEqual([LOG[0]]);
  });

  it('shows everything that came since the last one read, up to a week of them', () => {
    expect(unreadNews(LOG, '2027-03-01', true)).toEqual([]);
    expect(unreadNews(LOG, '2027-02-01', true)).toEqual([LOG[0]]);
    expect(unreadNews(LOG, '2026-12-01', true)).toEqual(LOG.slice(0, 3));
    const long = Array.from({ length: 12 }, (_, i) => entry(`2028-01-${String(20 - i).padStart(2, '0')}`));
    expect(unreadNews(long, '2027-12-31', true)).toEqual(long.slice(0, 7));
  });

  it('reads a date it no longer lists by the calendar', () => {
    expect(unreadNews(LOG, '2027-01-15', true)).toEqual([LOG[0], LOG[1]]);
    expect(unreadNews(LOG, '2028-01-01', true)).toEqual([]);
  });

  it('says the day in words', () => {
    expect(shortDay('2026-12-19')).toBe('December 19');
    expect(shortDay('2027-03-01')).toBe('March 1');
  });
});

describe('the note on what is new: the letter', () => {
  let view: Mounted | undefined;
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    view?.unmount();
    view = undefined;
    localStorage.clear();
  });

  it('waits in the pile as a note from Tobias, and is a card like the others', () => {
    const { session } = mockVillageSession();
    expect(CARDS.map((c) => c.panel)).toContain('whats-new');
    session.ui.whatsNew.value = WHATS_NEW;
    postQuietly(session.ui, 'whats-new');
    expect(isQuiet(session, 'whats-new')).toBe(true);
    expect(cardQueue(session)).toEqual([]);
    expect(pileEntries(session).map((e) => e.panel)).toEqual(['whats-new']);
    expect(cardTitle(session.ui, 'whats-new')).toBe('A note from Tobias');
  });

  it('reads out every line, signed by the surveyor, and marks itself read when put away', async () => {
    const { session } = mockVillageSession();
    session.ui.whatsNew.value = WHATS_NEW;
    view = await mount(h(WhatsNewPanel, { session }));
    const text = view.text();
    for (const line of WHATS_NEW[0]!.lines) expect(text).toContain(line);
    expect(text).toContain('Tobias Merriweather, County surveyor');
    expect(readSeen()).toBeNull();
    await view.click('whats-new-close');
    expect(session.ui.whatsNew.value).toBeNull();
    expect(readSeen()).toBe(WHATS_NEW[0]!.date);
    expect(unreadNews(WHATS_NEW, readSeen(), true)).toEqual([]);
  });

  it('writes out the newest day and folds the ones before it, none of them left out', async () => {
    const { session } = mockVillageSession();
    session.ui.whatsNew.value = WHATS_NEW.slice(0, 4);
    view = await mount(h(WhatsNewPanel, { session }));
    const folded = [...view.root.querySelectorAll('details')];
    expect(folded.map((d) => d.querySelector('summary')!.textContent)).toEqual(
      WHATS_NEW.slice(1, 4).map((e) => shortDay(e.date)),
    );
    for (const d of folded) expect(d.hasAttribute('open')).toBe(false);
    for (const line of WHATS_NEW[3]!.lines) expect(folded[2]!.textContent).toContain(line);
    // On its own a day needs no fold and no date.
    session.ui.whatsNew.value = [WHATS_NEW[0]!];
    view.unmount();
    view = await mount(h(WhatsNewPanel, { session }));
    expect(view.root.querySelectorAll('details')).toHaveLength(0);
  });

  it('counts as read when Escape or File all puts it away', () => {
    const { session } = mockVillageSession();
    session.ui.whatsNew.value = WHATS_NEW;
    expect(seasonsEscape(session.ui)).toBe(true);
    expect(readSeen()).toBe(WHATS_NEW[0]!.date);
    localStorage.clear();
    session.ui.whatsNew.value = WHATS_NEW;
    closeCard(session.ui, 'whats-new');
    expect(readSeen()).toBe(WHATS_NEW[0]!.date);
    markNewsRead([]);
    expect(readSeen()).toBe(WHATS_NEW[0]!.date);
  });
});
