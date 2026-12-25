import type { Session } from '../../app/session';
import { closeCard } from '../../app/seasonsHook';
import { givenName } from '../letters';
import { SurveyorStamp } from '../SurveyorStamp';
import { shortDay, type NewsEntry } from '../whatsNew';

/** A day's changes, a line each. */
function Entry({ entry, head }: { entry: NewsEntry; head: boolean }) {
  return (
    <section aria-label={shortDay(entry.date)}>
      {head && <p class="letter-notes-head">{shortDay(entry.date)}</p>}
      <ul class="letter-news">
        {entry.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * What is new since this browser last played, as a note from the County surveyor (ui/whatsNew.ts): the newest
 * day written out, the days before it folded.
 * It arrives in the corner pile and opens when the player asks; closing it marks it read.
 */
export function WhatsNewPanel({ session }: { session: Session }) {
  const news = session.ui.whatsNew.value;
  if (!news || news.length === 0) return null;
  const me = session.mirror.seats.value.find((s) => s.seat === session.seat);
  const close = () => closeCard(session.ui, 'whats-new');
  const [newest, ...before] = news as [NewsEntry, ...NewsEntry[]];
  return (
    <div class="modal-backdrop letter-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        class="away-letter whats-new"
        role="dialog"
        aria-label="A note from Tobias"
        data-testid="whats-new"
      >
        <span class="postage guide-postage" aria-hidden="true">
          <SurveyorStamp />
        </span>
        <p class="letter-salutation">Dear {givenName(me?.name) ?? 'neighbor'},</p>
        <p>
          The County has been tinkering while you were out. I was asked to walk the valley and write down what
          changed, so here it is, as plainly as a surveyor can put it.
        </p>
        <Entry entry={newest} head={before.length > 0} />
        {before.length > 0 && (
          <p class="letter-notes-head" data-testid="whats-new-before">
            And before that
          </p>
        )}
        {before.map((entry) => (
          <details key={entry.date} class="letter-folded" data-testid={`whats-new-${entry.date}`}>
            <summary>{shortDay(entry.date)}</summary>
            <Entry entry={entry} head={false} />
          </details>
        ))}
        <p class="letter-signoff">
          Yours, with a fresh pencil,
          <br />
          <span class="signature">Tobias Merriweather, County surveyor</span>
        </p>
        <div class="actions">
          <button type="button" class="primary" data-testid="whats-new-close" onClick={close}>
            Back to it
          </button>
        </div>
      </div>
    </div>
  );
}
