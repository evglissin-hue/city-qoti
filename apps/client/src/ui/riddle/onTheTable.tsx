// The riddle as it lies on the table beside the card (ui/table/objects.ts): a folded note with a string round
// it. It is there from the morning its question goes up until this seat has seen how it ended.
import type { Session } from '../../app/session';
import { askedToday, endSeen, isDealt, liveRiddle, myHalves, titleOf, today, unfound } from './riddleState';

export function riddleUp(session: Session): boolean {
  const r = liveRiddle(session);
  if (!r) return false;
  return r.stage === 'open' || r.stage === 'named' || !endSeen(session, r);
}

export function takeRiddle(session: Session): void {
  session.ui.panel.value = 'riddle';
}

export function riddleTitle(session: Session): string {
  const view = session.mirror.riddle.value;
  const r = view?.now;
  if (!r) return 'The riddle';
  const title = titleOf(view);
  switch (r.stage) {
    case 'named':
      return `${title}. You know who it was. It is yours to tell, or to keep.`;
    case 'settled':
      return r.answer === 'tell' ? `${title}. Told.` : `${title}. Kept.`;
    case 'stopped':
      return `${title}. It has stopped.`;
    default:
      return unfound(session, r).length > 0
        ? `${title}. There is something of yours still out there.`
        : askedToday(session, r)
          ? `${title}. Somebody has been asked today.`
          : `${title}. Six people it could have been.`;
  }
}

/** What would make it worth picking up again: a clue that can be found, one the other found, an answer, the end. */
export function riddleNews(session: Session): string {
  const r = liveRiddle(session);
  if (!r) return '';
  const mine = myHalves(session, r);
  const day = today(session);
  const theirs = r.clues.filter((c) => !mine.includes(c.half) && c.found).length;
  const dealt = r.clues.filter((c) => isDealt(c, day) && mine.includes(c.half)).length;
  return `${r.season}:${r.stage}:${dealt}:${theirs}:${r.asked.length}`;
}

/** The thing itself, 44 by 44: a note folded in three, tied across with string. */
export function RiddlePicture({ session }: { session: Session }) {
  const r = liveRiddle(session);
  const over = r?.stage === 'settled' || r?.stage === 'stopped';
  return (
    <svg class="pictogram riddle-note" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <path class="flat petition-shade" d="M7 13.5l30-3 2.4 22-30.4 3.6z" />
      <path class="inked of-cream" d="M4.6 11.6L35 8.2l2.2 21.4L6.8 33.2z" />
      <path class="fine" d="M5.4 18.2l30.4-3.4M6 24.6l30.6-3.6" />
      <path class="cord" d="M20 9.8l2.4 22.2" />
      <path class="cord" d="M4.8 22.4c10-2.2 20-3.2 31.4-3.4" />
      <path
        class="cord-ink"
        d="M20.6 20.8c-3.6-2.2-6.4-2-6.6.2-.2 2 3.4 2.2 6.8 0 3.2 2.2 6.8 2.6 7 .6.2-2.2-3.4-2.6-7.2-.8z"
      />
      {!over && <path class="hi" d="M9 14.6l5-.6" />}
    </svg>
  );
}
