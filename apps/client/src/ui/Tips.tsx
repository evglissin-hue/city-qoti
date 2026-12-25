// One styled tooltip for the whole interface, with no call-site edits. Every element that
// carries a `title` or a `data-tip` keeps it; one delegated set of listeners on the document notices
// a pointer resting on one (or keyboard focus reaching it) and shows a paper card in the `.tip` look.
// While the card shows (and after a click, until the pointer leaves) the `title` waits in
// `data-tip-held`, so the browser's own grey box never appears; it goes back the moment the pointer
// leaves, so at rest every `title` reads as it always did.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import './tips.css';

/** Pointer rest (ms) before a card shows. */
export const TIP_DWELL = 350;
/** After a card closes, another opens at once for this long (ms): a run along a row of chips. */
export const TIP_CHAIN = 600;
/** The most lines a card prints before it says how many more there are: a tip is a glance, not a page. */
export const TIP_LINES = 5;
/** Where the `title` waits while its card shows. */
export const HELD = 'data-tip-held';

/** The card on show: the element it is about and its text. */
export interface TipShown {
  el: HTMLElement;
  text: string;
  heading?: string;
}

export const tipShown = signal<TipShown | null>(null);

/** A tip's text, read into parts. */
export interface TipText {
  heading?: string;
  body: string[];
  /** A key cap, from a trailing "(K)", "(F2)" or "(Ctrl+Z)". */
  key?: string;
  /** A quiet last line: what a click does ("Opens Balances."). */
  footer?: string;
}

const KEY_RE = /\s*\(((?:(?:Shift|Ctrl|Alt|Cmd)\+)[A-Za-z0-9]{1,5}|[A-Z]|F\d{1,2}|Tab|Esc|Space|Enter)\)\s*$/;
const HEAD_RE = /^([^:.!?]{1,40}?[^\d\s]):\s+(\S[\s\S]*)$/;
const FOOT_RE = /^(Opens|Click|Esc or)\b/;

const capital = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** Sentences of a line, keeping their stops. */
function sentences(line: string): string[] {
  return line.split(/(?<=[.!?])\s+(?=[A-Z0-9(])/).filter(Boolean);
}

/**
 * Reads a tip's text: lines on newlines; a first sentence like "Food: 50 in store" makes "Food" the
 * heading, as does a first sentence of a word or three ("Village.") with more after it (or `heading`
 * overrides); a trailing "(K)" or "(Shift+K)" becomes a key cap; a last
 * sentence that starts "Opens " or "Click " is set apart as the footer.
 */
export function parseTip(raw: string, heading?: string): TipText {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const out: TipText = { body: [] };
  if (lines.length === 0) return heading ? { heading, body: [] } : out;
  // The key cap, from the end of the last line.
  const last = lines.length - 1;
  const key = lines[last]!.match(KEY_RE);
  if (key) {
    out.key = key[1];
    lines[last] = lines[last]!.slice(0, key.index).trim();
  }
  // The footer: the last sentence of the last line, when it says what a click does.
  const tail = sentences(lines[lines.length - 1] ?? '');
  if (tail.length > 0 && FOOT_RE.test(tail[tail.length - 1]!) && (tail.length > 1 || lines.length > 1)) {
    out.footer = tail.pop();
    lines[lines.length - 1] = tail.join(' ');
  }
  // The heading.
  if (heading) out.heading = heading;
  else {
    const first = lines[0] ?? '';
    const lead = sentences(first)[0] ?? '';
    const m = lead.match(HEAD_RE);
    const rest = [first.slice(lead.length).trim(), ...lines.slice(1)].filter(Boolean);
    if (m) {
      out.heading = m[1]!.trim();
      lines[0] = capital(first.slice(first.indexOf(':') + 1).trim());
    } else if (
      /^[^:]{1,24}\.$/.test(lead) &&
      lead.split(/\s+/).length <= 3 &&
      (rest.length > 0 || out.footer)
    ) {
      // A first sentence of a word or three ("Village.") is a heading too, when more follows.
      out.heading = lead.slice(0, -1);
      lines[0] = first.slice(lead.length).trim();
    }
  }
  out.body = lines.filter(Boolean);
  // A heading alone reads as the body; a heading that the body repeats goes.
  if (out.heading && out.body[0]?.replace(/\.$/, '') === out.heading) out.body.shift();
  return out;
}

/** The first lines of a tip and how many it leaves out (never one: that line is as short as saying so). */
export function tipLines(body: readonly string[]): { lines: string[]; more: number } {
  if (body.length <= TIP_LINES + 1) return { lines: [...body], more: 0 };
  return { lines: body.slice(0, TIP_LINES), more: body.length - TIP_LINES };
}

/** Where a card of `w` by `h` goes for an element at `r` in a `vw` by `vh` window. */
export function placeTip(
  r: { left: number; top: number; right: number; bottom: number },
  w: number,
  h: number,
  vw: number,
  vh: number,
): { left: number; top: number; below: boolean } {
  const GAP = 8;
  const EDGE = 8;
  const mid = (r.top + r.bottom) / 2;
  let below = mid < vh * 0.4;
  const roomBelow = vh - EDGE - (r.bottom + GAP);
  const roomAbove = r.top - GAP - EDGE;
  if (below && h > roomBelow && roomAbove > roomBelow) below = false;
  else if (!below && h > roomAbove && roomBelow > roomAbove) below = true;
  const cx = (r.left + r.right) / 2;
  const left = Math.max(EDGE, Math.min(cx - w / 2, vw - w - EDGE));
  const top = below ? r.bottom + GAP : r.top - GAP - h;
  return { left: Math.round(left), top: Math.round(Math.max(EDGE, Math.min(top, vh - h - EDGE))), below };
}

/** The element a tip belongs to: the nearest with a title, a data-tip or a held title. */
function sourceOf(t: EventTarget | null): HTMLElement | null {
  const el = t instanceof Element ? t : null;
  return (el?.closest(`[title], [data-tip], [${HELD}]`) as HTMLElement | null) ?? null;
}

function textOf(el: HTMLElement): string {
  return el.getAttribute(HELD) ?? el.getAttribute('title') ?? el.getAttribute('data-tip') ?? '';
}

/**
 * Installs the listeners on a document; returns the uninstall. Kept apart from the component so a
 * test can drive it with plain events.
 */
export function installTips(doc: Document = document): () => void {
  let timer: ReturnType<typeof setTimeout> | 0 = 0;
  let pending: HTMLElement | null = null;
  let held: HTMLElement | null = null;
  let labelled = false;
  let watch: MutationObserver | null = null;
  /** An element clicked or dismissed: no card until the pointer leaves it. */
  let quiet: HTMLElement | null = null;
  let closedAt = -Infinity;
  const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  function cancel(): void {
    if (timer) clearTimeout(timer);
    timer = 0;
    pending = null;
  }

  /** Takes the title off (into HELD), and lends an aria-label to an element with no words. */
  function hold(el: HTMLElement): void {
    if (held === el) return;
    release();
    held = el;
    const t = el.getAttribute('title');
    if (t !== null) {
      el.setAttribute(HELD, t);
      el.removeAttribute('title');
    }
    if (!el.hasAttribute('aria-label') && !el.textContent?.trim()) {
      el.setAttribute('aria-label', textOf(el).replace(/\n/g, ' '));
      labelled = true;
    }
    // A re-render that writes the title again: hold the new words, and show them if the card is up.
    if (typeof MutationObserver !== 'undefined') {
      watch = new MutationObserver(() => {
        const again = el.getAttribute('title');
        if (again === null) return;
        el.setAttribute(HELD, again);
        el.removeAttribute('title');
        if (tipShown.value?.el === el) tipShown.value = { ...tipShown.value, text: again };
      });
      watch.observe(el, { attributes: true, attributeFilter: ['title'] });
    }
  }

  /** Puts the title back as it was. */
  function release(): void {
    const el = held;
    if (!el) return;
    watch?.disconnect();
    watch = null;
    const t = el.getAttribute(HELD);
    if (t !== null) {
      el.setAttribute('title', t);
      el.removeAttribute(HELD);
    }
    if (labelled) el.removeAttribute('aria-label');
    labelled = false;
    held = null;
  }

  function show(el: HTMLElement): void {
    cancel();
    if (!el.isConnected) return;
    hold(el);
    const text = textOf(el);
    if (!text.trim()) return;
    tipShown.value = { el, text, heading: el.getAttribute('data-tip-title') ?? undefined };
  }

  /** Closes the card; `keep` leaves the title held (the pointer is still on it). */
  function close(keep = false): void {
    cancel();
    if (tipShown.value) {
      tipShown.value = null;
      closedAt = now();
    }
    if (!keep) release();
  }

  function arm(el: HTMLElement, delay = TIP_DWELL): void {
    if (el === pending || (el === tipShown.value?.el && el === held)) return;
    const chained = tipShown.value !== null || now() - closedAt < TIP_CHAIN;
    close();
    pending = el;
    if (chained) show(el);
    else timer = setTimeout(() => show(el), delay);
  }

  const over = (e: Event): void => {
    if ((e as PointerEvent).pointerType === 'touch') return;
    const el = sourceOf(e.target);
    if (!el) return;
    if (el === quiet) return;
    arm(el);
  };
  const out = (e: Event): void => {
    const el = sourceOf(e.target);
    if (!el) return;
    const to = (e as PointerEvent).relatedTarget as Node | null;
    if (to && el.contains(to) && sourceOf(to) === el) return;
    if (el === quiet) quiet = null;
    if (el === pending || el === held || el === tipShown.value?.el) close();
  };
  const focusIn = (e: Event): void => {
    const el = sourceOf(e.target);
    if (!el || el !== e.target) return;
    let keyboard: boolean;
    try {
      keyboard = el.matches(':focus-visible');
    } catch {
      keyboard = true;
    }
    if (keyboard) arm(el);
  };
  const focusOut = (e: Event): void => {
    const el = sourceOf(e.target);
    if (el && (el === pending || el === held)) close();
  };
  const key = (e: Event): void => {
    if ((e as KeyboardEvent).key !== 'Escape' || (!tipShown.value && !pending)) return;
    const el = held ?? pending;
    quiet = el;
    close(true);
    // Dismissed before its card came up: hold its title too, so the browser's own box stays away.
    if (el) hold(el);
  };
  const down = (e: Event): void => {
    const el = sourceOf(e.target);
    close(true);
    if (el) {
      // Still resting on it after the click: keep its title held, so no grey box turns up either.
      hold(el);
      quiet = el;
    } else release();
  };
  const scroll = (): void => {
    if (tipShown.value || pending) close();
  };

  const opts = { capture: true, passive: true } as const;
  doc.addEventListener('pointerover', over, opts);
  doc.addEventListener('pointerout', out, opts);
  doc.addEventListener('focusin', focusIn, true);
  doc.addEventListener('focusout', focusOut, true);
  doc.addEventListener('keydown', key, true);
  doc.addEventListener('pointerdown', down, opts);
  doc.addEventListener('scroll', scroll, opts);
  doc.addEventListener('wheel', scroll, opts);
  return () => {
    close();
    quiet = null;
    doc.removeEventListener('pointerover', over, true);
    doc.removeEventListener('pointerout', out, true);
    doc.removeEventListener('focusin', focusIn, true);
    doc.removeEventListener('focusout', focusOut, true);
    doc.removeEventListener('keydown', key, true);
    doc.removeEventListener('pointerdown', down, true);
    doc.removeEventListener('scroll', scroll, true);
    doc.removeEventListener('wheel', scroll, true);
  };
}

/** The card itself: mounted once (GameUI); it listens for the whole document. */
export function Tips() {
  useEffect(() => installTips(document), []);
  const shown = tipShown.value;
  if (!shown) return null;
  return <TipCard key={`${shown.text}`} shown={shown} />;
}

function TipCard({ shown }: { shown: TipShown }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number; below: boolean } | null>(null);
  const t = parseTip(shown.text, shown.heading);
  const { lines, more } = tipLines(t.body);
  useLayoutEffect(() => {
    const card = ref.current;
    if (!card) return;
    const r = shown.el.getBoundingClientRect();
    setAt(placeTip(r, card.offsetWidth, card.offsetHeight, window.innerWidth, window.innerHeight));
  }, [shown]);
  // The element went (a re-render took it away): the card goes with it.
  useEffect(() => {
    const id = setInterval(() => {
      if (!shown.el.isConnected && tipShown.value?.el === shown.el) tipShown.value = null;
    }, 400);
    return () => clearInterval(id);
  }, [shown.el]);
  return (
    <div
      ref={ref}
      class={`tips-card ${at ? (at.below ? 'below' : 'above') : ''}`}
      role="tooltip"
      data-testid="tip-card"
      style={
        at ? { left: `${at.left}px`, top: `${at.top}px` } : { left: '0px', top: '0px', visibility: 'hidden' }
      }
    >
      {t.heading && (
        <div class="tips-head">
          <b>{t.heading}</b>
          {t.key && <kbd class="tips-key">{t.key}</kbd>}
        </div>
      )}
      {lines.map((line, i) =>
        // With no heading the key cap sits at the end of the first line.
        !t.heading && t.key && i === 0 ? (
          <div key={i} class="tips-head">
            <p class="tips-line">{line}</p>
            <kbd class="tips-key">{t.key}</kbd>
          </div>
        ) : (
          <p key={i} class="tips-line">
            {line}
          </p>
        ),
      )}
      {more > 0 && <p class="tips-line muted">and {more} more</p>}
      {!t.heading && t.key && t.body.length === 0 && (
        <div class="tips-head">
          <kbd class="tips-key">{t.key}</kbd>
        </div>
      )}
      {t.footer && <p class="tips-foot">{t.footer}</p>}
    </div>
  );
}
