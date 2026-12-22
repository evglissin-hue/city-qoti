import type { Session } from '../../app/session';
import { closeCard } from '../../app/seasonsHook';
import { givenName } from '../letters';
import { SurveyorStamp } from '../SurveyorStamp';
import { shortDay } from '../whatsNew';

/**
 * What is new since this browser last played, as a note from the County surveyor (ui/whatsNew.ts).
 * It arrives in the corner pile and opens when the player asks; closing it marks it read.
 */
export function WhatsNewPanel({ session }: { session: Session }) {
  const news = session.ui.whatsNew.value;
  if (!news || news.length === 0) return null;
  const me = session.mirror.seats.value.find((s) => s.seat === session.seat);
  const close = () => closeCard(session.ui, 'whats-new');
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
        {news.map((entry) => (
          <section key={entry.date} aria-label={shortDay(entry.date)}>
            {news.length > 1 && <p class="letter-notes-head">{shortDay(entry.date)}</p>}
            <ul class="letter-news">
              {entry.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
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
