// The slip of paper a telling hangs on, over the bench it is told at: what the regular said, in their own
// words, to whom, and the small thing it was about. A click opens the place's card on its page. It is
// positioned straight on the element and only while somebody is speaking, so a quiet evening costs nothing.
import { useEffect, useRef } from 'preact/hooks';
import type { Session } from '../../app/session';
import type { RenderApi } from '../../render/api';
import { levelY } from '../../render/coords';
import { pinSeen } from '../gaps';
import { KeepsakePicture } from './KeepsakePicture';
import { overheard } from './hearsay';
import './memories.css';

/** Clear of the heads of those who are talking, in tiles. */
const OVER_HEADS = 1.05;

/** Where on the screen a tile's voice hangs, or null out of earshot. */
export function earshot(
  session: Session,
  [x, z]: readonly [number, number],
): { x: number; y: number } | null {
  const api = session.renderer as unknown as Partial<RenderApi> | null;
  const y = levelY(session.mirror.height(x, z)) + OVER_HEADS;
  const p = api?.project?.(x + 0.5, y, z + 0.5);
  const east = api?.project?.(x + 1.5, y, z + 0.5);
  if (!p?.onScreen || !east || !pinSeen(Math.hypot(east.x - p.x, east.y - p.y))) return null;
  return { x: p.x, y: p.y };
}

export function Overheard({ session }: { session: Session }) {
  const heard = overheard.value;
  const el = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!heard) return;
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const at = earshot(session, heard.tile);
      const slip = el.current;
      if (!slip) return;
      slip.style.visibility = at ? 'visible' : 'hidden';
      if (at) slip.style.transform = `translate3d(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px, 0)`;
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [session, heard]);
  if (!heard) return null;
  const atWork = (session.tools?.active.value ?? 'inspect') !== 'inspect';
  return (
    <button
      ref={el}
      key={`${heard.place}:${heard.line}`}
      type="button"
      class={`overheard ${atWork ? 'at-work' : ''}`}
      data-testid="overheard"
      title="Read what else happened here"
      style={{ visibility: 'hidden' }}
      onClick={() => {
        session.ui.selection.value = { kind: 'place', id: heard.place, turned: true };
        overheard.value = null;
      }}
    >
      <span class="slip">
        <KeepsakePicture shape={heard.shape} />
        <span class="heard">
          <q>{heard.line}</q>
          <cite>
            {heard.teller}, to {heard.listener}
          </cite>
        </span>
      </span>
    </button>
  );
}
