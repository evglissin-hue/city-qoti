// What the interface has to say while you are out on the evening walk (docs/spec/23-two-at-the-table.md, 3):
// very little. A slip by the thing you are looking at, with what somebody walking by would say of it; the
// memories of a place you pass, rising off it in handwriting; a word from people who know you; and along
// the foot of the picture three paper tags for each of you, where you are, and the way home. Whatever hangs
// in the world is moved by hand each frame, so nothing re-renders while you walk.
import { useEffect, useRef } from 'preact/hooks';
import { WALK } from '@qoti/content';
import type { SeatId, Walk } from '@qoti/sim';
import type { Session } from '../../app/session';
import { goHome, isNoticed, myWalk, noticedTonight, noticeNow, strollUi } from '../../app/stroll';
import { levelY } from '../../render/coords';
import { Glyph } from '../icons';
import { hex, seatOf, sightGlyph, tomorrowWords, whereNow } from './words';
import { StrollVoices } from './Voices';
import './walk.css';

export function StrollView({ session }: { session: Session }) {
  const ui = strollUi.value;
  const w = myWalk(session);
  if (!ui || !w || session.ui.photo.value) return null;
  const looked = ui.looking >= 0 ? w.sights[ui.looking] : undefined;
  return (
    <div class="stroll" data-testid="stroll">
      <Memories session={session} />
      <StrollVoices session={session} />
      {looked && !isNoticed(session, looked) && (
        <Looking key={ui.looking} session={session} w={w} at={ui.looking} />
      )}
      {w.stage === 'sat' && <Tomorrow session={session} w={w} />}
      <Foot session={session} w={w} />
    </div>
  );
}

/** Seconds of only sitting, before anybody brings up tomorrow. */
const SIT_FIRST = 2.2;

/**
 * Sat down at the end: what the two of you noticed, as it will lie on the table in the morning. It keeps to
 * the side of the picture that the two of you are not on.
 */
function Tomorrow({ session, w }: { session: Session; w: Walk }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const look = (): void => {
      const r = session.renderer;
      const at = r?.strollScene.bench;
      const p =
        at && r.project(at.x, levelY(session.mirror.height(Math.floor(at.x), Math.floor(at.z))), at.z);
      if (el.current && p) el.current.dataset.side = p.x > innerWidth * 0.48 ? 'left' : 'right';
    };
    const first = setTimeout(look, SIT_FIRST * 900);
    const again = setInterval(look, 2500);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, []);
  const list = (session.mirror.walk.value?.noticed ?? []).filter((n) => n.day === w.day);
  return (
    <div
      ref={el}
      class="stroll-morrow"
      data-side="left"
      data-testid="stroll-tomorrow"
      style={{ '--after': `${SIT_FIRST}s` }}
    >
      <p class="stroll-morrow-head">{tomorrowWords(list.length, w.lap === true)}</p>
      {list.length > 0 && (
        <ul>
          {list.map((n) => {
            const seat = n.by === -1 ? undefined : seatOf(session, n.by);
            return (
              <li key={n.id} style={seat ? { '--seat': hex(seat.color) } : undefined}>
                <i aria-hidden="true">
                  <Glyph id={sightGlyph(n.kind)} />
                </i>
                <span>{n.text}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p class="stroll-morrow-foot">Nobody minds how long you sit here. At nine it is home.</p>
    </div>
  );
}

/** Follows a point of the world with an element, each frame, while it is on the screen. */
function useAnchor(
  session: Session,
  where: () => { x: number; y: number; z: number } | null,
  place: (el: HTMLElement, x: number, y: number) => void,
): { current: HTMLDivElement | null } {
  const el = useRef<HTMLDivElement>(null);
  const read = useRef(where);
  read.current = where;
  useEffect(() => {
    let raf = 0;
    const step = (): void => {
      raf = requestAnimationFrame(step);
      const at = read.current();
      const p = at && session.renderer?.project(at.x, at.y, at.z);
      const node = el.current;
      if (!node) return;
      if (!p || !p.onScreen) {
        node.style.visibility = 'hidden';
        return;
      }
      node.style.visibility = '';
      place(node, p.x, p.y);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, []);
  return el;
}

/** The slip by what is looked at. It keeps to the picture, and to the side of the thing away from the middle. */
function Looking({ session, w, at }: { session: Session; w: Walk; at: number }) {
  const s = w.sights[at]!;
  const left = WALK.each - noticedTonight(session, session.seat);
  const el = useAnchor(
    session,
    () => session.renderer?.strollScene.sightPoint(s) ?? null,
    (node, x, y) => {
      const r = node.getBoundingClientRect();
      const px = Math.max(
        14,
        Math.min(innerWidth - r.width - 14, x > innerWidth / 2 ? x + 22 : x - r.width - 22),
      );
      const py = Math.max(14, Math.min(innerHeight - r.height - 110, y - r.height * 0.7));
      node.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    },
  );
  return (
    <div ref={el} class="stroll-slip-at">
      <button
        type="button"
        class={`stroll-slip lane-${s.lane}`}
        data-testid="stroll-slip"
        data-kind={s.kind}
        disabled={left <= 0}
        onClick={() => noticeNow(session)}
      >
        <span class="stroll-said">{s.text}</span>
        <span class="stroll-do">
          {left > 0 ? (
            <>
              <kbd>E</kbd> Notice it
            </>
          ) : (
            'You have noticed your three. It will keep.'
          )}
        </span>
      </button>
    </div>
  );
}

/** The best thing a place remembers, as you pass it: it rises off the place and is gone. */
function Memories({ session }: { session: Session }) {
  const el = useRef<HTMLDivElement>(null);
  const said = useRef(new Set<string>());
  useEffect(() => {
    let raf = 0;
    let now: { id: string; x: number; y: number; z: number; since: number } | null = null;
    const step = (t: number): void => {
      raf = requestAnimationFrame(step);
      const node = el.current;
      const w = myWalk(session);
      const r = session.renderer;
      if (!node || !w || !r) return;
      if (!now) {
        const at = r.strollScene.step;
        for (const p of session.mirror.walk.value?.passes ?? []) {
          if (Math.abs(p.at - at) > 3 || said.current.has(p.id)) continue;
          const place = session.mirror.places.get(p.id);
          const m = place?.memories?.at(-1);
          if (!place || !m) continue;
          said.current.add(p.id);
          const x = (place.tile % 192) + 0.5;
          const z = Math.floor(place.tile / 192) + 0.5;
          now = {
            id: p.id,
            x,
            y: levelY(session.mirror.height(Math.floor(x), Math.floor(z))) + 0.5,
            z,
            since: t,
          };
          node.textContent = m.text;
          node.dataset.on = 'true';
          break;
        }
        return;
      }
      const age = (t - now.since) / 1000;
      if (age > MEMORY_SECONDS) {
        now = null;
        delete node.dataset.on;
        return;
      }
      const p = r.project(now.x, now.y + Math.min(0.5, age * 0.07), now.z);
      node.style.visibility = p?.onScreen ? '' : 'hidden';
      if (p)
        node.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
      node.style.opacity = String(Math.min(1, age / 1.2, (MEMORY_SECONDS - age) / 1.6));
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={el} class="stroll-memory" data-testid="stroll-memory" aria-live="polite" />;
}

const MEMORY_SECONDS = 9;

/** Three tags on a string: empty ones for what somebody may still notice. */
function Tags({ session, w, by, mine }: { session: Session; w: Walk; by: SeatId | -1; mine: boolean }) {
  const list = (session.mirror.walk.value?.noticed ?? []).filter((n) => n.by === by && n.day === w.day);
  const row = by === -1 ? undefined : seatOf(session, by);
  const name = by === -1 ? companionName(session, w) : (row?.name ?? '');
  return (
    <div
      class={`stroll-tags ${mine ? 'mine' : 'theirs'}`}
      style={row ? { '--seat': hex(row.color) } : undefined}
      data-testid={mine ? 'stroll-tags-mine' : 'stroll-tags-theirs'}
      data-n={list.length}
      role="img"
      aria-label={`${mine ? 'You have' : `${name} has`} noticed ${list.length} of ${WALK.each}`}
    >
      {!mine && <span class="stroll-tags-who">{name}</span>}
      {Array.from({ length: WALK.each }, (_, i) => {
        const n = list[i];
        return (
          <i key={i} class={`stroll-tag ${n ? 'on' : ''}`} style={{ '--lean': `${[-7, 3, 8][i]}deg` }}>
            {n && <Glyph id={sightGlyph(n.kind)} />}
          </i>
        );
      })}
    </div>
  );
}

function companionName(session: Session, w: Walk): string {
  return (w.companion !== undefined && session.mirror.residents.get(w.companion)?.given) || '';
}

function Foot({ session, w }: { session: Session; w: Walk }) {
  const other = w.walkers.find((x) => x.seat !== session.seat);
  const by: SeatId | -1 | null = other ? other.seat : w.companion !== undefined ? -1 : null;
  return (
    <div class="stroll-foot">
      <Tags session={session} w={w} by={session.seat} mine />
      <span class="stroll-where" data-testid="stroll-where">
        {whereNow(session, w)}
      </span>
      {by !== null && <Tags session={session} w={w} by={by} mine={false} />}
      <button type="button" class="stroll-home" data-testid="stroll-home" onClick={() => goHome(session)}>
        <kbd>Y</kbd> {w.stage === 'sat' ? 'Get up' : 'Go home'}
      </button>
    </div>
  );
}
