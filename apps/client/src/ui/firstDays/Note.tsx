// One of the surveyor's notes, on the story letter sheet: the reason for a task, for whoever asks why; his letter of
// welcome, for whoever would like the whole of it; and his goodbye. Never more than one at a time, and only the
// goodbye comes by itself.
import type { GuideView } from '@qoti/sim';
import { useEffect, useRef } from 'preact/hooks';
import { loadProfile } from '../../app/profile';
import type { Session } from '../../app/session';
import { isTyping } from '../../input/typing';
import { founderName, guideCopy, LANE_INK, letterParts, noteText } from '../guide';
import { fillLetter, givenName } from '../letters';
import { SurveyorStamp } from '../SurveyorStamp';

export function Note({
  session,
  g,
  id,
  onClose,
}: {
  session: Session;
  g: GuideView;
  /** A task's id, 'welcome' or 'farewell'. */
  id: string;
  onClose: () => void;
}) {
  const town = session.mirror.settings.value.townName;
  const me = session.mirror.seats.value.find((s) => s.seat === session.seat);
  // A solo valley has one founder: the surveyor writes to them by name (it reads "Dear both" again
  // from the day the valley moves online). A valley file with two seats opened solo still has its
  // pair, and its together task, so it reads as written.
  const solo = session.target.mode === 'solo' && session.mirror.seats.value.length < 2;
  const note = noteText(id, g, solo);
  const reader = solo ? founderName(me?.name, loadProfile().name) : (givenName(me?.name) ?? 'neighbor');
  const { salutation, body, signature } = letterParts(fillLetter(note.letter, town, reader));
  const farewell = id === 'farewell';
  const task = g.tasks?.find((t) => t.id === id);
  const lane: GuideView['lens'] = task?.lens ?? 'both';
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // A field over the letter (a note to the builders) keeps its own keys.
      if (isTyping(e) || e.key !== 'Escape') return;
      e.stopPropagation();
      close.current();
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, []);
  const meta = farewell ? guideCopy.farewell : id === 'welcome' ? guideCopy.welcome : (note.title ?? '');
  return (
    <div
      class="modal-backdrop letter-backdrop guide-backdrop"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        class={`away-letter story-letter guide-letter lane-${lane}`}
        role="dialog"
        aria-label="A note from the County surveyor"
        data-testid="guide-letter"
        data-step={id}
      >
        <span class="postage guide-postage" aria-hidden="true">
          <SurveyorStamp />
          <span class="guide-stamp-lane" style={{ '--lane': LANE_INK[lane] }} />
        </span>
        <p class="letter-meta">
          {meta}
          {task?.done && <span class="guide-letter-done"> (done)</span>}
        </p>
        <p class="letter-salutation">{salutation}</p>
        {body.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        {signature && (
          <p class="letter-signoff">
            <span class="signature">{signature}</span>
          </p>
        )}
        {note.hint && (
          <p class="letter-ps" data-testid="guide-ps">
            P.S. {note.hint}
          </p>
        )}
        <div class="actions">
          <button type="button" class="primary" data-testid="guide-letter-close" onClick={onClose}>
            {farewell ? guideCopy.done : guideCopy.close}
          </button>
        </div>
      </div>
    </div>
  );
}
