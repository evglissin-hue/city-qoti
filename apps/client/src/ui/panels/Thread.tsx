// The Thread. Where a thing came from and where it goes, from what moved lately. A strip
// of small glyphs (each name a chip that opens that thing, the route's stops in order, a count of
// folk where the sentence has one), with the sentence in words on hover and a small map glyph that
// draws the route on the ground only when asked (a second click, or closing the card, clears it).
// A place and a resident also draw it while the pointer is over the strip.
import type { ThreadSubject, ThreadView } from '@qoti/sim';
import { TICKS_PER_HOUR } from '@qoti/sim';
import { content } from '@qoti/content';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { setGroundLayer, tilePairs } from '../groundHighlight';
import { Glyph } from '../icons';
import { kindGlyph } from './cardWords';
import { GlyphButton, Tip } from './parts';
import './thread.css';

/**
 * Asks the worker for a Thread when the subject changes and when the hour turns (the counts move
 * with deliveries). Keeps the last answer while a new one is on its way, so the line never jumps.
 */
export function useThread(session: Session, subject: ThreadSubject): ThreadView | null {
  const [data, setData] = useState<ThreadView | null>(null);
  const hour = Math.floor(session.mirror.tick.value / TICKS_PER_HOUR);
  const key = JSON.stringify(subject);
  useEffect(() => {
    let live = true;
    void session.thread(JSON.parse(key) as ThreadSubject).then((value) => {
      if (live) setData(value);
    });
    return () => {
      live = false;
    };
  }, [key, hour]);
  // An answer for another subject is no answer: show nothing until the right one arrives.
  return data && JSON.stringify(data.subject) === key ? data : null;
}

const isLetter = (c: string | undefined) => !!c && /\p{L}/u.test(c);

/** Where a name sits in the text from `from`: a whole word when there is one, else the first match. */
function findName(text: string, name: string, from: number): number {
  let at = text.indexOf(name, from);
  const first = at;
  while (at >= 0) {
    if (!isLetter(text[at - 1]) && !isLetter(text[at + name.length])) return at;
    at = text.indexOf(name, at + 1);
  }
  return first;
}

/** The sentence cut at its refs' names, in order, each name a link. */
export function threadParts(
  text: string,
  refs: ThreadView['refs'],
  open: (ref: string) => void,
): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  let cursor = 0;
  refs.forEach((r, i) => {
    if (!r.name) return;
    const at = findName(text, r.name, cursor);
    if (at < 0) return;
    if (at > cursor) out.push(text.slice(cursor, at));
    out.push(
      <button key={i} type="button" class="link" onClick={() => open(r.ref)}>
        {r.name}
      </button>,
    );
    cursor = at + r.name.length;
  });
  if (cursor < text.length) out.push(text.slice(cursor));
  return out;
}

/** The glyph for a ref: a building's kind, a person, or a place. */
function refGlyph(session: Session, ref: string): string {
  const sep = ref.indexOf(':');
  const kind = sep > 0 ? ref.slice(0, sep) : '';
  const id = Number(ref.slice(sep + 1));
  if (kind === 'building') {
    const b = session.mirror.buildings.get(id);
    return kindGlyph(b ? content.buildingById.get(b.def) : undefined, b?.trade);
  }
  if (kind === 'resident') return 'person';
  return 'lantern';
}

/** "14" from "drunk by 14 folk": the first count of people in the sentence, or null. */
export function folkCount(text: string): number | null {
  const m = text.match(/\b(\d[\d,]*)\s+(?:folk|households|residents|people)\b/);
  return m ? Number(m[1]!.replace(/,/g, '')) : null;
}

/**
 * The strip names its ends in words: "From the orchard, to the Hale home" or "To 14 folk". The
 * subject's own stop tells the direction: first means outgoing, last means incoming. Null when the
 * line has no other stop to name.
 */
export function threadEnds(
  self: string | null,
  refs: readonly { ref: string; name: string }[],
  folk: number | null,
): string | null {
  const at = self === null ? -1 : refs.findIndex((r) => r.ref === self);
  const others = refs.filter((r, i) => i !== at && r.name);
  const to = folk !== null ? `${folk} folk` : null;
  if (others.length === 0) return to ? `To ${to}` : null;
  const first = others[0]!.name;
  const last = others[others.length - 1]!.name;
  if (at === 0) return `To ${to ?? last}`;
  if (at === refs.length - 1 && at > 0) return `From ${first}`;
  if (others.length === 1) return to ? `From ${first}, to ${to}` : `With ${first}`;
  return `From ${first}, to ${to ?? last}`;
}

export function Thread({
  session,
  subject,
  routeWhen,
}: {
  session: Session;
  subject: ThreadSubject;
  /** `hover` also draws the route while the pointer is over the strip; either way the map glyph asks for it. */
  routeWhen: 'request' | 'hover';
}) {
  const view = useThread(session, subject);
  const [over, setOver] = useState(false);
  const [asked, setAsked] = useState(false);
  const routeKey = view && view.text ? view.route.join(',') : '';
  const show = !!routeKey && (asked || (routeWhen === 'hover' && over));
  useEffect(() => {
    if (!show) return;
    setGroundLayer(session, 'thread', {
      tiles: tilePairs(routeKey.split(',').map(Number)),
      tone: 'ledger',
      path: true,
    });
    return () => setGroundLayer(session, 'thread', null);
  }, [show, routeKey]);
  // A hover that outlives its line must not leave the pointer state behind.
  useEffect(() => setOver(false), [routeKey === '']);
  if (!view || !view.text) return null;
  const open = (ref: string) => {
    const sep = ref.indexOf(':');
    const kind = sep > 0 ? ref.slice(0, sep) : '';
    const id = Number(ref.slice(sep + 1));
    if ((kind === 'building' || kind === 'resident') && Number.isFinite(id))
      session.ui.selection.value = { kind, id };
    else session.ui.selection.value = { kind: 'place', id: ref };
  };
  const folk = folkCount(view.text);
  const self =
    subject.kind === 'building' || subject.kind === 'resident' ? `${subject.kind}:${subject.id}` : null;
  const ends = threadEnds(self, view.refs, folk);
  return (
    <div
      class="thread thread-strip"
      data-testid="thread"
      onMouseEnter={() => setOver(true)}
      onMouseLeave={() => setOver(false)}
      onFocusIn={() => setOver(true)}
      onFocusOut={() => setOver(false)}
    >
      <Tip text={view.text} focusable class="row-glyph">
        <Glyph id="thread" />
      </Tip>
      {ends && (
        <span class="thread-ends" data-testid="thread-ends">
          {ends}
        </span>
      )}
      {/* A line with no stop and no count to draw says its sentence, rather than nothing. */}
      {!ends && view.refs.length === 0 && folk === null && <span class="thread-ends">{view.text}</span>}
      <span class="thread-chips">
        {view.refs.map((r, i) => (
          <span key={`${r.ref}:${i}`} class="thread-stop">
            {i > 0 && <Glyph id="arrow" class="flow-arrow" />}
            <Tip text={r.name}>
              <button type="button" class="thread-chip" aria-label={r.name} onClick={() => open(r.ref)}>
                <Glyph id={refGlyph(session, r.ref)} />
              </button>
            </Tip>
          </span>
        ))}
        {folk !== null && (
          <Tip text={`${folk} folk`}>
            <span class="meta-chip">
              <Glyph id="person" />
              <b class="count">{folk}</b>
            </span>
          </Tip>
        )}
      </span>
      {view.route.length > 0 && (
        <GlyphButton
          glyph="map"
          label={asked ? 'Hide the route on the ground' : 'Show the route on the ground'}
          testid="thread-route"
          pressed={asked}
          onClick={() => setAsked(!asked)}
        />
      )}
    </div>
  );
}
