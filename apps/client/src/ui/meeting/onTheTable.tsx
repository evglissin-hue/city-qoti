// The petition as it lies on the table beside the card (ui/table/objects.ts): two folded sheets with the
// nail still through them, which open the room at the hall. It is there while a petition is up, and after
// that until this seat has seen the stamp come down, since a partner's hand may bring it down first.
import type { Session } from '../../app/session';
import { chairs, dayOf, filled, sealedAt, stampSeen, titleOf, whenWords } from './meetingState';
import { customById } from '@qoti/content';

/** The petition is up, or it was settled while nobody here was looking. */
export function petitionUp(session: Session): boolean {
  return !!session.mirror.meeting.value?.now || (!!sealedAt(session) && !stampSeen(session));
}

export function takePetition(session: Session): void {
  session.ui.panel.value = 'meeting';
}

/** What it says when the pointer rests on it: the petition, and how things stand with it. */
export function petitionTitle(session: Session): string {
  const m = session.mirror;
  const view = m.meeting.value;
  const town = m.settings.value.townName;
  const sealed = sealedAt(session);
  if (sealed) {
    const name = filled(customById.get(sealed.row.id)?.def.name ?? '', sealed.row.words, town);
    return `Settled at the hall: ${name}. Come and see the seal.`;
  }
  const now = view?.now;
  if (!now) return 'The town meeting';
  const title = titleOf(now, town);
  if (!view.open)
    return `A petition: ${title}. The hall opens at two ${whenWords(now.opens, dayOf(m.tick.value))}.`;
  const seats = chairs(now, m.seats.value, session.seat);
  const them = seats.find((s) => !s.mine && s.hand !== null);
  const mine = seats.find((s) => s.mine && s.hand !== null);
  if (them && !mine) return `A petition: ${title}. ${them.name} has laid a hand on it.`;
  return `A petition: ${title}. The hall is open.`;
}

/** What would make it worth picking up again: another petition, the hall opening, a hand laid, the seal. */
export function petitionNews(session: Session): string {
  const view = session.mirror.meeting.value;
  const sealed = sealedAt(session);
  if (sealed) return `${sealed.meeting.petition}:${sealed.meeting.season}:sealed`;
  const now = view?.now;
  if (!now) return '';
  const others = now.hands.filter(([seat]) => seat !== session.seat).map(([seat, side]) => `${seat}${side}`);
  return `${now.petition}:${now.season}:${view.open ? 'open' : 'shut'}:${others.join()}`;
}

/** The thing itself: 44 by 44. */
export function PetitionPicture({ session }: { session: Session }) {
  const sealed = sealedAt(session) !== null;
  return (
    <svg class="pictogram" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <path class="flat petition-shade" d="M8 12l25 2.4 4 25.6-28.4-1.4z" />
      <path class="inked of-cream" d="M14.6 8.4l22.2 3-3 27-22.4-3.2z" />
      <path class="inked of-white" d="M5.6 11.2l23-3.4 3.6 27.8-23.2 3z" />
      <path class="fine" d="M10.8 17.4l13-1.9M11.5 22.2l15.6-2.3M12.2 27l9.4-1.4" />
      {sealed ? (
        <>
          <path
            class="inked of-red"
            d="M26.6 25.4c2.6-.6 3 1.6 5 2s3.4 1.6 2.8 4-.4 3.6-2.6 4.6-2.4 2.6-5 2-3.6-.6-4.6-2.8-2.4-2.6-1.6-5 .6-3.4 2.8-4 1.6-.4 3.2-.8z"
          />
          <path class="hi" d="M23.8 29.8c.4-1 1-1.6 2-1.8" />
        </>
      ) : (
        <path class="fine" d="M12.9 31.8l15-2.2" />
      )}
      <circle class="flat petition-shade" cx="18.4" cy="11.6" r="3.6" />
      <circle class="inked of-slate" cx="17.4" cy="10" r="3.5" />
      <path class="hi" d="M15.8 9.4c.2-.7.7-1.1 1.4-1.3" />
    </svg>
  );
}
