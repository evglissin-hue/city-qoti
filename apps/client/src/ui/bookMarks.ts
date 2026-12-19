// The Books shelf marks a book with what is new in it: one line per book that has a mark,
// alphabetical; a book without a line here simply shows no mark. The dot on the Books button adds
// them up, so it counts only what arrived since this seat last looked, never a standing list: the
// top bar already says how many wishes wait, and a backlog on a badge is a nag.
import { signal } from '@preact/signals';
import type { Session } from '../app/session';
import { letterKey } from './letters';
import { groupOf, isNewBook } from './shelf';

export interface BookMark {
  /** How many, for the dot on the Books button. */
  count: number;
  /** The words beside the book's name on the shelf ("2 new"). */
  words: string;
}

type MarkReader = (session: Session) => BookMark | null;

const counted = (count: number, words: string): BookMark | null => (count > 0 ? { count, words } : null);

/** What each marked book holds that can be new: the ids a seat has or has not seen yet. */
type ItemReader = (session: Session) => string[];

// prettier-ignore
const ITEMS: ReadonlyMap<string, ItemReader> = new Map<string, ItemReader>([
  ['patterns', (s) => [...s.mirror.patterns.values()].filter((p) => p.hinted && !p.discovered).map((p) => p.id)],
  ['wishes', (s) => [...s.mirror.wishes.keys()].map(String)],
]);

// prettier-ignore
export const bookMarks: ReadonlyMap<string, MarkReader> = new Map<string, MarkReader>([
  ['letters', (s) => counted(s.mirror.letters.value.filter((l) => l.tick >= 0 && !s.ui.lettersRead.value.has(letterKey(l))).length, 'new')],
  ['patterns', (s) => counted(unseen(s, 'patterns'), 'new')],
  ['wishes', (s) => counted(unseen(s, 'wishes'), 'new')],
]);

/**
 * The mark for one book, or null. A book that has just turned up on the shelf wears "new" until it
 * is opened once, unless it already has something more to say.
 */
export function bookMark(session: Session, id: string): BookMark | null {
  const m = bookMarks.get(id)?.(session) ?? null;
  if (m) return { count: m.count, words: `${m.count} ${m.words}` };
  return isNewBook(session, id) ? { count: 1, words: 'new' } : null;
}

/** The mark for a door on the shelf: its own and those of the books behind it, added up. */
export function doorMark(session: Session, id: string): BookMark | null {
  const count = (groupOf(id) ?? [id]).reduce((n, b) => n + (bookMark(session, b)?.count ?? 0), 0);
  if (count === 0) return null;
  const own = bookMark(session, id);
  return own && own.count === count ? own : { count, words: count === 1 ? 'new' : `${count} new` };
}

// --- What a seat has seen ---------------------------------------------------------------------

const KEY = 'qoti.books.seen.';

type Seen = Readonly<Record<string, readonly string[]>>;

const seen = signal<{ valley: string; books: Seen | null }>({ valley: '', books: null });

function load(valley: string): Seen | null {
  try {
    const raw = localStorage.getItem(KEY + valley);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>))
      if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string');
    return out;
  } catch {
    return null;
  }
}

function save(valley: string, books: Seen): void {
  seen.value = { valley, books };
  try {
    localStorage.setItem(KEY + valley, JSON.stringify(books));
  } catch {
    // Optional storage: a mark may show again next visit.
  }
}

/**
 * What this browser has seen of each marked book here. The first time it opens the valley, what is
 * already there counts as seen: a standing list is not news, and only what comes after is.
 */
function seenBooks(session: Session): Seen {
  const valley = session.target.valleyId;
  if (seen.peek().valley !== valley) seen.value = { valley, books: load(valley) };
  const books = seen.value.books;
  if (books) return books;
  const first: Record<string, string[]> = {};
  for (const [id, read] of ITEMS) first[id] = read(session);
  save(valley, first);
  return first;
}

function unseen(session: Session, id: string): number {
  const known = new Set(seenBooks(session)[id] ?? []);
  return (ITEMS.get(id)?.(session) ?? []).filter((x) => !known.has(x)).length;
}

/** Notes everything in a book as seen by this seat (the book is open in front of them). */
export function markBookSeen(session: Session, id: string): void {
  const read = ITEMS.get(id);
  if (!read) return;
  const books = seenBooks(session);
  const now = read(session);
  const before = books[id] ?? [];
  if (now.length === before.length && now.every((x) => before.includes(x))) return;
  // Only what is still there: a granted wish or a found pattern never comes back as new.
  save(session.target.valleyId, { ...books, [id]: now });
}

/** Drops the in-memory copy (a test's way to start over; the stored memory is untouched). */
export function forgetSeenBooks(): void {
  seen.value = { valley: '', books: null };
}
