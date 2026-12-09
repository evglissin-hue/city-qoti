// P8C: which books are on the Books shelf. A book turns up when it has something in it: each book has
// a rule (a plain function of the session's Mirror and letters), and the always-on ones have none.
// A book off the shelf still opens with its key and from any chip or link that opens it. A book new
// to the shelf wears a "new" mark until its seat opens it once; that memory is kept per browser and
// valley in localStorage, like the other small memories of the client.
import { signal } from '@preact/signals';
import type { ValleyMode } from '@qoti/content';
import type { Lens } from '@qoti/sim';
import type { Session } from '../app/session';
import { booksFor, type PanelDef } from './panels';
import { storybookChapters } from './storybook';
import { rankAtLeast } from './village';

type ShelfRule = (s: Session) => boolean;

/** One line per book that waits for something, alphabetical. A book with no line is always on. */
// prettier-ignore
export const shelfRules: ReadonlyMap<string, ShelfRule> = new Map<string, ShelfRule>([
  ['achievements', (s) => [...s.mirror.achievements.values()].some((a) => a.unlocked)],
  // A trade business (a bakery, a farm), not the specialized buildings the town starts with.
  ['businesses', (s) => [...s.mirror.businesses.values()].some((b) => b.trade !== null)],
  ['festival', (s) => { const f = s.mirror.festival.value; return !!f?.plan || !!f?.live || !!s.mirror.festivalResult.value; }],
  ['field-guide', (s) => s.mirror.fieldGuide.size > 0],
  ['letters', (s) => s.mirror.letters.value.some((l) => l.tick >= 0) || s.ui.letters.value.length > 0],
  ['projects', (s) => rankAtLeast(s.mirror.town.value?.rank, 'village')],
  ['storybook', (s) => storybookChapters(s.mirror).length > 0],
  ['town-book', (s) => { const b = s.mirror.townBook.value; return !!b && (b.pages.length > 0 || b.hints.length > 0); }],
  ['watch', (s) => rankAtLeast(s.mirror.town.value?.rank, 'village')],
]);

/** True when the book has something in it (always, for a book with no rule). */
export function onShelf(session: Session, id: string): boolean {
  return shelfRules.get(id)?.(session) ?? true;
}

/** The lens's books that are on the shelf now, in toolbar order. */
export function shelfFor(session: Session, lens: Lens, mode: ValleyMode): PanelDef[] {
  void session.mirror.hamletRevision.value;
  void session.mirror.revision.value;
  void session.mirror.town.value;
  return booksFor(lens, mode).filter((b) => onShelf(session, b.id));
}

// --- The "new" mark ---------------------------------------------------------------------------

const KEY = 'qoti.books.opened.';

const opened = signal<{ valley: string; ids: ReadonlySet<string> }>({ valley: '', ids: new Set() });

function load(valley: string): ReadonlySet<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY + valley) ?? '[]') as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

/** The books this browser has opened in this valley (a signal read, so the shelf repaints). */
export function openedBooks(session: Session): ReadonlySet<string> {
  const valley = session.target.valleyId;
  if (opened.peek().valley !== valley) opened.value = { valley, ids: load(valley) };
  return opened.value.ids;
}

/** Drops the in-memory copy (a test's way to start over; the stored memory is untouched). */
export function forgetOpenedBooks(): void {
  opened.value = { valley: '', ids: new Set() };
}

/** Remembers that a seat has opened this book here. */
export function markBookOpened(session: Session, id: string): void {
  if (openedBooks(session).has(id)) return;
  const ids = new Set([...opened.peek().ids, id]);
  opened.value = { valley: session.target.valleyId, ids };
  try {
    localStorage.setItem(KEY + session.target.valleyId, JSON.stringify([...ids]));
  } catch {
    // Optional storage: the mark may show again next visit.
  }
}

/** A book that waits for something and has not been opened since it turned up. */
export function isNewBook(session: Session, id: string): boolean {
  return shelfRules.has(id) && onShelf(session, id) && !openedBooks(session).has(id);
}

// --- What each book is for ---------------------------------------------------------------------

/** One line a tile carries as its hover text, alphabetical by book id. */
export const BOOK_BLURB: Readonly<Record<string, string>> = {
  achievements: 'Plaques: the feats your town has earned, and what each one gave you.',
  balances: 'Balances: how much of each family of goods the town has, what it costs, and who trades.',
  businesses: 'Businesses: every shop, workshop and farm, and how each is faring.',
  chronicle: 'Chronicle: the town diary, written as things happen.',
  festival: "Festival: plan the season's festival and see how the last one went.",
  'field-guide': 'Field Guide: the birds, beasts and blooms your townsfolk have spotted.',
  letters: 'Letters: notes from the people who have taken an interest in your valley.',
  notebook: 'Notebook: the ideas the town is working toward, and what each will bring.',
  patterns: 'Pattern Book: arrangements that charm the town, and the pieces they unlock.',
  projects: 'Projects: the large works the whole village can pitch in on.',
  purse: 'Purse: coins in, coins out, loans and the budget.',
  storybook: 'Storybook: the valley so far, laid out to print.',
  'town-book': 'Town Book: the places, specialties and callings that make the town itself.',
  watch: 'Watch: who keeps guard, where they stand, and how the nights have gone.',
  wishes: 'Wishes: what the townsfolk are hoping for, and what would grant it.',
};
