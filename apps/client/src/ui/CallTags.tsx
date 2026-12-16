// P12G: under the Zones overlay, a free lot a place is calling a trade to wears the pattern's glyph
// beside the trade's icon (its good's), a small paper tag on the lot (docs/build/cycle-p12-one-valley.md,
// P12G, "Clear to the player" 3). Its words show on hover ("The Orchard Path calls a cider maker
// here."). Drawn in the UI over the canvas, as the gap pins are: positions are projected each frame
// and written straight to the elements, and only while the Zones overlay is on and something calls.
import { aTrade, type TradeCallView } from '@qoti/sim';
import { content } from '@qoti/content';
import { useEffect, useRef } from 'preact/hooks';
import type { Session } from '../app/session';
import type { RenderApi } from '../render/api';
import { levelY } from '../render/coords';
import type { Mirror } from '../state/mirror';
import { patternName } from './callWords';
import { GoodIcon } from './goodIcons';
import { Glyph } from './icons';
import './callTags.css';

type Project = (x: number, y: number, z: number) => { x: number; y: number; onScreen: boolean } | null;

/** One tag: a free lot and the call on it (the first, when two places call the same lot). */
export interface CallMark {
  key: string;
  lot: number;
  /** The lot's middle, in tiles. */
  x: number;
  z: number;
  pattern: string;
  trade: string;
  good: string;
  /** "The Orchard Path calls a cider maker here." */
  words: string;
}

/** The tags to draw: one a free lot, for each call naming it, in the sim's order. */
export function callMarks(m: Pick<Mirror, 'demand' | 'lots'>, calls?: readonly TradeCallView[]): CallMark[] {
  const out: CallMark[] = [];
  const seen = new Set<number>();
  for (const c of calls ?? m.demand.value?.calls ?? []) {
    for (const id of c.lots) {
      if (seen.has(id)) continue;
      const lot = m.lots.get(id);
      if (!lot || lot.buildingId) continue;
      seen.add(id);
      const name = patternName(c.pattern);
      const trade = aTrade(content.tradeById.get(c.trade)?.name ?? c.trade);
      out.push({
        key: `${id}:${c.trade}`,
        lot: id,
        x: lot.x + lot.w / 2,
        z: lot.z + lot.d / 2,
        pattern: c.pattern,
        trade: c.trade,
        good: c.good,
        words: `${name[0]!.toUpperCase()}${name.slice(1)} calls ${trade} here.`,
      });
    }
  }
  return out;
}

export function CallTags({ session }: { session: Session }) {
  const m = session.mirror;
  const zones = session.ui.overlay.value === 'zones';
  const marks = zones ? callMarks(m) : [];
  const refs = useRef(new Map<string, HTMLElement>());
  const live = marks.length > 0;
  const keys = marks.map((k) => k.key).join(',');
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const api = session.renderer as unknown as Partial<RenderApi> | null;
      const project = api?.project?.bind(api) as Project | undefined;
      for (const mk of callMarks(m)) {
        const el = refs.current.get(mk.key);
        if (!el) continue;
        const y = levelY(m.height(Math.floor(mk.x), Math.floor(mk.z)));
        const p = project?.(mk.x, y, mk.z);
        if (!p || !p.onScreen) {
          if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
          continue;
        }
        if (el.style.visibility !== 'visible') el.style.visibility = 'visible';
        el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [session, m, live, keys]);
  if (!live) return null;
  return (
    <div class="call-layer" data-testid="call-tags">
      {marks.map((mk) => (
        <span
          key={mk.key}
          class="call-anchor"
          style={{ visibility: 'hidden' }}
          ref={(el) => {
            if (el) refs.current.set(mk.key, el);
            else refs.current.delete(mk.key);
          }}
        >
          <button
            type="button"
            class="call-tag"
            data-testid={`call-tag-${mk.lot}`}
            data-tip={mk.words}
            aria-label={mk.words}
            onClick={() => session.render?.focus(mk.x, mk.z)}
          >
            <Glyph id="patterns" />
            <GoodIcon good={mk.good} />
          </button>
        </span>
      ))}
    </div>
  );
}
