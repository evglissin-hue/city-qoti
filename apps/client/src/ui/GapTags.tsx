// R2D, P4B: pins on the ground at each open gap (docs/spec/19-evenings.md, Gaps), in both lenses. A
// small round paper pin with a glyph for its kind, tinted by lane. It carries no text at rest: the
// full words and what would close it show on hover and focus, and a click centers the camera there.
// Pins hide beyond the default camera's distance and spread out where they share a tile. Drawn in the
// UI over the canvas (the render layers belong to another track): positions are projected each frame,
// written straight to the elements so nothing re-renders, and only while there are gaps to show.
import { useEffect, useRef } from 'preact/hooks';
import type { Session } from '../app/session';
import type { RenderApi } from '../render/api';
import { levelY } from '../render/coords';
import { gapPinWords, gapSpot, pinGlyph, pinSeen, slipStack } from './gaps';
import { Glyph } from './icons';

type Project = (x: number, y: number, z: number) => { x: number; y: number; onScreen: boolean } | null;

export function GapTags({ session }: { session: Session }) {
  const m = session.mirror;
  const open = m.gaps.value?.open ?? [];
  const standard = m.settings.value.mode === 'standard';
  const refs = useRef(new Map<number, HTMLElement>());
  const live = standard && open.length > 0;
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const api = session.renderer as unknown as Partial<RenderApi> | null;
      const project = api?.project?.bind(api) as Project | undefined;
      const gaps = m.gaps.peek()?.open ?? [];
      for (const g of gaps) {
        const el = refs.current.get(g.id);
        if (!el) continue;
        const { x, z } = gapSpot(g);
        const y = levelY(m.height(Math.floor(x), Math.floor(z)));
        const p = project?.(x, y, z);
        const east = project?.(x + 1, y, z);
        // Pixels a tile covers here: the camera's distance, read off the screen.
        const scale = p && east ? Math.hypot(east.x - p.x, east.y - p.y) : 0;
        if (!p || !p.onScreen || !pinSeen(scale)) {
          if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
          continue;
        }
        if (el.style.visibility !== 'visible') el.style.visibility = 'visible';
        el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [session, m, live]);
  if (!live) return null;
  const stack = slipStack(open);
  return (
    <div class="gap-layer" aria-hidden="false" data-testid="gap-tags">
      {open.map((g) => {
        const words = gapPinWords(g);
        return (
          <span
            key={g.id}
            class="gap-anchor"
            style={{ visibility: 'hidden' }}
            ref={(el) => {
              if (el) refs.current.set(g.id, el);
              else refs.current.delete(g.id);
            }}
          >
            <button
              type="button"
              class={`gap-pin lane-${g.lane}`}
              data-testid={`gap-tag-${g.id}`}
              data-tip={words}
              aria-label={words.replace(/\n/g, '. ')}
              style={{ '--tilt': `${((g.id * 7) % 5) - 2}deg`, '--stack': stack.get(g.id) ?? 0 }}
              onClick={() => {
                const { x, z } = gapSpot(g);
                session.render?.focus(x, z);
              }}
            >
              <Glyph id={pinGlyph(g)} />
            </button>
          </span>
        );
      })}
    </div>
  );
}
