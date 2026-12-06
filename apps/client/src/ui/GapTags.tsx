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
import { calmMarks } from '../render/calm';
import {
  gapMarks,
  gapPinWords,
  gapSpot,
  PIN_DWELL_MS,
  PIN_LEAST,
  pinGlyph,
  pinSeen,
  slipStack,
} from './gaps';
import { Glyph } from './icons';

type RenderEnv = {
  camera: { position: { distanceTo(v: unknown): number } };
  focus: { x: number; z: number };
};

type Project = (x: number, y: number, z: number) => { x: number; y: number; onScreen: boolean } | null;

export function GapTags({ session }: { session: Session }) {
  const m = session.mirror;
  const open = m.gaps.value?.open ?? [];
  const standard = m.settings.value.mode === 'standard';
  const refs = useRef(new Map<number, HTMLElement>());
  /** P6A: the pin the pointer rests on (its group opens while it does). */
  const pinHover = useRef<number | null>(null);
  const live = standard && open.length > 0;
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    let lastShown: ReadonlySet<number> = new Set();
    let rest: { spot: { x: number; z: number } | null; at: number } = { spot: null, at: 0 };
    const step = () => {
      frame = requestAnimationFrame(step);
      const api = session.renderer as unknown as Partial<RenderApi> | null;
      const project = api?.project?.bind(api) as Project | undefined;
      const gaps = m.gaps.peek()?.open ?? [];
      // P6A: only the few gaps the view's budget allows show; the rest fade back until the camera
      // comes in or the pointer rests over their area (a resting pointer: still a moment).
      const env = (session.renderer as unknown as { env?: RenderEnv } | null)?.env;
      const spot = session.hoverSpot.peek();
      const now = performance.now();
      const moved = !spot || !rest.spot || (spot.x - rest.spot.x) ** 2 + (spot.z - rest.spot.z) ** 2 > 2.25;
      if (moved) rest = { spot, at: now };
      const shown = calmMarks(
        gapMarks(gaps),
        {
          distance: env ? env.camera.position.distanceTo(env.focus) : 0,
          cx: env?.focus.x ?? 0,
          cz: env?.focus.z ?? 0,
          hover: spot && now - rest.at >= PIN_DWELL_MS ? spot : null,
          hoverId: pinHover.current,
          showing: lastShown,
          inSight: (mk) => {
            const y = levelY(m.height(Math.floor(mk.x), Math.floor(mk.z)));
            return project?.(mk.x, y, mk.z)?.onScreen ?? true;
          },
        },
        PIN_LEAST,
      );
      lastShown = new Set(shown.keys());
      // The slips on one tile spread sideways among those on show only, so a group's pin sits on its tile.
      const stack = slipStack(gaps.filter((g) => shown.has(g.id)));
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
        const n = shown.get(g.id) ?? 0;
        const calm = n > 0 ? 'on' : 'off';
        if (el.dataset.calm !== calm) {
          el.dataset.calm = calm;
          const pin = el.firstElementChild as HTMLButtonElement | null;
          if (pin) pin.tabIndex = n > 0 ? 0 : -1;
        }
        const count = n > 1 ? String(n) : '';
        const slip = String(stack.get(g.id) ?? 0);
        const pinEl = el.firstElementChild as HTMLElement | null;
        if (pinEl && pinEl.style.getPropertyValue('--stack') !== slip)
          pinEl.style.setProperty('--stack', slip);
        const badge = el.querySelector<HTMLElement>('.gap-count');
        if (badge && badge.textContent !== count) badge.textContent = count;
        el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [session, m, live]);
  if (!live) return null;
  return (
    <div class="gap-layer" aria-hidden="false" data-testid="gap-tags">
      {open.map((g) => {
        const words = gapPinWords(g);
        return (
          <span
            key={g.id}
            class="gap-anchor"
            data-calm="off"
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
              style={{ '--tilt': `${((g.id * 7) % 5) - 2}deg` }}
              onMouseEnter={() => (pinHover.current = g.id)}
              onMouseLeave={() => (pinHover.current = null)}
              onClick={() => {
                const { x, z } = gapSpot(g);
                session.render?.focus(x, z);
              }}
            >
              <Glyph id={pinGlyph(g)} />
              <span class="gap-count" aria-hidden="true" />
            </button>
          </span>
        );
      })}
    </div>
  );
}
