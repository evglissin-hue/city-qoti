// P4B: the post pile. Cards that are not moments (the evening edition, a season's pages, a festival's
// result, a story letter, the chapter, the away letter) never open by themselves: they wait here, in
// one small pile above the toolbar, and open when the player clicks it. See ui/cards.ts for which
// cards are post and the rules for opening and filing them.
import type { Session } from '../app/session';
import { fileAll } from '../app/seasonsHook';
import { cardQueue, cardTitle, openCard, pileEntries } from './cards';
import { Glyph } from './icons';
import './post.css';

export function PostPile({ session }: { session: Session }) {
  // The pile steps back while a card is on show: one thing at a time.
  if (cardQueue(session).length > 0) return null;
  const pile = pileEntries(session);
  if (pile.length === 0) return null;
  const queued = session.ui.almanacQueue.value.length;
  const total = pile.length + queued;
  const newest = pile[pile.length - 1]!;
  const words = cardTitle(session.ui, newest.panel);
  const names = [...pile].reverse().map((e) => cardTitle(session.ui, e.panel));
  return (
    <div class="post-pile" data-testid="post-pile" data-count={total}>
      <button
        type="button"
        class="post-open"
        data-testid={`pile-item-${newest.panel}`}
        title={names.join('\n')}
        aria-label={`Open: ${words}${total > 1 ? `, ${total - 1} more waiting` : ''}`}
        onClick={() => openCard(session.ui, newest.panel)}
      >
        <span class="post-sheets" aria-hidden="true">
          <i />
          <i />
          <Glyph id={newest.glyph} />
        </span>
        <span class="post-words">{words}</span>
        {total > 1 && <span class="post-count">{total}</span>}
      </button>
      <button
        type="button"
        class="post-file"
        data-testid="post-file-all"
        title="Put it all away. What is filed stays readable in its book."
        onClick={() => fileAll(session.ui)}
      >
        file all
      </button>
    </div>
  );
}
