// P7F: the walk's small strip (docs/build/cycle-p7f-evening-walk.md). While you walk with someone it
// sits above the toolbar: who you are with, a chip for each friend they meet or anyone sharing their
// place (a press walks on with them, the camera gliding over), "Walk with someone else?" once they
// have stayed in a moment, and a way back to your own view. Its buttons never end the walk by
// themselves being pressed; a press on the valley or any key does (app/walk.ts).
import type { Session } from '../../app/session';
import { handOverWalk, stopWalk, walkUi } from '../../app/walk';
import { Glyph } from '../icons';
import './walk.css';

export function WalkChip({ session }: { session: Session }) {
  const w = walkUi.value;
  if (!w || session.ui.photo.value) return null;
  const m = session.mirror;
  const who = m.residents.get(w.id);
  if (!who) return null;
  const nameOf = (id: number) => m.residents.get(id)?.given ?? 'someone';
  const offer = w.offer !== null ? m.residents.get(w.offer) : undefined;
  return (
    <div class="walk-strip" data-testid="walk-strip" role="group" aria-label="Walking">
      <span class="walk-who">
        <Glyph id="path" />
        {w.phase === 'door' ? (
          <span>{who.given} has gone in.</span>
        ) : (
          <span>
            Walking with <b>{who.given}</b>
          </span>
        )}
      </span>
      {w.handOver.map((id) => (
        <button
          type="button"
          key={id}
          class="walk-chip"
          data-testid="walk-handover"
          title={`Walk on with ${nameOf(id)}`}
          onClick={() => handOverWalk(session, id)}
        >
          <Glyph id="people" />
          <span>{nameOf(id)}</span>
        </button>
      ))}
      {offer && (
        <button
          type="button"
          class="walk-chip offer"
          data-testid="walk-offer"
          title={`Walk with ${offer.given} instead`}
          onClick={() => handOverWalk(session, offer.id)}
        >
          <span>Walk with someone else?</span>
          <b>{offer.given}</b>
        </button>
      )}
      <button
        type="button"
        class="walk-back"
        data-testid="walk-back"
        aria-label="Back to my view"
        title="Back to my view"
        onClick={() => stopWalk(session)}
      >
        ×
      </button>
    </div>
  );
}
