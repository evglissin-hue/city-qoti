// The riddle as it lies on the table beside the card (ui/table/objects.ts): a folded note with twine round
// it, untied once it is over. It is there from the morning its question goes up until this seat has seen how it ended.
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

/** The thing itself, 44 by 44: a note folded over, with what is asked on the front of it and twine round it. */
export function RiddlePicture({ session }: { session: Session }) {
  const r = liveRiddle(session);
  const over = r?.stage === 'settled' || r?.stage === 'stopped';
  return (
    <svg class="pictogram riddle-note" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <path class="flat petition-shade" d="M9 12.8l28.6-4 3.2 25-29.6 4.4z" />
      <path class="inked of-white" d="M7.4 8.2l27-3.6 1.4 4.4-27.4 4z" />
      <path class="inked of-cream" d="M5.4 11.8L35 7.6l3.4 24.8-29.6 4.4z" />
      <path class="fine" d="M8 14.2l4.6 3.4M33.4 10.6l-3.6 4.4" />
      <path class="riddle-query" d="M18.2 17.2c-.2-4.6 7.4-5.6 7.6-1.2.1 3-3.5 3.2-3.4 6.4M22.7 25.4v.1" />
      <path class="cord-ink" d="M8 29.6l29.6-4.3" />
      <path class="cord of-wood" d="M8 29.6l29.6-4.3" />
      {!over && (
        <g class="riddle-twine">
          <path d="M28.6 26.8c1.6-3.8 6.2-3.6 4.6-.6-1 1.8-3.4 1.6-4.6.6zM28.6 26.8c-2.4-3.2-6.2-1.8-4.4.6 1.2 1.4 3.4.6 4.4-.6z" />
          <path d="M28.6 27l2.8 5.4M28.4 27l-2.2 5.6" />
        </g>
      )}
    </svg>
  );
}
