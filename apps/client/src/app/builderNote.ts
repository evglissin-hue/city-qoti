// P13: a note to the builders. One line from either seat, kept with the valley beside the perf runs
// (net/reports.ts), with what the screen showed, the camera, the turn and the state hash, the build
// and the seat, so the next build session can stand where the player stood (`npm run notes`).
import { MAX_NOTE_PICTURE_CHARS, REPORT_TEXT_CAPS, type BuilderNoteInput } from '@qoti/protocol';
import { reportStore } from '../net/reports';
import { reportContext } from './reportContext';
import type { Session } from './session';

/** Sizes and qualities to try, largest first, until the picture fits under the cap. */
const PICTURE_STEPS: readonly [number, number][] = [
  [1280, 0.72],
  [960, 0.62],
  [640, 0.55],
];

/** What the screen shows as a JPEG data URL that fits a note, or null. */
export function notePicture(take: (maxWidth: number, quality: number) => string | null): string | null {
  for (const [width, quality] of PICTURE_STEPS) {
    const url = take(width, quality);
    if (url === null) return null;
    if (url.startsWith('data:image/') && url.length <= MAX_NOTE_PICTURE_CHARS) return url;
  }
  return null;
}

export function builderNote(session: Session, text: string): BuilderNoteInput {
  const renderer = session.renderer;
  return {
    ...reportContext(session),
    text: text.trim().slice(0, REPORT_TEXT_CAPS.note),
    camera: renderer ? renderer.rig.saveView() : null,
    lens: session.ui.lens.value,
    quality: renderer?.qualityLevel ?? 'unknown',
    picture: renderer ? notePicture((w, q) => renderer.snapshotJpeg(w, q)) : null,
  };
}

/** Sends the note; true when the valley kept it. */
export async function sendBuilderNote(session: Session, text: string): Promise<boolean> {
  if (!text.trim()) return false;
  return reportStore(session.target).put({ kind: 'note', ...builderNote(session, text) });
}
