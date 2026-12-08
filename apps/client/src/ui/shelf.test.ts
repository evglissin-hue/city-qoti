// @vitest-environment happy-dom
// P8C: the Books shelf. Every book has a rule or is always on, a late-game valley satisfies every rule,
// day one holds only the always-on books, and a book new to the shelf wears "new" until it is opened.
import type { BusinessView, FieldGuideEntryView, TownBookView, TrialView } from '@qoti/sim';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Session } from '../app/session';
import { bookMark } from './bookMarks';
import { mockLetters } from './mocks/village';
import { mockFestival } from './mocks/seasons';
import { mockSession } from './mocks/session';
import { booksFor, panels } from './panels';
import {
  forgetOpenedBooks,
  isNewBook,
  markBookOpened,
  onShelf,
  openedBooks,
  shelfFor,
  shelfRules,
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
  m.town.value = { ...m.town.value!, rank: 'village' };
  return session;
}

const ids = (list: readonly { id: string }[]) => list.map((b) => b.id);

beforeEach(() => {
  localStorage.clear();
  forgetOpenedBooks();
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

  it('a late-game Mirror satisfies every rule, so every book is on both lenses that offer it', () => {
    const session = lateGame();
    for (const [id, rule] of shelfRules) expect(rule(session), id).toBe(true);
    for (const lens of ['hearth', 'ledger'] as const)
      expect(ids(shelfFor(session, lens, 'standard'))).toEqual(ids(booksFor(lens, 'standard')));
  });

  it('day one: the Hearth has Wishes and the Chronicle, the Ledger its three, and the town the Pattern Book', () => {
    const session = dayOne();
    expect(ids(shelfFor(session, 'hearth', 'standard'))).toEqual(['wishes', 'patterns', 'chronicle']);
    expect(ids(shelfFor(session, 'ledger', 'standard'))).toEqual([
      'balances',
      'patterns',
      'purse',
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
