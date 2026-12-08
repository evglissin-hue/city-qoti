// Small shared pieces for the hamlet panels: frames, meters, good chips, hearts, toggles and the
// sparkline. Paper, ink and a few hand-drawn flourishes.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { InspectKind, InspectResult } from '@qoti/sim';
import { goodName } from '../format';
import { GoodIcon } from '../goodIcons';
import { Glyph } from '../icons';
import type { ChipTone } from './cardWords';
import '../tips.css';
import './cards.css';

/** A paper panel with a title row and a close button. */
export function Frame({
  id,
  title,
  kicker,
  icon,
  glyph,
  pips,
  onClose,
  class: cls,
  children,
}: {
  id: string;
  title: ComponentChildren;
  /** A small line above the title ("Resident", "Construction site"). With a `glyph` it is that glyph's tooltip instead. */
  kicker?: ComponentChildren;
  icon?: string;
  /** P4A: the kind glyph before the name; the kicker's words wait in its tooltip. */
  glyph?: string;
  /** P4A: level pips after the name. */
  pips?: ComponentChildren;
  onClose?: () => void;
  class?: string;
  children: ComponentChildren;
}) {
  return (
    <section class={`panel hamlet-panel ${cls ?? ''}`} data-testid={id}>
      <header class="panel-head">
        {icon && <Glyph id={icon} class="head-icon" />}
        {glyph && (
          <Tip text={kicker} focusable class="kind-glyph">
            <Glyph id={glyph} class="head-icon" />
          </Tip>
        )}
        <div class="panel-titles">
          {kicker && !glyph && <span class="kicker">{kicker}</span>}
          <h3>{title}</h3>
        </div>
        {pips}
        {onClose && (
          <button type="button" class="close" title="Close" data-testid={`${id}-close`} onClick={onClose}>
            ×
          </button>
        )}
      </header>
      {children}
    </section>
  );
}

/** A section heading with a little inked flourish. */
export function Heading({ children }: { children: ComponentChildren }) {
  return (
    <h4 class="flourish">
      <span>{children}</span>
    </h4>
  );
}

/** A labeled bar from 0 to 1. `tone` picks the ink. */
export function Meter({
  label,
  value,
  note,
  tone = 'sage',
  testid,
}: {
  label?: ComponentChildren;
  value: number;
  note?: ComponentChildren;
  tone?: 'sage' | 'ochre' | 'rose' | 'river' | 'warn';
  testid?: string;
}) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <div class={`meter tone-${tone}`} data-testid={testid}>
      {(label || note) && (
        <div class="meter-row">
          <span>{label}</span>
          {note !== undefined && <span class="muted">{note}</span>}
        </div>
      )}
      <div
        class="meter-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v * 100)}
      >
        <i style={{ width: `${(v * 100).toFixed(1)}%` }} />
      </div>
    </div>
  );
}

/** "12 timber" as a little paper chip. */
export function GoodChip({ good, qty, of }: { good: string; qty: number; of?: number }) {
  return (
    <span class={`good-chip good-${good}`}>
      <GoodIcon good={good} />
      <b>{of === undefined ? qty : `${qty}/${of}`}</b> {goodName(good).toLowerCase()}
    </span>
  );
}

export function GoodList({ items, empty }: { items: [string, number][]; empty?: string }) {
  if (!items.length) return empty ? <p class="muted small">{empty}</p> : null;
  return (
    <div class="good-list">
      {items.map(([g, q]) => (
        <GoodChip key={g} good={g} qty={q} />
      ))}
    </div>
  );
}

/** Up to five hearts, filled to `level`. */
export function Hearts({ level, max = 5, title }: { level: number; max?: number; title?: string }) {
  return (
    <span class="hearts" title={title ?? `${level} of ${max}`} aria-label={`${level} of ${max} hearts`}>
      {Array.from({ length: max }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" class={i < level ? 'on' : 'off'} aria-hidden="true">
          <path d="M12 20s-7.5-4.6-7.5-10A4 4 0 0 1 12 8a4 4 0 0 1 7.5 2c0 5.4-7.5 10-7.5 10z" />
        </svg>
      ))}
    </span>
  );
}

/** A small on/off switch with a label. */
export function Toggle({
  on,
  label,
  onChange,
  testid,
  disabled,
}: {
  on: boolean;
  label: ComponentChildren;
  onChange: (on: boolean) => void;
  testid?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      class={`toggle ${on ? 'on' : ''}`}
      data-testid={testid}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <i class="toggle-track">
        <b />
      </i>
      <span>{label}</span>
    </button>
  );
}

/** An inked line through the last days' values, with a dot on today. */
export function Sparkline({
  values,
  width = 84,
  height = 22,
}: {
  values: number[];
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return <svg class="sparkline" width={width} height={height} aria-hidden="true" />;
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const step = (width - 6) / (values.length - 1);
  const pts = values.map((v, i) => [3 + i * step, height - 3 - ((v - min) / span) * (height - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1]!;
  const area = `${d} L${last[0].toFixed(1)} ${height - 2} L3 ${height - 2} Z`;
  const trend = values[values.length - 1]! - values[0]!;
  return (
    <svg
      class={`sparkline ${trend > 0 ? 'up' : trend < 0 ? 'down' : 'flat'}`}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Trend over ${values.length} days`}
    >
      <path d={area} class="spark-area" />
      <path d={d} class="spark-line" />
      <circle cx={last[0]} cy={last[1]} r="2.2" class="spark-dot" />
    </svg>
  );
}

/** Empty state with a quiet line. */
export function Empty({ children }: { children: ComponentChildren }) {
  return <p class="empty muted">{children}</p>;
}

/**
 * Asks the sim worker for detail and refreshes it every `everyMs` and whenever `key` changes.
 * Returns undefined while the first answer is on its way, null when the entity is gone.
 */
export function useInspect<T extends InspectResult>(
  inspect: (kind: InspectKind, id: number) => Promise<InspectResult>,
  kind: InspectKind,
  id: number | null,
  key: unknown,
  everyMs = 1500,
): T | null | undefined {
  const [data, setData] = useState<{ id: number | null; value: T | null } | undefined>(undefined);
  useEffect(() => {
    if (id === null) return;
    let live = true;
    const load = () =>
      void inspect(kind, id).then((value) => {
        if (live) setData({ id, value: value as T | null });
      });
    load();
    const timer = everyMs > 0 ? setInterval(load, everyMs) : 0;
    return () => {
      live = false;
      if (timer) clearInterval(timer);
    };
  }, [kind, id, key]);
  if (!data || data.id !== id) return undefined;
  return data.value;
}

// --- P4A: the schematic card kit. Shapes first (glyphs, bars, pips, counts); the words wait in a
// tooltip (hover or keyboard focus) or in the folded "More". Every tooltip's text is in the DOM,
// so a screen reader and a test can read it; only its look is shown on hover or focus.

/** A tooltip that works by hover and by focus. `focusable` makes a plain glyph reachable by Tab. */
export function Tip({
  text,
  children,
  class: cls,
  focusable,
  testid,
}: {
  text: ComponentChildren;
  children: ComponentChildren;
  class?: string;
  focusable?: boolean;
  testid?: string;
}) {
  const [at, setAt] = useState<{ left: number; top: number; up: boolean } | null>(null);
  const host = useRef<HTMLSpanElement>(null);
  const show = () => {
    const el = host.current;
    if (!el || typeof window === 'undefined') return;
    const r = el.getBoundingClientRect();
    const up = r.bottom + 90 > window.innerHeight;
    setAt({
      left: Math.max(8, Math.min(r.left, window.innerWidth - 256)),
      top: up ? r.top - 6 : r.bottom + 6,
      up,
    });
  };
  const hide = () => setAt(null);
  if (text === null || text === undefined || text === '') return <>{children}</>;
  return (
    <span
      ref={host}
      class={`tip-host ${cls ?? ''}`}
      data-testid={testid}
      tabIndex={focusable ? 0 : undefined}
      role={focusable && typeof text === 'string' ? 'img' : undefined}
      aria-label={focusable && typeof text === 'string' ? text : undefined}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocusIn={show}
      onFocusOut={hide}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && at) {
          hide();
          e.stopPropagation();
        }
      }}
    >
      {children}
      <span
        role="tooltip"
        class={`tip ${at ? 'open' : ''} ${at?.up ? 'up' : ''}`}
        style={at ? { left: `${at.left}px`, top: `${at.top}px` } : undefined}
      >
        {text}
      </span>
    </span>
  );
}

/** A square glyph button with its words in a tooltip and its accessible name. */
export function GlyphButton({
  glyph,
  label,
  onClick,
  testid,
  pressed,
  danger,
  disabled,
  word,
}: {
  glyph: string;
  label: string;
  onClick: () => void;
  testid?: string;
  /** P5A: a short word shown beside the glyph, where the card has room. */
  word?: string;
  /** Makes it a switch (`aria-checked`), lit when true. */
  pressed?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const sw = pressed !== undefined;
  return (
    <Tip text={label}>
      <button
        type="button"
        class={`glyph-button ${pressed ? 'on' : ''} ${danger ? 'danger' : ''} ${word ? 'worded' : ''}`}
        role={sw ? 'switch' : undefined}
        aria-checked={sw ? pressed : undefined}
        aria-label={label}
        data-testid={testid}
        disabled={disabled}
        onClick={onClick}
      >
        <Glyph id={glyph} />
        {word && <span class="button-word">{word}</span>}
      </button>
    </Tip>
  );
}

/** One glyph and at most three words, toned; its full sentence is the tooltip. */
export function StatusChip({
  tone,
  glyph,
  text,
  tip,
  testid,
}: {
  tone: ChipTone;
  glyph?: string;
  text: string;
  tip?: ComponentChildren;
  testid?: string;
}) {
  const wrapped = !!tip && tip !== text;
  const body = (
    <span class={`status-chip tone-${tone}`} data-testid={wrapped ? undefined : testid}>
      <Glyph id={glyph ?? (tone === 'trouble' ? 'bell' : tone === 'ok' ? 'check' : 'pause')} />
      <span>{text}</span>
    </span>
  );
  return wrapped ? (
    <Tip text={tip} focusable class="chip-tip" testid={testid}>
      {body}
    </Tip>
  ) : (
    body
  );
}

/**
 * A glyph, two or three words, then the shape and the number: the card's row (P5A put the words
 * back: a glyph alone was a riddle). The longer sentence is the glyph's tooltip.
 */
export function GlyphRow({
  glyph,
  label,
  tip,
  children,
  testid,
  class: cls,
}: {
  glyph: string;
  /** P5A: the row's two or three words ("Workers", "This batch", "In store"). */
  label?: ComponentChildren;
  tip?: ComponentChildren;
  children: ComponentChildren;
  testid?: string;
  class?: string;
}) {
  return (
    <div class={`glyph-row ${label ? 'labeled' : ''} ${cls ?? ''}`} data-testid={testid}>
      <Tip text={tip} focusable class="row-glyph">
        <Glyph id={glyph} />
      </Tip>
      {label && <span class="row-label">{label}</span>}
      <div class="row-body">{children}</div>
    </div>
  );
}

/** A thin bar from 0 to 1 with no label (the row's glyph and number carry it). */
export function MiniBar({
  value,
  tone = 'sage',
  testid,
}: {
  value: number;
  tone?: 'sage' | 'ochre' | 'rose' | 'river' | 'warn';
  testid?: string;
}) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <span
      class={`mini-bar tone-${tone}`}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      data-testid={testid}
    >
      <i style={{ width: `${(v * 100).toFixed(1)}%` }} />
    </span>
  );
}

/** "366 of 2,160": a count against its room, tabular, with an optional word after ("days"). */
export function Count({ n, of, unit }: { n: number; of?: number; unit?: string }) {
  const f = (v: number) => Math.round(v).toLocaleString('en-US');
  return (
    <b class="count">
      {of === undefined ? f(n) : `${f(n)} of ${f(of)}`}
      {unit && <span class="count-unit"> {unit}</span>}
    </b>
  );
}

/** Level pips: `on` filled out of `max`. Its words are the tooltip. */
export function Pips({
  on,
  max = 3,
  tip,
  testid,
}: {
  on: number;
  max?: number;
  tip?: ComponentChildren;
  testid?: string;
}) {
  const label = typeof tip === 'string' ? tip : `Level ${on} of ${max}`;
  const body = (
    <span class="level-pips" role="img" aria-label={label} data-testid={testid}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} class={i < on ? 'on' : ''} />
      ))}
    </span>
  );
  return tip ? (
    <Tip text={tip} focusable>
      {body}
    </Tip>
  ) : (
    body
  );
}

export interface HandsWorker {
  id: number;
  name: string;
  present: boolean;
}

/**
 * The hands: a person glyph per job, filled when filled and outlined when open, a dot on those in
 * now, "2 / 4". The names are the row's tooltip; a figure opens that resident.
 */
export function HandFigs({
  jobs,
  filled,
  present,
  workers,
  onOpen,
}: {
  jobs: number;
  filled: number;
  present: number;
  workers: HandsWorker[];
  onOpen?: (id: number) => void;
}) {
  const shown = Math.min(jobs, 10);
  const slots = Array.from({ length: shown }, (_, i) => workers[i]);
  return (
    <span class="hands">
      {slots.map((w, i) =>
        i < filled ? (
          w && onOpen ? (
            <Tip key={w.id} text={`${w.name}, ${w.present ? 'here now' : 'elsewhere'}`}>
              <button
                type="button"
                class={`fig filled ${w.present ? 'in' : ''}`}
                aria-label={w.name}
                onClick={() => onOpen(w.id)}
              >
                <Glyph id="person" />
              </button>
            </Tip>
          ) : (
            <span key={i} class={`fig filled ${(w ? w.present : i < present) ? 'in' : ''}`}>
              <Glyph id="person" />
            </span>
          )
        ) : (
          <span key={i} class="fig open" aria-label="Open job">
            <Glyph id="person" />
          </span>
        ),
      )}
      {jobs > shown && <span class="muted small">+{jobs - shown}</span>}
    </span>
  );
}

export function Hands({
  jobs,
  filled,
  present,
  workers,
  onOpen,
  tip,
}: {
  jobs: number;
  filled: number;
  present: number;
  workers: HandsWorker[];
  onOpen: (id: number) => void;
  tip?: ComponentChildren;
}) {
  return (
    <GlyphRow glyph="people" label="Workers" tip={tip} testid="hands-row">
      <HandFigs jobs={jobs} filled={filled} present={present} workers={workers} onOpen={onOpen} />
      <Count n={filled} of={jobs} />
    </GlyphRow>
  );
}

/**
 * Good chips: the good's icon and a count, and (P5A, `named`) the good's name after it, so "2 fruit"
 * reads without a hover. The name is always the tooltip.
 */
export function GoodTally({
  items,
  of,
  named,
}: {
  items: [string, number][];
  of?: Map<string, number>;
  named?: boolean;
}) {
  return (
    <span class="good-tally">
      {items.map(([g, q]) => {
        const room = of?.get(g);
        const name = goodName(g).toLowerCase();
        return (
          <Tip key={g} text={room === undefined ? `${q} ${name}` : `${q} of ${room} ${name}`} focusable>
            <span class={`good-chip compact good-${g}`}>
              <GoodIcon good={g} />
              <b>{room === undefined ? q : `${q} of ${room}`}</b>
              {named && <span class="good-name">{name}</span>}
            </span>
          </Tip>
        );
      })}
    </span>
  );
}

let moreOpen = false;

/** The fold at a card's foot: the prose that is not a tooltip. Closed by default; remembers the choice. */
export function More({ children, label = 'More' }: { children: ComponentChildren; label?: string }) {
  return (
    <details
      class="more"
      data-testid="card-more"
      open={moreOpen}
      onToggle={(e) => {
        moreOpen = (e.currentTarget as HTMLDetailsElement).open;
      }}
    >
      <summary>{label}</summary>
      <div class="more-body">{children}</div>
    </details>
  );
}
