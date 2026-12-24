// What the town has settled, in the Town Book (docs/spec/12-hearth.md): "Settled at the meeting" among its
// contents, and a page a custom, with what became of it, who asked, who asked for the other, whose hands
// were on it, and the hall's own wax at the foot. Like the anniversaries these pages sit outside the
// book's count: they were argued for, not found.
import { customById, effectIsGift, effectLine } from '@qoti/content';
import type { SeatView, SettledCustom } from '@qoti/sim';
import type { ComponentChildren } from 'preact';
import type { Session } from '../../app/session';
import { dayDate } from '../format';
import { filled } from './meetingState';
import { Wax } from './props';
import './settledPages.css';

/** A custom's name, filled with the street or the tree it is about. */
export function customName(c: SettledCustom, town: string): string {
  return filled(customById.get(c.id)?.def.name ?? c.id, c.words, town);
}

/** The customs among the book's contents, in the order they were settled. */
export function SettledContents({
  customs,
  town,
  current,
  pick,
}: {
  customs: readonly SettledCustom[];
  town: string;
  current: string | null;
  pick: (id: string) => void;
}) {
  if (customs.length === 0) return null;
  return (
    <div class="tb-group tb-settled" data-testid="town-book-settled">
      <h4 class="tb-leaning">Settled at the meeting</h4>
      <ol class="book-contents">
        {customs.map((c) => (
          <li key={c.id} class={c.id === current ? 'found here' : 'found'}>
            <button type="button" data-testid={`town-book-settled-${c.id}`} onClick={() => pick(c.id)}>
              <span class="leader">
                <span class="entry">{customName(c, town)}</span>
              </span>
              <span class="folio tb-when">{dayDate(c.day)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** Whose hands were on it: the two of you, one of you and whoever lent the other, or the one there is. */
function sealedBy(c: SettledCustom, seats: readonly SeatView[], me: number): ComponentChildren {
  const names = c.seats.map((id) => {
    const s = seats.find((x) => x.seat === id);
    const label = s?.name || `Player ${id + 1}`;
    return (
      <b key={id} class="tb-seat" style={{ '--seat': hex(s?.color ?? 0x8a7a66) }}>
        {id === me && seats.length > 1 ? `${label} (you)` : label}
      </b>
    );
  });
  if (c.lent) names.push(<b key="lent">{c.lent}, who lent a hand</b>);
  return names.map((n, i) => (
    <span key={i}>
      {i > 0 && ' and '}
      {n}
    </span>
  ));
}

/** A custom's page, opened. */
export function SettledPage({ custom, session }: { custom: SettledCustom; session: Session }) {
  const m = session.mirror;
  const town = m.settings.value.townName;
  const def = customById.get(custom.id)?.def;
  const effects = def?.effects ?? [];
  const say = (text: string | undefined) => filled(text ?? '', custom.words, town);
  /** Somebody's name, to go and find them by while they live here. */
  const person = (id: number, name: string) => {
    const r = m.residents.get(id);
    if (!r) return name;
    return (
      <button
        type="button"
        class="link"
        onClick={() => {
          session.ui.selection.value = { kind: 'resident', id };
          session.ui.panel.value = null;
        }}
      >
        {name}
      </button>
    );
  };
  return (
    <article class="book-entry tb-custom" data-testid="town-book-custom">
      <p class="book-kicker">Settled at the meeting</p>
      <h3>{customName(custom, town)}</h3>
      <p class="flavor">{say(def?.book)}</p>
      <ul class="tb-terms">
        {effects.map((e) => (
          <li key={effectLine(e)} class={effectIsGift(e) ? 'gives' : 'costs'}>
            {effectLine(e)}
          </li>
        ))}
      </ul>
      <dl class="book-facts">
        <div>
          <dt>Look out for</dt>
          <dd>{say(def?.seen)}</dd>
        </div>
        <div>
          <dt>Asked for by</dt>
          <dd>{person(custom.people[0], custom.by)}</dd>
        </div>
        <div>
          <dt>Asked otherwise</dt>
          <dd>{person(custom.people[1], custom.against)}</dd>
        </div>
        <div>
          <dt>Sealed</dt>
          <dd>{dayDate(custom.day)}</dd>
        </div>
        <div>
          <dt>By the hand of</dt>
          <dd data-testid="town-book-sealed-by">{sealedBy(custom, m.seats.value, session.seat)}</dd>
        </div>
      </dl>
      <Wax letter={town.trim().charAt(0).toUpperCase() || 'Q'} />
    </article>
  );
}
