// The hand as it lies on the table beside the day's card (ui/table/objects.ts): a fan of backs while the
// cards are out, and then the season's two, small and face up, each with how far along it is under it.
// It opens the card table; it is there while there is anything on that.
import type { Session } from '../../app/session';
import { Painting } from './Painting';
import { along } from './tableState';
import { objectNews, objectTitle } from './words';

export function handShown(session: Session): boolean {
  const h = session.mirror.hand.value;
  return !!h && (h.draft !== null || h.season !== null);
}

export function openHand(session: Session): void {
  session.ui.panel.value = 'hand';
}

export function handTitle(session: Session): string {
  return objectTitle(session.mirror.hand.value, session.seat, session.mirror.seats.value);
}

export function handNews(session: Session): string {
  return objectNews(session.mirror.hand.value, session.seat);
}

/** The thing itself: 44 by 44. */
export function HandPicture({ session }: { session: Session }) {
  const h = session.mirror.hand.value;
  if (h?.season && !h.draft)
    return (
      <span class="hand-thing">
        {h.season.cards.map((u, i) => (
          <span
            key={u.card}
            class={`hand-thumb ${u.met ? 'met' : ''}`}
            style={{ '--tilt': i === 0 ? '-9deg' : '8deg' }}
          >
            <Painting card={u.card} />
            <i style={{ width: `${Math.round(along(u) * 100)}%` }} />
          </span>
        ))}
      </span>
    );
  return (
    <svg class="pictogram" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      {[-26, -4, 18].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 22 46)`}>
          <rect class="inked of-moss" x="12" y="6" width="19" height="29" rx="2.6" />
          <rect class="hand-thing-key" x="14.4" y="8.4" width="14.2" height="24.2" rx="1.4" />
          <circle class="inked of-cream" cx="21.5" cy="20.5" r="3.7" />
        </g>
      ))}
    </svg>
  );
}
