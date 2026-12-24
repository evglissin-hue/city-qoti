// The season's two undertakings away from the card table: in the almanac under the season's own name, each
// with its painting and its count, and in the Chronicle, where the seasons that are over keep the names
// they were given. While the cards are still out, the almanac says so and is a way to them.
import { undertakingById } from '@qoti/content';
import type { PastHand, SeasonHandView } from '@qoti/sim';
import type { Session } from '../../app/session';
import { Painting } from './Painting';
import { Gauge } from './Slip';
import { nameOf, objectTitle, standingWords } from './words';
import './seasonLines.css';

const open = (session: Session) => void (session.ui.panel.value = 'hand');

/** The almanac's part of it: the season's hand, for the season the page is about. */
export function AlmanacHand({
  session,
  season,
  onLeave,
}: {
  session: Session;
  /** The absolute season index (year times four, and the season). */
  season: number;
  /** Puts the page away, on the way to the table. */
  onLeave: () => void;
}) {
  const h = session.mirror.hand.value;
  const go = () => {
    onLeave();
    open(session);
  };
  if (h?.draft?.season === season)
    return (
      <section class="almanac-steps almanac-hand" data-testid="card-hand">
        <h4>The season’s cards</h4>
        <p>{objectTitle(h, session.seat, session.mirror.seats.value)}</p>
        <button type="button" class="link-button" data-testid="card-hand-open" onClick={go}>
          Come to the table
        </button>
      </section>
    );
  if (h?.season?.season !== season) return null;
  return (
    <section class="almanac-steps almanac-hand" data-testid="card-hand">
      <h4>Undertaken</h4>
      <button
        type="button"
        class="almanac-hand-rows"
        data-testid="card-hand-open"
        title="Look at them on the table"
        onClick={go}
      >
        {h.season.cards.map((u) => (
          <span key={u.card} class="almanac-hand-row">
            <Painting card={u.card} />
            <span>
              <b>{nameOf(u.card)}</b>
              <small>{u.count}</small>
              <Gauge u={u} />
            </span>
            {standingWords(u) && <i class={u.kept === false || u.broken ? 'lost' : ''}>{standingWords(u)}</i>}
          </span>
        ))}
      </button>
    </section>
  );
}

/** What a season is called, under its plain name: "The Dry Summer of the Traveling Players". */
export function GivenName({ name }: { name: string | undefined }) {
  if (!name) return null;
  return (
    <p class="given-name" data-testid="season-given-name">
      {name}
    </p>
  );
}

/** The name of a season by its absolute index: the one that is on, or one gone by. */
export function givenName(session: Session, season: number): string | undefined {
  const h = session.mirror.hand.value;
  if (h?.season?.season === season) return h.season.name;
  return h?.past.find((p) => p.season === season)?.name;
}

/** Seasons gone by and the one that is on, newest first. */
export function seasonsSoFar(past: readonly PastHand[], now: SeasonHandView | null): PastHand[] {
  const all = [...past];
  if (now) all.push({ season: now.season, name: now.name, cards: [] });
  return all.reverse();
}

const PLAIN = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;

/** The Chronicle's list of them: a name, when it was, and how its two undertakings came out. */
export function SeasonsSoFar({ session }: { session: Session }) {
  const h = session.mirror.hand.value;
  const all = seasonsSoFar(h?.past ?? [], h?.season ?? null);
  if (all.length === 0) return null;
  return (
    <details class="seasons-so-far" data-testid="seasons-so-far">
      <summary>What the seasons were called</summary>
      <ol>
        {all.map((s) => (
          <li key={s.season}>
            <span class="so-far-when">
              {PLAIN[s.season % 4]}, Year {Math.floor(s.season / 4) + 1}
            </span>
            <b>{s.name}</b>
            <span class="so-far-cards">
              {s.cards
                .filter(([id]) => undertakingById.has(id))
                .map(([id, kept]) => (
                  <span
                    key={id}
                    class={kept ? 'kept' : 'missed'}
                    title={`${nameOf(id)}: ${kept ? 'brought off' : 'not this time'}`}
                  >
                    <Painting card={id} />
                  </span>
                ))}
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}
