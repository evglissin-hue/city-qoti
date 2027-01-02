// Pins on the ground at the open gaps (docs/spec/19-evenings.md, Gaps), in both lenses: the ones the
// card on the table asks about, and every one of them while its back is up (ui/table/TableCard.tsx). A
// small round paper pin with a glyph for its kind, tinted by lane. It carries no text at rest: the
// full words and what would close it show on hover and focus, and a click centers the camera there.
// Pins hide beyond the default camera's distance and spread out where they share a tile. Drawn in the
// UI over the canvas (the render layers belong to another track): positions are written straight to the
// elements so nothing re-renders, only while there are gaps to show, and only when the camera, the
// pointer or the gaps have moved: a still frame compares a few numbers and stops there.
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
import { gapsOnCard, guideOnTable } from './table/reading';

type RenderEnv = {
  camera: {
    position: { distanceTo(v: unknown): number };
    matrixWorldInverse?: { elements: ArrayLike<number> };
    projectionMatrix?: { elements: ArrayLike<number> };
  };
  focus: { x: number; z: number };
};

type Project = (x: number, y: number, z: number) => { x: number; y: number; onScreen: boolean } | null;

export function GapTags({ session }: { session: Session }) {
  const m = session.mirror;
  const all = m.gaps.value?.open ?? [];
  // (While the first days have the corner nobody can see what the card says, and its pins are left out with it.)
  const asked = gapsOnCard(guideOnTable(session) ? null : m.table.value);
  const open = session.ui.tableBack.value ? all : all.filter((g) => asked.has(g.id));
  const pinned = useRef(open);
  pinned.current = open;
  const standard = m.settings.value.mode === 'standard';
  const refs = useRef(new Map<number, HTMLElement>());
  /** The pin the pointer rests on (its group opens while it does). */
  const pinHover = useRef<number | null>(null);
  const live = standard && open.length > 0;
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    let lastShown: ReadonlySet<number> = new Set();
    let rest: { spot: { x: number; z: number } | null; at: number } = { spot: null, at: 0 };
    // What the pins were last placed by: the camera's two matrices, then the pointer and the window.
    const was = new Float64Array(38).fill(NaN);
    let wasFor: unknown = null;
    const same = (env: RenderEnv | undefined, gaps: unknown, hovered: boolean, x: number, z: number) => {
      const view = env?.camera.matrixWorldInverse?.elements;
      const lens = env?.camera.projectionMatrix?.elements;
      let still = gaps === wasFor && !!view && !!lens;
      wasFor = gaps;
      const note = (i: number, v: number) => {
        if (was[i] !== v) {
          was[i] = v;
          still = false;
        }
      };
      for (let i = 0; i < 16; i++) {
        note(i, view?.[i] ?? 0);
        note(16 + i, lens?.[i] ?? 0);
      }
      note(32, hovered ? x : -1);
      note(33, hovered ? z : -1);
      note(34, pinHover.current ?? -1);
      note(35, innerWidth);
      note(36, innerHeight);
      return still;
    };
    const step = () => {
      frame = requestAnimationFrame(step);
      const api = session.renderer as unknown as Partial<RenderApi> | null;
      const project = api?.project?.bind(api) as Project | undefined;
      const gaps = pinned.current;
      // Only the few gaps the view's budget allows show; the rest fade back until the camera
      // comes in or the pointer rests over their area (a resting pointer: still a moment).
      const env = (session.renderer as unknown as { env?: RenderEnv } | null)?.env;
      const spot = session.hoverSpot.peek();
      const now = performance.now();
      const moved = !spot || !rest.spot || (spot.x - rest.spot.x) ** 2 + (spot.z - rest.spot.z) ** 2 > 2.25;
      if (moved) rest = { spot, at: now };
      const hovered = !!spot && now - rest.at >= PIN_DWELL_MS;
      if (same(env, gaps, hovered, rest.spot?.x ?? 0, rest.spot?.z ?? 0)) return;
      const shown = calmMarks(
        gapMarks(gaps),
        {
          distance: env ? env.camera.position.distanceTo(env.focus) : 0,
          cx: env?.focus.x ?? 0,
          cz: env?.focus.z ?? 0,
          hover: hovered ? spot : null,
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
