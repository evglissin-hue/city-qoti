// The slip for a note to the builders. F8 or the menu opens it; one line, Enter sends it with
// a picture of the view, the camera and where the valley was (app/builderNote.ts). Either seat.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { REPORT_TEXT_CAPS } from '@qoti/protocol';
import { sendBuilderNote } from '../app/builderNote';
import type { Session } from '../app/session';
import { copy } from './copy';

export function BuilderNote({ session }: { session: Session }) {
  const open = session.ui.builderNoteOpen.value;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // With the render that shows the slip, not a frame after it: a plain effect runs after the next
  // paint, and on a slow frame text typed before then was wiped, leaving Send disabled.
  useLayoutEffect(() => {
    if (!open) return;
    setText('');
    input.current?.focus();
  }, [open]);
  if (!open) return null;
  const close = () => (session.ui.builderNoteOpen.value = false);
  const solo = session.target.mode === 'solo';
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const kept = await sendBuilderNote(session, text);
    setBusy(false);
    if (!kept) {
      session.toast(copy.builderNote.failed);
      return;
    }
    close();
    session.toast(solo ? copy.builderNote.keptSolo : copy.builderNote.sent);
  };
  return (
    <div
      class="panel builder-note"
      role="dialog"
      aria-label={copy.builderNote.title}
      data-testid="builder-note"
    >
      <h3>{copy.builderNote.title}</h3>
      <p class="hint">{copy.builderNote.hint}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          ref={input}
          type="text"
          value={text}
          maxLength={REPORT_TEXT_CAPS.note}
          placeholder={copy.builderNote.placeholder}
          data-testid="builder-note-text"
          onInput={(e) => setText((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close();
            }
          }}
        />
        <div class="actions">
          <button type="button" onClick={close}>
            {copy.builderNote.cancel}
          </button>
          <button
            type="submit"
            class="primary"
            disabled={!text.trim() || busy}
            data-testid="builder-note-send"
          >
            {busy ? copy.builderNote.sending : copy.builderNote.send}
          </button>
        </div>
      </form>
    </div>
  );
}
