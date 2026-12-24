// A clue where it was found: a slip of paper in a book or on a card, folded over, with a hand-drawn eye on
// it. Unfolding it reads it and pins it to the board, both at once; it stays open where it lay for as long
// as this card is open. Nothing here ever says who it might be.
import type { Session } from '../../app/session';
import { findClue, justOpened, liveRiddle, refKey, unfound } from './riddleState';
import './slip.css';

/** The clues lying at any of these spots (`refKey`), as slips; nothing at all when there are none. */
export function ClueSlips({ session, at }: { session: Session; at: readonly string[] }) {
  const riddle = liveRiddle(session);
  void session.mirror.tick.value;
  if (!riddle) return null;
  const here = riddle.clues.filter(
    (c) =>
      at.includes(refKey(c.ref)) &&
      (justOpened(session, riddle, c) || unfound(session, riddle).some((u) => u.id === c.id)),
  );
  if (here.length === 0) return null;
  return (
    <div class="clue-slips" data-testid="clue-slips">
      {here.map((c) => {
        const open = !!c.found;
        return (
          <button
            key={c.id}
            type="button"
            class={`clue-slip ${c.half} ${open ? 'open' : 'folded'}`}
            data-testid={`clue-slip-${c.id}`}
            aria-label={open ? c.text : 'A slip of paper, folded. Unfold it.'}
            disabled={open}
            onClick={() => findClue(session, riddle, c)}
          >
            {open ? (
              <>
                <span class="slip-words">{c.text}</span>
                <span class="slip-pinned">On the board.</span>
              </>
            ) : (
              <>
                <SlipEye />
                <span class="slip-words">
                  {c.half === 'numbers'
                    ? 'Something here does not add up.'
                    : 'Somebody has left something here.'}
                </span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** An eye drawn quickly in pencil: what the folded slips and the marks on the ground wear. */
export function SlipEye() {
  return (
    <svg class="slip-eye pictogram" viewBox="0 0 28 18" width="28" height="18" aria-hidden="true">
      <path
        class="fine"
        d="M2 9.6c4-5 8-7.4 12.2-7.4 4.4 0 8 2.3 11.8 6.8-3.8 5-7.6 7.3-11.8 7.3-4.4 0-8.4-2.2-12.2-6.7z"
      />
      <circle class="fine" cx="14" cy="9.2" r="3.6" />
      <circle class="ink-dot" cx="14.4" cy="8.8" r="1.5" />
      <path class="fine" d="M6.4 3.2l-1.6-2M11 1.4L10.6-.6M17.6 1.5l.8-1.9M22 3.6l1.8-1.8" />
    </svg>
  );
}
