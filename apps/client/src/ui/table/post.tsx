// The post on the table: letters, the evening edition, a season's pages. They never open by themselves
// (ui/cards.ts says which cards are post); they wait here as a small stack of envelopes, the newest on
// top, and one of them opens when it is picked up. A letter from somebody in town lies here too, a story's
// or one that introduces something new, since the feed it is a line of is on the back of the card.
import { TICKS_PER_DAY, type LetterView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { fileAll } from '../../app/seasonsHook';
import { cardTitle, openCard, pileEntries } from '../cards';
import { Glyph } from '../icons';
import { letterKey } from '../letters';
import { openLetter } from '../panels/StoryLetter';

/** One thing in the stack. */
export interface Waiting {
  title: string;
  glyph: string;
  open(): void;
}

/** Days a story letter nobody has opened stays on the table; it is in the Letters after. */
const LETTER_DAYS = 2;

/** The story letters still sealed, newest first. The clock is only glanced at: a letter's going is no hurry. */
function sealed(session: Session): LetterView[] {
  const read = session.ui.lettersRead.value;
  const since = session.mirror.tick.peek() - LETTER_DAYS * TICKS_PER_DAY;
  return session.mirror.letters.value
    .filter((l) => l.tick >= 0 && l.tick >= since && !read.has(letterKey(l)))
    .sort((a, b) => b.tick - a.tick);
}

const fromWhom = (l: LetterView) => `A letter from ${l.from}`;

/** Everything that waits, the one a click opens first: what folk wrote, then what was printed. */
export function postWaiting(session: Session): Waiting[] {
  const ui = session.ui;
  const letters = [...ui.postLetters.value].reverse().map((l) => ({
    title: fromWhom(l),
    glyph: 'letter',
    open: () => {
      ui.postLetters.value = ui.postLetters.peek().filter((x) => x !== l);
      openLetter(session, l);
    },
  }));
  const stories = sealed(session).map((l) => ({
    title: fromWhom(l),
    glyph: 'heart',
    open: () => openLetter(session, l),
  }));
  const pile = [...pileEntries(session)].reverse().map((e) => ({
    title: cardTitle(ui, e.panel),
    glyph: e.glyph,
    open: () => openCard(ui, e.panel),
  }));
  return [...letters, ...stories, ...pile];
}

/** A letter as it lies face up: the address in three strokes, and what it is about for a postage stamp. */
export function PostPicture({ session }: { session: Session }) {
  const waiting = postWaiting(session);
  const under = Math.min(2, waiting.length + session.ui.almanacQueue.value.length - 1);
  return (
    <span class="post-stack">
      {under > 1 && <i class="post-sheet third" />}
      {under > 0 && <i class="post-sheet second" />}
      <i class="post-sheet" />
      <svg class="post-address" viewBox="0 0 42 31" aria-hidden="true">
        <path d="M6 14.5h12M6 19h15M6 23.5h9" />
      </svg>
      {waiting[0] && (
        <span class="post-postage">
          <Glyph id={waiting[0].glyph} />
        </span>
      )}
    </span>
  );
}

/** Puts the whole stack away unread. */
export function FileAll({ session }: { session: Session }) {
  const file = () => {
    const ui = session.ui;
    fileAll(ui);
    ui.postLetters.value = [];
    ui.lettersRead.value = new Set([...ui.lettersRead.value, ...sealed(session).map(letterKey)]);
  };
  return (
    <button
      type="button"
      class="thing-slip-button"
      data-testid="post-file-all"
      title="Put it all away. What is filed stays readable in its book."
      onClick={file}
    >
      file all
    </button>
  );
}
