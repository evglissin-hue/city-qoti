// The post on the table: letters, the evening edition, a season's pages. They never open by themselves
// (ui/cards.ts says which cards are post); they wait here as a small stack of envelopes, the newest on
// top, and one of them opens when it is picked up.
import type { Session } from '../../app/session';
import { fileAll } from '../../app/seasonsHook';
import { pileEntries } from '../cards';
import { Glyph } from '../icons';

/** A letter as it lies face up: the address in three strokes, and what it is about for a postage stamp. */
export function PostPicture({ session }: { session: Session }) {
  const pile = pileEntries(session);
  const top = pile[pile.length - 1];
  const under = Math.min(2, pile.length + session.ui.almanacQueue.value.length - 1);
  return (
    <span class="post-stack">
      {under > 1 && <i class="post-sheet third" />}
      {under > 0 && <i class="post-sheet second" />}
      <i class="post-sheet" />
      <svg class="post-address" viewBox="0 0 42 31" aria-hidden="true">
        <path d="M6 14.5h12M6 19h15M6 23.5h9" />
      </svg>
      {top && (
        <span class="post-postage">
          <Glyph id={top.glyph} />
        </span>
      )}
    </span>
  );
}

/** Puts the whole stack away unread. */
export function FileAll({ session }: { session: Session }) {
  return (
    <button
      type="button"
      class="thing-slip-button"
      data-testid="post-file-all"
      title="Put it all away. What is filed stays readable in its book."
      onClick={() => fileAll(session.ui)}
    >
      file all
    </button>
  );
}
