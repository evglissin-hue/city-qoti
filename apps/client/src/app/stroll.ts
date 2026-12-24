// Out on the evening walk, the session's side (docs/spec/23-two-at-the-table.md, 3). The sim says who is out;
// this puts this screen's eyes in the street while its own seat is, and brings them home again after, for
// whatever reason the walk was over. A page opened on a valley whose walk is still out is in the street at
// once. While it lasts the hands do other things: a drag or the arrow keys turn your head, a press notices
// what you are looking at, and Escape (or the key you went out by) goes home. Nothing is sent but that.
import { effect, signal } from '@preact/signals';
import { WALK } from '@qoti/content';
import { walkStep, type SeatId, type Sight, type Walk } from '@qoti/sim';
import { audio } from '../audio/api';
import { isTyping } from '../input/typing';
import type { Session } from './session';

/** The key that goes out for a walk, and home again. */
export const WALK_KEY = 'y';

/** What of the walk the interface shows. */
export interface StrollUi {
  /** What this seat is looking at that could be noticed: its place in `sights`, or -1. */
  looking: number;
  /** Where the pointer is on the canvas, or null while it is off it or has not moved for a while. */
  pointer: { x: number; y: number } | null;
}

/** Out on a walk on this page, or null at home. */
export const strollUi = signal<StrollUi | null>(null);

/** The walk that is out, if this seat is on it. */
export function myWalk(session: Session): Walk | null {
  const w = session.mirror.walk.value?.now ?? null;
  return w && w.stage !== 'way' && w.walkers.some((x) => x.seat === session.seat) ? w : null;
}

/** Sights a seat has noticed this evening. */
export function noticedTonight(session: Session, by: SeatId | -1): number {
  const v = session.mirror.walk.value;
  const day = v?.now?.day ?? -1;
  return v?.noticed.filter((n) => n.by === by && n.day === day).length ?? 0;
}

/** A sight has been noticed by somebody, tonight or before, and waits to be put right. */
export function isNoticed(session: Session, s: Pick<Sight, 'kind' | 'subject'>): boolean {
  const list = session.mirror.walk.value?.noticed ?? [];
  return list.some((n) => !n.done && n.kind === s.kind && n.subject === s.subject);
}

/** The sights near enough to the walk to be seen now, as indices into `w.sights`. */
export function sightsNear(w: Walk, tick: number): number[] {
  const step = walkStep(w, tick);
  const out: number[] = [];
  for (let i = 0; i < w.sights.length; i++) if (Math.abs(w.sights[i]!.at - step) <= WALK.notice) out.push(i);
  return out;
}

/** Radians a pixel of drag turns the head, and a second of an arrow key. */
const DRAG = 0.0042;
const KEY_TURN = 1.5;
/** A press that moves less than this many pixels is a press and not a look round. */
const CLICK_PX = 6;
/** How near the pointer, or the middle of the picture, has to be to a thing to be looking at it (picture heights). */
const LOOK_AT = 0.17;
const LOOK_AHEAD = 0.34;
/** Seconds after the pointer last moved before the middle of the picture is what is looked at. */
const POINTER_RESTS = 4;

class StrollHost {
  private off: (() => void)[] = [];
  private listeners: (() => void)[] = [];
  private raf = 0;
  private last = 0;
  private drag: { x: number; y: number; id: number; moved: number } | null = null;
  private readonly keys = new Set<string>();
  private pointerAt = -Infinity;
  /** Things noticed as last looked at, -1 before the first look. */
  private heard = -1;

  constructor(private readonly session: Session) {
    this.off.push(
      effect(() => {
        const out = myWalk(session) !== null;
        if (out) this.goOut();
        else this.comeHome();
      }),
      // A tag hung on something, by whoever's hand: a small paper sound.
      effect(() => {
        const n = session.mirror.walk.value?.noticed.length ?? 0;
        if (n > this.heard && this.heard >= 0 && this.out) audio().cue('card-down');
        this.heard = n;
      }),
    );
  }

  get out(): boolean {
    return strollUi.peek() !== null;
  }

  private goOut(): void {
    if (this.out) return;
    const s = this.session;
    strollUi.value = { looking: -1, pointer: null };
    // Whatever was open is put down: one goes out with a lantern, not with a ledger.
    s.ui.panel.value = null;
    s.ui.selection.value = null;
    s.ui.customize.value = null;
    s.ui.following.value = null;
    s.ui.photo.value = false;
    s.tools?.select('inspect');
    s.renderer?.setSignsQuiet('stroll', true);
    s.renderer?.stroll(s.seat);
    audio().duck(true, 'walk');
    this.listen();
  }

  private comeHome(): void {
    if (!this.out) return;
    strollUi.value = null;
    this.unlisten();
    audio().duck(false, 'walk');
    this.session.renderer?.setSignsQuiet('stroll', false);
    this.session.renderer?.stroll(null);
  }

  private listen(): void {
    const canvas = this.session.renderer?.canvas;
    if (!canvas) return;
    const on = <K extends keyof WindowEventMap>(
      type: K,
      fn: (e: WindowEventMap[K]) => void,
      target: Window | HTMLElement = window,
    ): void => {
      target.addEventListener(type, fn as EventListener, { capture: true });
      this.listeners.push(() => target.removeEventListener(type, fn as EventListener, { capture: true }));
    };
    on(
      'pointerdown',
      (e) => {
        if (e.target !== canvas) return;
        e.stopImmediatePropagation();
        this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 };
        canvas.setPointerCapture?.(e.pointerId);
      },
      window,
    );
    on('pointermove', (e) => {
      if (e.target !== canvas) return;
      e.stopImmediatePropagation();
      this.pointerAt = performance.now();
      const r = canvas.getBoundingClientRect();
      const ui = strollUi.peek();
      if (ui) strollUi.value = { ...ui, pointer: { x: e.clientX - r.left, y: e.clientY - r.top } };
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      d.moved += Math.abs(dx) + Math.abs(dy);
      if (d.moved > CLICK_PX) this.session.renderer?.strollLook(dx * DRAG, dy * DRAG * 0.7, true);
    });
    on('pointerup', (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      e.stopImmediatePropagation();
      this.drag = null;
      this.session.renderer?.strollRelease();
      if (d.moved <= CLICK_PX) this.notice();
    });
    on('wheel', (e) => e.target === canvas && e.stopImmediatePropagation());
    on('keydown', (e) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === WALK_KEY) {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (!e.repeat) this.leave();
      } else if (k === 'e' || k === 'enter') {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (!e.repeat) this.notice();
      } else if (TURNS.has(k)) {
        e.stopImmediatePropagation();
        e.preventDefault();
        this.keys.add(k);
      } else if (k !== ' ' && k !== 'f8' && k !== '?' && k !== 'v') {
        // The rest of the keyboard is for people at a table.
        e.stopImmediatePropagation();
      }
    });
    on('keyup', (e) => {
      if (this.keys.delete(e.key.toLowerCase()) && this.keys.size === 0)
        this.session.renderer?.strollRelease();
    });
    on('blur', () => this.keys.clear());
    this.last = performance.now();
    const frame = (now: number): void => {
      this.raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.turnHead(dt);
      this.look(now);
    };
    this.raf = requestAnimationFrame(frame);
  }

  private unlisten(): void {
    cancelAnimationFrame(this.raf);
    for (const fn of this.listeners.splice(0)) fn();
    this.drag = null;
    this.keys.clear();
  }

  private turnHead(dt: number): void {
    if (this.keys.size === 0) return;
    const has = (...k: string[]): boolean => k.some((x) => this.keys.has(x));
    const yaw = (has('arrowleft', 'a') ? 1 : 0) - (has('arrowright', 'd') ? 1 : 0);
    const pitch = (has('arrowup', 'w') ? 1 : 0) - (has('arrowdown', 's') ? 1 : 0);
    this.session.renderer?.strollLook(yaw * KEY_TURN * dt, pitch * KEY_TURN * 0.5 * dt, true);
  }

  /** What is looked at: the nearest thing to the pointer, or to the middle of the picture. */
  private look(now: number): void {
    const s = this.session;
    const r = s.renderer;
    const w = myWalk(s);
    const ui = strollUi.peek();
    if (!r || !w || !ui) return;
    let looking = -1;
    if (r.strolling > 0.9) {
      const rect = r.canvas;
      const pointed = ui.pointer !== null && now - this.pointerAt < POINTER_RESTS * 1000;
      const cx = pointed ? ui.pointer!.x : rect.clientWidth / 2;
      const cy = pointed ? ui.pointer!.y : rect.clientHeight * 0.52;
      let near = rect.clientHeight * (pointed ? LOOK_AT : LOOK_AHEAD);
      for (const i of sightsNear(w, r.strollScene.tick)) {
        const p = r.strollScene.sightOnScreen(w.sights[i]!, r);
        if (!p || !r.strollScene.canSee(w.sights[i]!)) continue;
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d >= near || isNoticed(s, w.sights[i]!)) continue;
        near = d;
        looking = i;
      }
    }
    if (looking === ui.looking) return;
    strollUi.value = { ...ui, looking };
    r.strollLooked(looking);
  }

  /** Notices what is looked at, if there is anything. */
  notice(): void {
    const s = this.session;
    const w = myWalk(s);
    const sight = w?.sights[strollUi.peek()?.looking ?? -1];
    if (!w || !sight || noticedTonight(s, s.seat) >= WALK.each) return;
    s.submit({ t: 'walk.notice', kind: sight.kind, tile: sight.tile });
  }

  leave(): void {
    if (myWalk(this.session)) this.session.submit({ t: 'walk.leave' });
  }

  dispose(): void {
    for (const fn of this.off.splice(0)) fn();
    this.comeHome();
  }
}

const TURNS: ReadonlySet<string> = new Set([
  'arrowleft',
  'arrowright',
  'arrowup',
  'arrowdown',
  'a',
  'd',
  'w',
  's',
]);

const hosts = new WeakMap<Session, StrollHost>();

/** Minds the walk for a session, from the moment there is a valley to walk in; the return value stops it. */
export function startStroll(session: Session): () => void {
  const host = new StrollHost(session);
  hosts.set(session, host);
  return () => {
    host.dispose();
    hosts.delete(session);
  };
}

export function noticeNow(session: Session): void {
  hosts.get(session)?.notice();
}

export function goHome(session: Session): void {
  hosts.get(session)?.leave();
}
