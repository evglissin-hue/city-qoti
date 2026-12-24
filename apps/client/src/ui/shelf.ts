// Which books are on the Books shelf. A book turns up when it has something in it: each book has a
// rule (a plain function of the session's Mirror and letters), and the always-on ones have none. A
// book off the shelf still opens with its key and from any chip or link that opens it. A book new to
// the shelf wears a "new" mark until its seat opens it once; that memory is kept per browser and
// valley in localStorage, like the other small memories of the client.
//
// Books that are one idea share a door (`BOOK_GROUPS`): the shelf shows the first of a group, and
// each of them opens with a row of tabs for the others, so the shelf holds a handful of doors rather
// than a library. The interface's own choice: nothing in the sim knows of it.
import { signal } from '@preact/signals';
import type { ValleyMode } from '@qoti/content';
import type { Lens } from '@qoti/sim';
import type { Session } from '../app/session';
import { booksFor, panels, type PanelDef } from './panels';
import { riddlesHad } from './riddle/RiddlePages';
import { storybookChapters } from './storybook';
import { rankAtLeast } from './village';

type ShelfRule = (s: Session) => boolean;

/** One line per book that waits for something, alphabetical. A book with no line is always on. */
// prettier-ignore
export const shelfRules: ReadonlyMap<string, ShelfRule> = new Map<string, ShelfRule>([
  ['achievements', (s) => [...s.mirror.achievements.values()].some((a) => a.unlocked)],
  // A trade business (a bakery, a farm), not the specialized buildings the town starts with.
  ['businesses', (s) => [...s.mirror.businesses.values()].some((b) => b.trade !== null)],
  // Drawn from Town rank. A sandbox valley has the brush from the start, and stays the quiet desk
  // with no shelf until its first district is drawn.
  ['districts', (s) => s.mirror.districts.value.length > 0 || rankAtLeast(s.mirror.town.value?.rank, 'town')],
  ['festival', (s) => { const f = s.mirror.festival.value; return !!f?.plan || !!f?.live || !!s.mirror.festivalResult.value; }],
  ['field-guide', (s) => s.mirror.fieldGuide.size > 0],
  ['letters', (s) => s.mirror.letters.value.some((l) => l.tick >= 0) || s.ui.letters.value.length > 0],
  ['projects', (s) => rankAtLeast(s.mirror.town.value?.rank, 'village')],
  ['storybook', (s) => storybookChapters(s.mirror).length > 0 || riddlesHad(s).length > 0],
  ['town-book', (s) => { const b = s.mirror.townBook.value; return (!!b && (b.pages.length > 0 || b.hints.length > 0)) || (s.mirror.meeting.value?.settled.length ?? 0) > 0; }],
  ['watch', (s) => rankAtLeast(s.mirror.town.value?.rank, 'village')],
]);

/** True when the book has something in it (always, for a book with no rule). */
export function onShelf(session: Session, id: string): boolean {
  return shelfRules.get(id)?.(session) ?? true;
}

/**
 * Books that share a door, the door first. The Chronicle keeps the town's records (the diary, its
 * plaques, the Field Guide's sightings and the Storybook to print); the Balances the accounts (goods
 * and coins); the Pattern Book the town's own shape (its patterns, the Town Book's places and its districts).
 */
export const BOOK_GROUPS: readonly (readonly string[])[] = [
  ['balances', 'purse'],
  ['chronicle', 'achievements', 'field-guide', 'storybook'],
  ['patterns', 'town-book', 'districts'],
];

/** The group a book belongs to, or null for a book with a door of its own. */
export function groupOf(id: string): readonly string[] | null {
  return BOOK_GROUPS.find((g) => g.includes(id)) ?? null;
}

/** True for a book that opens from another book's door rather than its own. */
export function folded(id: string): boolean {
  const g = groupOf(id);
  return !!g && g[0] !== id;
}

/** The lens's doors on the shelf now, in toolbar order: one a group, and only books with something in them. */
export function shelfFor(session: Session, lens: Lens, mode: ValleyMode): PanelDef[] {
  void session.mirror.hamletRevision.value;
  void session.mirror.revision.value;
  void session.mirror.town.value;
  void session.mirror.districts.value;
  const offered = booksFor(lens, mode);
  // A book folds behind its group's door, unless the valley's mode offers no such door (a sandbox
  // valley has the Districts book but not the Pattern Book): then it keeps a door of its own.
  const doorless = (id: string) => !offered.some((b) => b.id === groupOf(id)?.[0]);
  return offered.filter((b) => (!folded(b.id) || doorless(b.id)) && onShelf(session, b.id));
}

/**
 * The tabs over an open book: its group's books this lens offers that have something in them (and
 * the open one, however it was opened), in the group's order. Empty for a book alone.
 */
export function tabsFor(session: Session, id: string, lens: Lens, mode: ValleyMode): PanelDef[] {
  const g = groupOf(id);
  if (!g) return [];
  const offered = booksFor(lens, mode);
  const tabs = g
    .map((x) => offered.find((b) => b.id === x) ?? (x === id ? panelById(x) : undefined))
    .filter((b): b is PanelDef => !!b && (b.id === id || onShelf(session, b.id)));
  return tabs.length > 1 ? tabs : [];
}

function panelById(id: string): PanelDef | undefined {
  return panels.find((p) => p.id === id);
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

/** One line a tile or tab carries as its hover text, alphabetical by book id. */
export const BOOK_BLURB: Readonly<Record<string, string>> = {
  achievements: 'Plaques: the feats your town has earned, and what each one gave you.',
  balances:
    'Balances: how much of each family of goods the town has, what it costs, and who trades; the Purse keeps its coins.',
  businesses: 'Businesses: every shop, workshop and farm, and how each is faring.',
  chronicle:
    'Chronicle: the town diary as things happen, with its plaques, the Field Guide and the Storybook.',
  districts:
    'Districts: patches of the town with a policy and a style of their own, and the restyle of what stands.',
  festival: "Festival: plan the season's festival and see how the last one went.",
  'field-guide': 'Field Guide: the birds, beasts and blooms your townsfolk have spotted.',
  letters: 'Letters: notes from the people who have taken an interest in your valley.',
  notebook: 'Notebook: the ideas the town is working toward, and what each will bring.',
  patterns: 'Pattern Book: arrangements that charm the town, and the Town Book of what makes it itself.',
  projects: 'Projects: the large works the whole village can pitch in on.',
  purse: 'Purse: coins in, coins out, loans and the budget.',
  storybook: 'Storybook: the valley so far, laid out to print.',
  'town-book': 'Town Book: the places, specialties and callings that make the town itself.',
  watch: 'Watch: who keeps guard, where they stand, and how the nights have gone.',
  wishes: 'Wishes: what the townsfolk are hoping for, and what would grant it.',
};
