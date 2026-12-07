// P7F: walk with a villager (docs/build/cycle-p7f-evening-walk.md), the session's side. Starting a
// walk keeps the player's view, marks the villager followed (so a tea break waits, as it does for a
// follow) and asks the renderer to walk with them; a few times a second it looks for a friend met or
// someone sharing their place (the hand over), and once they have been indoors a moment, someone
// else who is out (the offer). Any input on the valley (a press, a wheel, a pinch, a key) puts the
// player's view back before it acts, as a tea break does; the interface's own buttons do not. Each
// seat's walk is its own: it reads the Mirror, moves this seat's camera and sends nothing.
import { AGENT_STRIDE, AgentField, MAP_SIZE } from '@qoti/sim';
import { signal } from '@preact/signals';
import type { CameraView } from '../input/camera';
import { DOOR_WAIT, handOverCandidates, someoneElse, type OutdoorFolk, type WalkPhase } from '../input/walk';
import type { Session } from './session';

/** What the walk shows the player: who, where they are in it, who to hand over to, who is offered. */
export interface WalkUi {
  id: number;
  phase: WalkPhase;
  /** Friends met or folk sharing their place, friends first (at most two). */
  handOver: number[];
  /** Once they have stayed in DOOR_WAIT seconds: a grown-up out of doors nearby, or null. */
  offer: number | null;
}

/** The walk under way on this page, or null. */
export const walkUi = signal<WalkUi | null>(null);

const CHECK_MS = 250;
/** Friends are asked of the worker again after this long (a friendship can grow mid-walk). */
const FRIENDS_MS = 20_000;
const INPUTS = ['pointerdown', 'wheel', 'touchstart', 'gesturestart'] as const;

function isTyping(e: Event): boolean {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}

class WalkHost {
  private saved: CameraView | null = null;
  private friends = new Set<number>();
  private friendsAt = -Infinity;
  private friendsOf = -1;
  private interval: ReturnType<typeof setInterval> | 0 = 0;
  private readonly cleanup: (() => void)[] = [];

  constructor(private readonly session: Session) {}

  get active(): boolean {
    return walkUi.value !== null;
  }

  /** Starts walking with `id` (or hands over to them when a walk is under way). */
  start(id: number): void {
    const r = this.session.renderer;
    if (!r || !this.session.mirror.residents.has(id)) return;
    if (!this.saved) this.saved = r.rig.saveView();
    // Indoors when the walk begins: wait at their home's door until they come out.
    const home = this.session.mirror.buildings.get(this.session.mirror.residents.get(id)!.homeId);
    r.walkWith(id, home ? { x: home.x, z: home.z } : null);
    this.session.ui.following.value = id;
    walkUi.value = { id, phase: 'walk', handOver: [], offer: null };
    this.listen();
    this.check();
  }

  /** Walks on with someone else (a hand over or the offer): the camera glides to them. */
  handOver(id: number): void {
    if (!this.active) return;
    this.start(id);
    // The card follows the walk when one was open on the villager left behind.
    const sel = this.session.ui.selection.value;
    if (sel && sel.kind === 'resident') this.session.ui.selection.value = { kind: 'resident', id };
  }

  /** Ends the walk; `restore` puts the player's view back exactly. */
  stop(restore = true): void {
    const r = this.session.renderer;
    const saved = this.saved;
    this.saved = null;
    walkUi.value = null;
    this.unlisten();
    if (this.session.ui.following.value !== null && r?.walking) this.session.ui.following.value = null;
    if (!r) return;
    r.walkWith(null);
    if (restore && saved) r.rig.restoreView(saved);
  }

  private listen(): void {
    if (this.interval) return;
    const canvas = this.session.renderer?.canvas;
    const onInput = (e: Event) => {
      if (!this.active) return;
      if (e.type === 'keydown') {
        if (isTyping(e)) return;
      } else if (!canvas || e.target !== canvas) return;
      this.stop(true);
    };
    for (const type of [...INPUTS, 'keydown'] as const) {
      addEventListener(type, onInput, { capture: true, passive: true });
      this.cleanup.push(() => removeEventListener(type, onInput, { capture: true }));
    }
    this.interval = setInterval(() => this.check(), CHECK_MS);
  }

  private unlisten(): void {
    if (this.interval) clearInterval(this.interval);
    this.interval = 0;
    for (const fn of this.cleanup) fn();
    this.cleanup.length = 0;
  }

  /** The folk out of doors, from the latest agent frame. */
  private outdoors(): OutdoorFolk[] {
    const L = this.session.mirror.agents.latest;
    const out: OutdoorFolk[] = [];
    for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE)
      out.push({ id: L[o + AgentField.id]!, x: L[o + AgentField.x]!, z: L[o + AgentField.z]! });
    return out;
  }

  private refreshFriends(id: number): void {
    const now = performance.now();
    if (this.friendsOf === id && now - this.friendsAt < FRIENDS_MS) return;
    this.friendsOf = id;
    this.friendsAt = now;
    void this.session.inspect('resident', id).then((d) => {
      if (this.friendsOf !== id || !d || !('friends' in d)) return;
      this.friends = new Set(d.friends.map((f) => f.id));
    });
  }

  /** Minds the walk: the hand over, the offer, and the end when the villager or the view is gone. */
  check(): void {
    const ui = walkUi.value;
    if (!ui) return;
    const r = this.session.renderer;
    if (!r || !r.canvas.isConnected) {
      this.stop(false);
      return;
    }
    const w = r.walking;
    if (!w) {
      // The villager left the valley, or a follow took over: the player's view comes back.
      this.stop(true);
      return;
    }
    this.refreshFriends(w.id);
    const m = this.session.mirror;
    const folk = this.outdoors();
    const placeOf = (x: number, z: number) => {
      const tx = Math.floor(x);
      const tz = Math.floor(z);
      if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) return undefined;
      return m.placeAt(tz * MAP_SIZE + tx)?.id;
    };
    const handOver =
      w.phase !== 'door' && w.at
        ? handOverCandidates({ id: w.id, ...w.at }, folk, this.friends, placeOf, w.phase === 'linger')
        : [];
    const grown = (id: number) => {
      const s = m.residents.get(id)?.stage;
      return s === 'adult' || s === 'elder';
    };
    const offer =
      w.phase === 'door' && w.inPhase >= DOOR_WAIT && w.at ? someoneElse(w.at, w.id, folk, grown) : null;
    if (
      ui.id !== w.id ||
      ui.phase !== w.phase ||
      ui.offer !== offer ||
      ui.handOver.length !== handOver.length ||
      ui.handOver.some((h, i) => h !== handOver[i])
    )
      walkUi.value = { id: w.id, phase: w.phase, handOver, offer };
  }
}

const hosts = new WeakMap<Session, WalkHost>();

function hostOf(session: Session): WalkHost {
  let h = hosts.get(session);
  if (!h) {
    h = new WalkHost(session);
    hosts.set(session, h);
    // `?debug` (read here, not at import: the panel registry loads this file outside a page too).
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'))
      installDebug(session, h);
  }
  return h;
}

/** Walk with a villager (the resident card's "Walk with them"); a second press on the same one stops. */
export function toggleWalk(session: Session, id: number): void {
  const h = hostOf(session);
  if (walkUi.value?.id === id) h.stop(true);
  else h.start(id);
}

/** Hands the walk over to `id` (the chip), gliding to them. */
export function handOverWalk(session: Session, id: number): void {
  hostOf(session).handOver(id);
}

/** Minds the walk now (its own timer does, a few times a second): the hand over and the offer. */
export function checkWalk(session: Session): void {
  hosts.get(session)?.check();
}

/** Ends any walk; `restore` puts the player's view back (a follow taking over keeps the view). */
export function stopWalk(session: Session, restore = true): void {
  hosts.get(session)?.stop(restore);
}

/** `window.__qotiWalk` (with `?debug`), for specs and the console. */
function installDebug(session: Session, h: WalkHost): void {
  (window as unknown as { __qotiWalk?: unknown }).__qotiWalk = {
    state: () => walkUi.value,
    start: (id: number) => h.start(id),
    stop: () => h.stop(true),
    handOver: (id: number) => h.handOver(id),
    check: () => h.check(),
    walking: () => session.renderer?.walking ?? null,
  };
}
