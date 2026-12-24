// Something that takes two, on the interface's side (docs/spec/23-two-at-the-table.md, 8). Before: a paper tag
// tied to the rope, that says what is lying there and who would take the other end; for the one who has not
// got hold of it, a rope's end let down from the top of the window with a word from the one who has. During:
// nothing but the act, which has a face of its own (./acts) and the whole window for a handle.
import type { Duet } from '@qoti/sim';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  duetLetGo,
  duetPointer,
  duetStage,
  duetTag,
  type DuetStageUi,
  handOf,
  takeHold,
  takeOther,
} from '../../app/duet';
import type { Session } from '../../app/session';
import { duetClock } from '../../render/duets/clock';
import { stage } from '../../render/duets/stage';
import { markSpot } from '../../render/layers/duetMarks';
import { groundY } from '../../render/surface';
import { plateDate, plateNames } from '../../render/duets/plate';
import { ACT_UI } from './acts';
import { alone, inviteWords, nameOf, tagWords } from './duetWords';
import './duet.css';

const hex = (n: number): string => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;

/** The offer, the wait and the invitation; the act itself is drawn by the game's root, in place of all this. */
export function DuetPanel({ session }: { session: Session }) {
  const v = session.mirror.duets.value;
  const tag = duetTag.value;
  if (!v || duetStage.value) return null;
  const { now } = v;
  if (now && now.count < 0 && handOf(now, session.seat) !== null)
    return <Waiting session={session} d={now} />;
  const end = otherEnd(session);
  if (end) return <Invite session={session} d={end.d} back={end.back} />;
  const row = tag ? v.ready.find((r) => r[0] === tag) : undefined;
  return (
    <>
      {!now && <Marks session={session} />}
      {row && !now && <Tag session={session} act={row[0]} />}
    </>
  );
}

/** The end of it there is for this seat to take: the free one, or its own back from whoever stood in. */
function otherEnd(session: Session): { d: Duet; back: boolean } | null {
  const d = session.mirror.duets.value?.now;
  if (!d || handOf(d, session.seat) !== null) return null;
  if (d.count < 0) return d.hands.includes(null) ? { d, back: false } : null;
  return d.hands.includes(-1) && !alone(session.mirror.seats.value) ? { d, back: true } : null;
}

/** The invitation by itself, for a seat that is out on the evening walk and has none of the rest before it. */
export function DuetInvitation({ session }: { session: Session }) {
  const end = otherEnd(session);
  return end && !duetStage.value ? <Invite session={session} d={end.d} back={end.back} /> : null;
}

// --- Before ---------------------------------------------------------------------------------------------------

/** How far over the ground a waiting mark's label is, but for a mark that says otherwise. */
const OVER_IT = 0.52;

/** A small label over each waiting mark, to be found from over the roofs. */
function Marks({ session }: { session: Session }) {
  const v = session.mirror.duets.value;
  const ready = v?.ready ?? [];
  const refs = useRef(new Map<string, HTMLElement>());
  const key = ready.map((r) => r.join('.')).join(';');
  useEffect(() => {
    if (!key) return;
    let frame = 0;
    const spots = (session.mirror.duets.value?.ready ?? []).map((r) => markSpot(session.mirror, r));
    const step = () => {
      frame = requestAnimationFrame(step);
      const project = session.renderer?.project.bind(session.renderer);
      for (const s of spots) {
        const el = refs.current.get(s.act);
        const p = el && project?.(s.x, groundY(session.mirror, s.x, s.z) + (s.high ?? OVER_IT), s.z);
        if (!el) continue;
        el.style.visibility = p?.onScreen ? 'visible' : 'hidden';
        if (p?.onScreen) el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [session, key]);
  if (!v || ready.length === 0) return null;
  return (
    <div class="duet-marks">
      {ready.map((r) => {
        const w = tagWords(session.mirror, v, r, session.seat);
        return (
          w && (
            <span
              key={r[0]}
              class="duet-anchor"
              style={{ visibility: 'hidden' }}
              ref={(el) => {
                if (el) refs.current.set(r[0], el);
                else refs.current.delete(r[0]);
              }}
            >
              <button
                type="button"
                class="duet-pin"
                data-testid={`duet-pin-${r[0]}`}
                data-tip={w.title}
                aria-label={w.title}
                onClick={() => (duetTag.value = duetTag.value === r[0] ? null : r[0])}
              >
                <RopeKnot />
              </button>
            </span>
          )
        );
      })}
    </div>
  );
}

function RopeKnot() {
  return (
    <svg class="pictogram" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <path class="cord-ink laid" d="M3 17c5 4 9-9 14-6 4.6 2.8 0 8.6-4.4 5.6C8 13.6 12 5 23 8.6" />
      <path class="cord laid of-straw" d="M3 17c5 4 9-9 14-6 4.6 2.8 0 8.6-4.4 5.6C8 13.6 12 5 23 8.6" />
    </svg>
  );
}

/** How far from its rope a tag hangs, and how near the edges of the window it may come (pixels). */
const HANGS = 44;
const EDGE = { side: 16, top: 84, foot: 116 } as const;

/** The tag of a waiting act: tied to the rope itself, on whichever side of it there is room. */
function Tag({ session, act }: { session: Session; act: string }) {
  const v = session.mirror.duets.value!;
  const row = v.ready.find((r) => r[0] === act)!;
  const w = tagWords(session.mirror, v, row, session.seat);
  const tag = useRef<HTMLElement>(null);
  const string = useRef<SVGPathElement>(null);
  const key = row.join('.');
  useEffect(() => {
    const s = markSpot(session.mirror, row);
    session.render?.focus(s.x, s.z, Math.min(18, session.renderer?.rig.look.distance ?? 18));
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const el = tag.current;
      const at = session.renderer?.project(s.x, groundY(session.mirror, s.x, s.z) + (s.high ?? OVER_IT), s.z);
      if (!el || !at) return;
      const [tw, th] = [el.offsetWidth, el.offsetHeight];
      const left = at.x + HANGS + tw > innerWidth - EDGE.side && at.x - HANGS - tw > EDGE.side;
      const x = left ? at.x - HANGS - tw : at.x + HANGS;
      const px = Math.max(EDGE.side, Math.min(innerWidth - tw - EDGE.side, x));
      const py = Math.max(EDGE.top, Math.min(innerHeight - th - EDGE.foot, at.y - th * 0.42));
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) rotate(-0.7deg)`;
      el.dataset.side = left ? 'left' : 'right';
      // From the knot to the hole in the tag, with the slack a string has.
      const hx = left ? px + tw - 17 : px + 17;
      const hy = py + 24;
      const kx = at.x + (left ? -14 : 14);
      const ky = at.y - 22;
      string.current?.setAttribute('d', `M${kx} ${ky}Q${(kx + hx) / 2} ${Math.max(ky, hy) + 14} ${hx} ${hy}`);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key]);
  if (!w) return null;
  const { partner, helper } = w;
  const solo = partner === null;
  const close = () => (duetTag.value = null);
  return (
    <>
      <svg class="duet-string pictogram" aria-hidden="true">
        <path ref={string} class="line" />
      </svg>
      <section ref={tag} class="duet-tag" role="dialog" aria-label={w.title} data-testid="duet-tag">
        <span class="tag-hole" aria-hidden="true" />
        <h2>{w.title}</h2>
        <p>{w.here}</p>
        <p class="tag-how">{w.open ? w.how : w.def.notNow}</p>
        <div class="tag-hands">
          {w.open && !solo && partner.here && (
            <button
              type="button"
              class="primary"
              data-testid="duet-take"
              onClick={() => takeHold(session, act, false)}
            >
              {w.def.take}
            </button>
          )}
          {w.open && helper && (
            <button
              type="button"
              class={solo || !partner.here ? 'primary' : ''}
              data-testid="duet-take-helped"
              onClick={() => takeHold(session, act, true)}
            >
              {solo || !partner.here ? w.def.take : `Ask ${helper} instead`}
            </button>
          )}
          <button type="button" class="quiet" data-testid="duet-later" onClick={close}>
            Another day
          </button>
        </div>
        <p class="tag-foot">
          {!w.open
            ? 'It keeps.'
            : solo
              ? helper
                ? `${helper} will take the other end.`
                : 'It wants somebody for the other end. It keeps.'
              : partner.here
                ? `${partner.name} will be told there is another end to it.`
                : helper
                  ? `${helper} will take the other end. Or it keeps till ${partner.name} is back.`
                  : `It keeps till ${partner.name} is back.`}
        </p>
      </section>
    </>
  );
}

/** One hand on it, and the other on its way. */
function Waiting({ session, d }: { session: Session; d: Duet }) {
  const m = session.mirror;
  const partner = m.seats.value.find((s) => s.seat !== session.seat);
  const helper = m.duets.value?.lender?.name;
  return (
    <section class="duet-line" data-testid="duet-waiting" role="status">
      <span class="line-rope" aria-hidden="true" />
      <p>
        {partner?.connected
          ? `You have one end of it. ${partner.name} has been told about the other.`
          : `You have one end of it, and nobody has the other.`}
      </p>
      <div class="tag-hands">
        {helper && (
          <button type="button" data-testid="duet-ask" onClick={() => takeHold(session, d.act, true)}>
            Ask {helper}
          </button>
        )}
        <button
          type="button"
          class="quiet"
          data-testid="duet-let-go"
          onClick={() => session.submit({ t: 'duet.stop' }, false)}
        >
          Let go
        </button>
      </div>
    </section>
  );
}

/** The other end of it, let down in front of whoever has not got hold of it. */
function Invite({ session, d, back }: { session: Session; d: Duet; back?: boolean }) {
  const m = session.mirror;
  const [put, setPut] = useState('');
  const key = `${d.act}:${d.hands.join()}`;
  useEffect(() => {
    if (put === key) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON')) return;
      e.preventDefault();
      takeOther(session);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [key, put]);
  if (put === key) return null;
  const by = d.hands.findIndex((h) => h !== null && h !== -1) as 0 | 1;
  const color = m.seats.value.find((s) => s.seat === d.hands[by])?.color ?? 0;
  return (
    <section
      class="duet-invite"
      style={{ '--seat': hex(color) }}
      data-testid="duet-invite"
      role="alertdialog"
      aria-label="The other end of it"
    >
      <span class="invite-rope" aria-hidden="true" />
      <span class="invite-toggle" aria-hidden="true" />
      <p>{back ? `${nameOf(m, d, by === 0 ? 1 : 0)} is holding your end of it.` : inviteWords(m, d)}</p>
      <div class="tag-hands">
        <button type="button" class="primary" data-testid="duet-join" onClick={() => takeOther(session)}>
          {back ? 'Take it back' : 'Take the other end'} <kbd>Enter</kbd>
        </button>
        <button type="button" class="quiet" data-testid="duet-decline" onClick={() => setPut(key)}>
          Not now
        </button>
      </div>
    </section>
  );
}

// --- During ---------------------------------------------------------------------------------------------------

/** The act's own clock, drawn again once a count: words are said on tenths of a second. */
function useCount(session: Session): number {
  const [count, setCount] = useState(-1);
  useEffect(() => {
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      setCount(Math.floor(duetClock.read(session.mirror, performance.now())));
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [session]);
  return count;
}

/** Everything there is on the screen while this seat's hands are full. */
export function DuetStage({ session, at }: { session: Session; at: DuetStageUi }) {
  const m = session.mirror;
  const v = m.duets.value;
  const count = useCount(session);
  const root = useRef<HTMLDivElement>(null);
  const d = v?.now && v.now.count >= 0 ? v.now : v?.over?.act === at.act ? v.over : null;
  useEffect(() => root.current?.focus({ preventScroll: true }), []);
  usePlaces(session, root);
  if (!d) return null;
  if (at.phase === 'plate' && at.done) return <Plate session={session} at={at} />;
  const closing = d.beats > 0 && d.beat >= d.beats;
  const stopped = m.clock.value.speed === 0 && !at.done;
  const Act = ACT_UI[at.act];
  const pointer = (what: 'down' | 'move' | 'up') => (e: PointerEvent) => {
    if (what === 'down') {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
    }
    duetPointer(session, what, e.clientX, e.clientY, e.pointerType === 'touch');
  };
  return (
    <div
      ref={root}
      class={`duet-stage act-${at.act} ${closing ? 'is-up' : ''}`}
      tabIndex={-1}
      data-testid="duet-stage"
      data-act={at.act}
      data-beat={d.beat}
      data-hand={at.hand}
      onPointerDown={pointer('down')}
      onPointerMove={pointer('move')}
      onPointerUp={pointer('up')}
      onPointerCancel={pointer('up')}
    >
      <div class="duet-shade" aria-hidden="true" />
      {([0, 1] as const).map((i) => {
        // One's own hands need no name on them, and nobody does once it is up.
        if (closing || i === at.hand) return null;
        const h = d.hands[i];
        const color = h === null || h === -1 ? null : m.seats.value.find((s) => s.seat === h)?.color;
        return (
          <span
            key={i}
            class="duet-name"
            data-place={`hand-${i}`}
            style={color === null || color === undefined ? undefined : { '--seat': hex(color) }}
          >
            {nameOf(m, d, i)}
          </span>
        );
      })}
      {Act && !stopped && <Act session={session} at={at} d={d} count={count} closing={closing} />}
      <button type="button" class="let-go quiet" data-testid="duet-stop" onClick={() => duetLetGo(session)}>
        {at.done ? 'Back to it' : 'Let go'} <kbd>Esc</kbd>
      </button>
      {stopped && (
        <div class="duet-stopped">
          <p>The clock has stopped, and so has everybody.</p>
          <button type="button" class="primary" onClick={() => session.setSpeed(1)}>
            Carry on
          </button>
        </div>
      )}
    </div>
  );
}

/** Keeps the words and the names over whoever they belong to, as the camera moves. */
function usePlaces(session: Session, root: { current: HTMLElement | null }): void {
  useEffect(() => {
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const spots = root.current && stage.scene?.spots();
      const project = session.renderer?.project.bind(session.renderer);
      if (!spots || !project) return;
      for (const node of root.current!.querySelectorAll<HTMLElement>('[data-place]')) {
        const at = spots[node.dataset.place!];
        const p = at && project(...at);
        node.style.visibility = p ? 'visible' : 'hidden';
        if (!p) continue;
        const half = node.offsetWidth / 2 + 14;
        const x = Math.max(half, Math.min(innerWidth - half, p.x));
        // Under the top edge, and over whatever is along the foot.
        const y = Math.max(node.offsetHeight + 16, Math.min(innerHeight - 118, p.y));
        node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [session]);
}

// --- After -----------------------------------------------------------------------------------------------------

/** The plate, read up close: what is cut in it is in the valley, so this says only what is not. */
function Plate({ session, at }: { session: Session; at: DuetStageUi }) {
  const done = at.done!;
  const heaves = done.missed;
  return (
    <div
      class="duet-stage at-plate"
      data-testid="duet-plate"
      data-act={at.act}
      onPointerDown={() => duetLetGo(session)}
    >
      <p class="sr-only">
        {plateNames(done, session.mirror.seats.value)}, {plateDate(done.day)}
      </p>
      <p class="plate-foot">
        {heaves === 0
          ? 'Not a foot put wrong, and the town saw it.'
          : `It is not written anywhere how many tries it took. ${heaves === 1 ? 'One extra.' : `${heaves} extra.`}`}
      </p>
      <button type="button" class="primary" data-testid="duet-home" onClick={() => duetLetGo(session)}>
        Back to it
      </button>
    </div>
  );
}
