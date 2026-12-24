// The riddles a town has had, in the Storybook: each solved one's page, to be read aloud again, with what
// came of it; and a line for each that nobody solved. The only book a kept secret is ever written in, and it
// is yours.
import { reasonOf, riddleById } from '@qoti/content';
import { type RiddleRecord, SEASON_NAMES } from '@qoti/sim';
import { useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { filled } from '../meeting/meetingState';
import './riddlePages.css';

const when = (season: number): string => `${SEASON_NAMES[season % 4]}, year ${Math.floor(season / 4) + 1}`;

export function riddlesHad(session: Session): RiddleRecord[] {
  return session.mirror.riddle.value?.past ?? [];
}

export function RiddlePages({ session }: { session: Session }) {
  const past = riddlesHad(session);
  const [open, setOpen] = useState<number | null>(null);
  if (past.length === 0) return null;
  const town = session.mirror.settings.value.townName;
  const record = open === null ? undefined : past[open];
  return (
    <section class="riddle-pages" data-testid="riddle-pages">
      <h3>The season's riddles</h3>
      <ul>
        {past.map((r, i) => (
          <li key={`${r.season}-${r.id}`}>
            <button
              type="button"
              class={`riddle-line ${open === i ? 'open' : ''}`}
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
            >
              <b>{riddleById.get(r.id)?.title ?? r.id}</b>
              <span class="riddle-when">{when(r.season)}</span>
              <span class="riddle-came">
                {r.who
                  ? r.answer === 'tell'
                    ? `It was ${r.who}. The town knows.`
                    : `It was ${r.who}. Nobody else knows.`
                  : 'Nobody found out.'}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {record && <RiddleStory record={record} town={town} />}
    </section>
  );
}

/** One riddle's page, as it was told, and how it ended. */
export function RiddleStory({ record, town }: { record: RiddleRecord; town: string }) {
  const def = riddleById.get(record.id);
  const reason = reasonOf(def, record.reason);
  const fill = (text: string) => filled(text, record.words ?? [], town);
  if (!def) return null;
  return (
    <article class="riddle-story" data-testid="riddle-story">
      <h4>{def.title}</h4>
      {reason ? reason.page.map((p, i) => <p key={i}>{fill(p)}</p>) : <p>{fill(def.stopped)}</p>}
      {reason && record.answer && (
        <p class="riddle-came-of-it">{fill(record.answer === 'tell' ? reason.told : reason.kept)}</p>
      )}
    </article>
  );
}
