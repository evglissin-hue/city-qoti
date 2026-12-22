// @vitest-environment happy-dom
// The Books shelf. Every book has a rule or is always on, a late-game valley satisfies every rule,
// day one holds only the always-on books, and a book new to the shelf wears "new" until it is opened.
import type { BusinessView, DistrictView, FieldGuideEntryView, TownBookView, TrialView } from '@qoti/sim';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Session } from '../app/session';
import { bookMark, doorMark, forgetSeenBooks, markBookSeen } from './bookMarks';
import { mockLetters } from './mocks/village';
import { mockFestival } from './mocks/seasons';
import { mockSession } from './mocks/session';
import { booksFor, panels } from './panels';
import {
  BOOK_GROUPS,
  folded,
  forgetOpenedBooks,
  isNewBook,
  markBookOpened,
  onShelf,
  openedBooks,
  shelfFor,
  shelfRules,
  tabsFor,
} from './shelf';

const ALWAYS_ON = ['balances', 'chronicle', 'notebook', 'patterns', 'purse', 'wishes'];

/** A valley with nothing in it yet: no plaque, sighting, letter, festival, chapter or business. */
function dayOne(): Session {
  const { session } = mockSession();
  const m = session.mirror;
  m.achievements.clear();
  m.fieldGuide.clear();
  m.businesses.clear();
  m.letters.value = [];
  m.festival.value = null;
  m.festivalResult.value = null;
  m.townBook.value = null;
  m.trial.value = null;
  m.town.value = { ...m.town.value!, rank: 'hamlet' };
  return session;
}

/** The same valley grown: every condition a rule looks for is met. */
function lateGame(): Session {
  const session = dayOne();
  const m = session.mirror;
  m.achievements.set('first', { id: 'first', unlocked: true, tick: 1 });
  m.fieldGuide.set('wren', { species: 'wren', count: 1 } as FieldGuideEntryView);
  m.businesses.set(1, { id: 1, trade: 'baker' } as unknown as BusinessView);
  m.letters.value = [...mockLetters];
  m.festival.value = mockFestival;
  m.townBook.value = { pages: [{}], hints: [], callings: [], leanings: [] } as unknown as TownBookView;
  m.trial.value = { status: 'passed', charter: 'village' } as unknown as TrialView;
  // Town rank: the Districts book waits for it (a village has the projects and the watch, not districts).
  m.town.value = { ...m.town.value!, rank: 'town' };
  return session;
}

const ids = (list: readonly { id: string }[]) => list.map((b) => b.id);

beforeEach(() => {
  localStorage.clear();
  forgetOpenedBooks();
  forgetSeenBooks();
});

describe('the shelf rules', () => {
  it('every book with a toolbar button is always on or has a rule, and the always-on ones have none', () => {
    const books = panels.filter((p) => p.side === 'book' && !p.hidden && p.lens);
    for (const b of books) {
      if (ALWAYS_ON.includes(b.id)) expect(shelfRules.has(b.id), b.id).toBe(false);
      else expect(shelfRules.has(b.id), `${b.id} needs a shelf rule or a place in ALWAYS_ON`).toBe(true);
    }
    for (const id of shelfRules.keys())
      expect(
        books.some((b) => b.id === id),
        id,
      ).toBe(true);
  });

  it('a late-game Mirror satisfies every rule, so every door is on both lenses that offer it', () => {
    const session = lateGame();
    for (const [id, rule] of shelfRules) expect(rule(session), id).toBe(true);
    for (const lens of ['hearth', 'ledger'] as const)
      expect(ids(shelfFor(session, lens, 'standard'))).toEqual(
        ids(booksFor(lens, 'standard')).filter((id) => !folded(id)),
      );
    // Six doors in the Hearth and seven in the Ledger, where there were ten and nine books.
    expect(ids(shelfFor(session, 'hearth', 'standard'))).toEqual([
      'wishes',
      'festival',
      'patterns',
      'chronicle',
      'projects',
      'letters',
    ]);
    expect(ids(shelfFor(session, 'ledger', 'standard'))).toEqual([
      'balances',
      'patterns',
      'chronicle',
      'projects',
      'businesses',
      'watch',
      'notebook',
    ]);
  });

  it('day one: the Hearth has Wishes, the Ledger its two, and the town the Pattern Book and the Chronicle', () => {
    const session = dayOne();
    expect(ids(shelfFor(session, 'hearth', 'standard'))).toEqual(['wishes', 'patterns', 'chronicle']);
    expect(ids(shelfFor(session, 'ledger', 'standard'))).toEqual([
      'balances',
      'patterns',
      'chronicle',
      'notebook',
    ]);
    for (const id of [
      'achievements',
      'businesses',
      'festival',
      'field-guide',
      'letters',
      'projects',
      'storybook',
      'town-book',
      'watch',
      'districts',
    ])
      expect(onShelf(session, id), id).toBe(false);
  });

  it('each rule turns on with the one thing it waits for', () => {
    const base = dayOne();
    base.mirror.town.value = { ...base.mirror.town.value!, rank: 'village' };
    expect(onShelf(base, 'watch')).toBe(true);
    expect(onShelf(base, 'projects')).toBe(true);
    const sighted = dayOne();
    sighted.mirror.fieldGuide.set('wren', { species: 'wren', count: 1 } as FieldGuideEntryView);
    expect(onShelf(sighted, 'field-guide')).toBe(true);
    expect(onShelf(sighted, 'letters')).toBe(false);
    const hinted = dayOne();
    hinted.mirror.townBook.value = {
      pages: [],
      hints: [{}],
      callings: [],
      leanings: [],
    } as unknown as TownBookView;
    expect(onShelf(hinted, 'town-book')).toBe(true);
  });
});

describe('the new mark', () => {
  it('a book that has just turned up is new until it is opened once, and the dot counts it', () => {
    const session = dayOne();
    expect(isNewBook(session, 'field-guide')).toBe(false);
    session.mirror.fieldGuide.set('wren', { species: 'wren', count: 1 } as FieldGuideEntryView);
    expect(isNewBook(session, 'field-guide')).toBe(true);
    expect(bookMark(session, 'field-guide')).toEqual({ count: 1, words: 'new' });
    // The always-on books are never "new".
    expect(isNewBook(session, 'wishes')).toBe(false);
    markBookOpened(session, 'field-guide');
    expect(isNewBook(session, 'field-guide')).toBe(false);
    expect(bookMark(session, 'field-guide')).toBeNull();
  });

  it('is remembered per browser and valley', () => {
    const session = lateGame();
    markBookOpened(session, 'watch');
    expect(JSON.parse(localStorage.getItem('qoti.books.opened.mock')!)).toEqual(['watch']);
    // Another valley starts clean; coming back reads the memory again.
    const other = lateGame();
    (other as { target: Session['target'] }).target = { ...other.target, valleyId: 'elsewhere' };
    expect(openedBooks(other).has('watch')).toBe(false);
    expect(openedBooks(session).has('watch')).toBe(true);
  });
});

describe('books that share a door', () => {
  it('every group is registered books, each in one group only, its door a book with a shelf place', () => {
    const seen = new Set<string>();
    for (const g of BOOK_GROUPS) {
      expect(g.length).toBeGreaterThan(1);
      for (const id of g) {
        expect(
          panels.some((p) => p.id === id && p.side === 'book'),
          id,
        ).toBe(true);
        expect(seen.has(id), `${id} is in two groups`).toBe(false);
        seen.add(id);
      }
      const door = panels.find((p) => p.id === g[0])!;
      expect(door.hidden, g[0]).toBeFalsy();
      expect(shelfRules.has(g[0]!), `${g[0]} is a door, so it is always on`).toBe(false);
    }
  });

  it('every book keeps its key, and each book behind a door is offered wherever its door is', () => {
    for (const g of BOOK_GROUPS)
      for (const lens of ['hearth', 'ledger'] as const) {
        const offered = ids(booksFor(lens, 'standard'));
        if (!offered.includes(g[0]!)) continue;
        for (const id of g) expect(offered, `${id} behind ${g[0]} in the ${lens}`).toContain(id);
      }
    const keys = panels.filter((p) => p.side === 'book' && p.key).map((p) => `${p.id}:${p.key}`);
    expect(keys.sort()).toEqual([
      'balances:m',
      'businesses:l',
      'charter:h',
      'chronicle:c',
      'districts:x',
      'letters:o',
      'notebook:n',
      'patterns:b',
      'people:k',
      'purse:p',
      'town-book:u',
      'wishes:j',
    ]);
  });

  it('an open book has tabs for its group, only those with something in them', () => {
    const early = dayOne();
    expect(ids(tabsFor(early, 'chronicle', 'hearth', 'standard'))).toEqual([]);
    expect(ids(tabsFor(early, 'balances', 'ledger', 'standard'))).toEqual(['balances', 'purse']);
    expect(ids(tabsFor(early, 'wishes', 'hearth', 'standard'))).toEqual([]);
    const late = lateGame();
    expect(ids(tabsFor(late, 'field-guide', 'ledger', 'standard'))).toEqual([
      'chronicle',
      'achievements',
      'field-guide',
      'storybook',
    ]);
    expect(ids(tabsFor(late, 'town-book', 'hearth', 'standard'))).toEqual([
      'patterns',
      'town-book',
      'districts',
    ]);
  });
});

describe('the Districts book', () => {
  it('waits for Town rank in a standard valley and sits behind the Pattern Book door', () => {
    const village = dayOne();
    village.mirror.town.value = { ...village.mirror.town.value!, rank: 'village' };
    expect(onShelf(village, 'districts')).toBe(false);
    const town = dayOne();
    town.mirror.town.value = { ...town.mirror.town.value!, rank: 'town' };
    expect(onShelf(town, 'districts')).toBe(true);
    for (const lens of ['hearth', 'ledger'] as const) {
      expect(ids(shelfFor(town, lens, 'standard'))).not.toContain('districts');
      expect(ids(tabsFor(town, 'districts', lens, 'standard'))).toEqual(['patterns', 'districts']);
    }
    expect(folded('districts')).toBe(true);
  });

  it('comes onto a sandbox valley shelf with its first district, with a door of its own', () => {
    const sandbox = dayOne();
    sandbox.mirror.settings.value = { ...sandbox.mirror.settings.value, mode: 'sandbox' };
    // A new creative valley is the quiet desk: nothing on the shelf, so no shelf.
    expect(onShelf(sandbox, 'districts')).toBe(false);
    for (const lens of ['hearth', 'ledger'] as const) expect(shelfFor(sandbox, lens, 'sandbox')).toEqual([]);
    sandbox.mirror.districts.value = [{ id: 1 } as DistrictView];
    expect(onShelf(sandbox, 'districts')).toBe(true);
    for (const lens of ['hearth', 'ledger'] as const)
      expect(ids(shelfFor(sandbox, lens, 'sandbox'))).toContain('districts');
  });
});

describe('the dot counts only what is new', () => {
  const wish = (id: number) =>
    ({ id, template: 'river-bench', text: 'A bench.', lane: 'hearth', createdTick: 0 }) as never;

  it('a standing list is not news: what is there at the first look counts as seen', () => {
    const session = lateGame();
    expect(session.mirror.wishes.size).toBeGreaterThan(0);
    expect(bookMark(session, 'wishes')).toBeNull();
    expect(bookMark(session, 'patterns')).toBeNull();
  });

  it('a wish that comes after is new until the seat opens the Wishes book', () => {
    const session = lateGame();
    expect(bookMark(session, 'wishes')).toBeNull();
    session.mirror.wishes.set(901, wish(901));
    session.mirror.wishes.set(902, wish(902));
    expect(bookMark(session, 'wishes')).toEqual({ count: 2, words: '2 new' });
    markBookSeen(session, 'wishes');
    expect(bookMark(session, 'wishes')).toBeNull();
    // Remembered per browser and valley, and only what is still there.
    session.mirror.wishes.delete(901);
    markBookSeen(session, 'wishes');
    const stored = JSON.parse(localStorage.getItem('qoti.books.seen.mock')!) as Record<string, string[]>;
    expect(stored.wishes).toContain('902');
    expect(stored.wishes).not.toContain('901');
  });

  it('a new hint marks the Pattern Book, and a door adds up the marks of the books behind it', () => {
    const session = lateGame();
    // The Town Book and the Districts book have turned up and not been opened: the door says so.
    expect(isNewBook(session, 'town-book')).toBe(true);
    expect(doorMark(session, 'patterns')).toEqual({ count: 2, words: '2 new' });
    markBookOpened(session, 'districts');
    expect(doorMark(session, 'patterns')).toEqual({ count: 1, words: 'new' });
    const hint = [...session.mirror.patterns.values()].find((p) => !p.hinted && !p.discovered);
    expect(hint).toBeDefined();
    session.mirror.patterns.set(hint!.id, { ...hint!, hinted: true });
    expect(bookMark(session, 'patterns')).toEqual({ count: 1, words: '1 new' });
    expect(doorMark(session, 'patterns')).toEqual({ count: 2, words: '2 new' });
    markBookOpened(session, 'town-book');
    markBookSeen(session, 'patterns');
    expect(doorMark(session, 'patterns')).toBeNull();
  });
});
