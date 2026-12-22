// The tabs over an open book whose door it shares with others (shelf.ts, `BOOK_GROUPS`): one tab a
// book that has something in it, the open one raised, each with a small mark for what is new in it.
import type { Session } from '../app/session';
import { bookMark } from './bookMarks';
import { BOOK_BLURB, tabsFor } from './shelf';
import { toggleBook } from './panels';

export function BookTabs({ session, id }: { session: Session; id: string }) {
  void session.mirror.hamletRevision.value;
  void session.mirror.revision.value;
  void session.ui.lettersRead.value;
  const tabs = tabsFor(session, id, session.ui.lens.value, session.mirror.settings.value.mode);
  if (tabs.length === 0) return null;
  return (
    <nav class="book-tabs" aria-label="Books behind this door" data-testid="book-tabs">
      {tabs.map((b) => {
        const mark = b.id === id ? null : bookMark(session, b.id);
        return (
          <button
            key={b.id}
            type="button"
            class="book-tab"
            aria-current={b.id === id}
            data-testid={`book-tab-${b.id}`}
            data-book={b.id}
            title={`${BOOK_BLURB[b.id] ?? b.label}${b.key ? ` (${b.key.toUpperCase()})` : ''}`}
            onClick={() => {
              if (b.id !== id) toggleBook(session, b.id);
            }}
          >
            {b.label}
            {mark && (
              <span class="book-mark" title={mark.words}>
                {mark.words === 'new' ? '\u2022' : mark.count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
