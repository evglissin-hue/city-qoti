// What one of the founding family says, on a slip of paper over their own head: what they would like, as they come in
// at the gate, and what they make of it once they have it. One at a time, until it has been in sight for long enough
// to be read: the words stay on the card. A click on the first of them takes the thing up. It is moved by hand each
// frame, and only while there is one.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import type { Rect } from '../guide';
import '../memories/memories.css';
import { blockedRects } from './Pointer';

export interface Voice {
  /** Whose head it hangs over. */
  id: number;
  name: string;
  line: string;
  /** What a click does about it. */
  take?: () => void;
  /** It has been in sight for long enough to be read. */
  heard?: () => void;
}

/** How long something said stays up once it is in sight, ms. */
export const SAID_MS = 9_000;
/** How long each thing said on this screen has been in sight. */
const seen = new WeakMap<Session, Map<string, number>>();

/** Somebody this near the edge of the window, or of something lying over it, is not in the picture yet, px. */
const EDGE = 18;

/**
 * Where on the screen somebody's voice hangs, or null while they are indoors, out of the picture, or behind something
 * that lies over it.
 */
export function overHead(
  session: Session,
  id: number,
  over: readonly Rect[] = blockedRects(['.topbar']),
): { x: number; y: number } | null {
  const r = session.renderer;
  const at = r?.headOf?.(id);
  const p = at && r!.project(at.x, at.y, at.z);
  if (!p?.onScreen || p.x < EDGE || p.x > innerWidth - EDGE || p.y > innerHeight - EDGE) return null;
  const hid = over.some(
    (b) => p.x > b.x - EDGE && p.x < b.x + b.w + EDGE && p.y > b.y - EDGE && p.y < b.y + b.h + EDGE,
  );
  return hid ? null : { x: p.x, y: p.y };
}

export function FirstVoice({ session }: { session: Session }) {
  const voice = session.ui.voice.value;
  const el = useRef<HTMLButtonElement>(null);
  const key = voice ? `${voice.id}:${voice.line}` : '';
  const [done, setDone] = useState('');
  useEffect(() => {
    if (!voice) return;
    let book = seen.get(session);
    if (!book) seen.set(session, (book = new Map()));
    let frame = 0;
    let last = performance.now();
    // What lies over the valley is measured twice a second, never on a frame.
    let over: Rect[] = [];
    let looked = -Infinity;
    const step = (now: number) => {
      const spent = book.get(key) ?? 0;
      if (spent >= SAID_MS) {
        setDone(key);
        voice.heard?.();
        return;
      }
      frame = requestAnimationFrame(step);
      if (now - looked > 500) {
        looked = now;
        over = blockedRects(['.topbar']);
      }
      const at = overHead(session, voice.id, over);
      if (at) book.set(key, spent + Math.min(250, now - last));
      last = now;
      const slip = el.current;
      if (!slip) return;
      slip.style.visibility = at ? 'visible' : 'hidden';
      if (at) slip.style.transform = `translate3d(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px, 0)`;
    };
    step(last);
    return () => cancelAnimationFrame(frame);
  }, [session, key]);
  if (!voice || done === key) return null;
  const atWork = (session.tools?.active.value ?? 'inspect') !== 'inspect';
  return (
    <button
      ref={el}
      key={key}
      type="button"
      class={`overheard first-voice ${atWork || !voice.take ? 'at-work' : ''}`}
      data-testid="first-voice"
      data-who={voice.id}
      style={{ visibility: 'hidden' }}
      onClick={() => voice.take?.()}
    >
      <span class="slip">
        <span class="heard">
          <q>{voice.line}</q>
          <cite>{voice.name}, to you</cite>
        </span>
      </span>
    </button>
  );
}
