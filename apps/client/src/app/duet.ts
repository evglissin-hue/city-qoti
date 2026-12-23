// The session's side of something that takes two (docs/spec/23-two-at-the-table.md, 8). While this seat has a
// hand on one and the other hand is there too, the interface steps back, the camera comes down behind this
// seat's own shoulder, and the keys and the pointer are the rope: what a hand does shows on this screen the
// instant it is done, and goes to the sim stamped with the count this screen stood at. When it is over it
// stays to look at what they did, reads the plate, and gives the player's own view back where it was.
import { signal } from '@preact/signals';
import { duetById } from '@qoti/content';
import type { Duet, DuetDone, DuetsView, SeatId } from '@qoti/sim';
import { audio } from '../audio/api';
import { isTyping } from '../input/typing';
import { duetClock } from '../render/duets/clock';
import { callFrom, FRAME_DATA, frameShot, frameUpShot } from '../render/duets/frameScene';
import { forget, mine } from '../render/duets/mine';
import { onStage, stage, type StageNews } from '../render/duets/stage';
import { plateAt } from '../render/layers/duetMarks';
import type { StageShot } from '../input/camera';
import type { Session } from './session';
import { stopWalk } from './walk';

/** What the interface shows of the act this seat has a hand on. */
export interface DuetStageUi {
  act: string;
  /** This seat's hand: 0 the first, 1 the other. */
  hand: 0 | 1;
  /** Hands on; standing back from it; reading the plate. */
  phase: 'on' | 'up' | 'plate';
  /** Once it is done: its row. */
  done: DuetDone | null;
}

/** The act on this screen's stage, or null while the valley is as it always is. */
export const duetStage = signal<DuetStageUi | null>(null);
/** The act whose tag this seat is reading (a click on the rope, the card's line), or null. */
export const duetTag = signal<string | null>(null);

/** Which hand a seat has on an act, or null. */
export function handOf(d: Duet | null | undefined, seat: SeatId): 0 | 1 | null {
  return !d ? null : d.hands[0] === seat ? 0 : d.hands[1] === seat ? 1 : null;
}

/** Seconds from the sim's word that it is done to the plate, and how long the plate is read before it goes home. */
const LOOK_FIRST = 0.9;
const READ_FOR = 14;

class DuetHost {
  private readonly cleanup: (() => void)[] = [];
  private readonly keys: (() => void)[] = [];
  private doneFor = 0;
  private seen = 0;

  constructor(private readonly session: Session) {
    this.seen = session.mirror.duets.value?.done.length ?? 0;
    this.cleanup.push(session.mirror.duets.subscribe((v) => this.look(v)));
    this.cleanup.push(onStage((news, dt) => this.step(news, dt)));
    // Whoever put it down, the town says so: a hand that has just been left holding a rope hears it at once.
    this.cleanup.push(
      session.mirror.onChange((c) => {
        for (const n of c.notices)
          if (n.kind === 'duet' && this.leftAt + 1500 > Date.now()) session.toast(n.text);
      }),
    );
  }

  private leftAt = 0;

  /** The Mirror's word on the acts has changed. */
  private look(v: DuetsView | null): void {
    const { seat } = this.session;
    const hand = handOf(v?.now, seat);
    const at = duetStage.value;
    if (v?.now && v.now.count >= 0 && hand !== null) {
      duetTag.value = null;
      if (!at || at.act !== v.now.act || at.phase === 'plate') this.enter(v.now, hand);
      else if (at.hand !== hand) {
        mine.hand = hand;
        duetStage.value = { ...at, hand };
      }
    } else if (at && at.phase !== 'plate' && !v?.now) {
      const row = v && v.done.length > this.seen ? v.done[v.done.length - 1] : undefined;
      if (row?.act === at.act) {
        this.doneFor = 0;
        duetStage.value = { ...at, phase: 'up', done: row };
      } else this.leave();
    }
    this.seen = v?.done.length ?? 0;
  }

  private enter(d: Duet, hand: 0 | 1): void {
    const s = this.session;
    const { ui } = s;
    ui.panel.value = null;
    ui.selection.value = null;
    ui.customize.value = null;
    ui.emoteOpen.value = false;
    s.tools?.select('inspect');
    stopWalk(s, false);
    if (ui.following.value !== null) {
      ui.following.value = null;
      s.render?.follow?.(null);
    }
    mine.hand = hand;
    mine.did = null;
    this.doneFor = 0;
    duetStage.value = { act: d.act, hand, phase: 'on', done: null };
    this.listen();
    audio().duck(true, 'card');
  }

  /** Back to the valley, and to the view this seat had. */
  leave(): void {
    if (!duetStage.value) return;
    duetStage.value = null;
    this.leftAt = Date.now();
    forget();
    this.unlisten();
    this.session.renderer?.rig.stage(null);
    audio().duck(false, 'card');
  }

  /** This seat's own hand: a pull, on the count this screen stands at. */
  act(value = 1): void {
    const d = this.session.mirror.duets.value?.now;
    const at = duetStage.value;
    if (!d || !at || at.phase !== 'on' || d.beat >= d.beats || d.call < 0) return;
    const made = d.data[FRAME_DATA.made]!;
    const count = duetClock.read(this.session.mirror, performance.now());
    // One pull a call, and none before there is one to answer.
    if (mine.did?.call === made || d.said[at.hand] || count < callFrom(d) + 1) return;
    mine.did = { call: made, at: count, value };
    this.session.submit({ t: 'duet.act', n: value, at: Math.round(count) }, false);
  }

  /** Lets go, or, once it is done, goes home. */
  letGo(): void {
    const at = duetStage.value;
    if (!at) return;
    if (at.done) return this.leave();
    this.session.submit({ t: 'duet.stop' }, false);
  }

  /** Once a drawn frame while an act is on the stage: the sounds of what happened, and the camera. */
  private step(news: readonly StageNews[], dt: number): void {
    const at = duetStage.value;
    const rig = this.session.renderer?.rig;
    if (!at || !rig) return;
    if (at.done) {
      this.doneFor += dt;
      if (at.phase === 'up' && this.doneFor > LOOK_FIRST) duetStage.value = { ...at, phase: 'plate' };
      if (this.doneFor > LOOK_FIRST + READ_FOR) return this.leave();
    }
    const shot = this.shot(at);
    if (shot) rig.stage(shot);
    for (const n of news)
      if (n === 'rise' || n === 'true') rig.jolt(0.012);
      else if (n === 'slip') rig.jolt(0.03);
      else if (n === 'up') rig.jolt(0.05);
  }

  private shot(at: DuetStageUi): StageShot | null {
    if (at.phase === 'plate' && at.done?.plaque) {
      const p = plateAt(this.session.mirror, at.done.plaque, at.act);
      if (p)
        return {
          eye: [p.at[0] + p.out[0] * 1.2, p.at[1] + 0.42, p.at[2] + p.out[1] * 1.2],
          look: [p.at[0], p.at[1] - 0.01, p.at[2]],
          ease: 0.9,
        };
    }
    const f = stage.frame;
    if (!f) return null;
    return f.motion.up > 0.9 ? frameUpShot(f.layout, at.hand) : frameShot(f.layout, at.hand, f.motion.beat);
  }

  /** The keys are the rope's while the stage is this seat's: nothing else in the valley hears one. */
  private listen(): void {
    if (this.keys.length) return;
    const down = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e) || /^F\d/.test(e.key)) return;
      e.stopPropagation();
      if (e.key === 'Tab') return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.key === 'Escape') this.letGo();
      else if (duetStage.value?.done) {
        if (e.key === ' ' || e.key === 'Enter') this.leave();
      } else if (e.key === ' ' || e.key === 'Enter' || e.key.length === 1 || e.key.startsWith('Arrow'))
        this.act();
    };
    addEventListener('keydown', down, { capture: true });
    this.keys.push(() => removeEventListener('keydown', down, { capture: true }));
  }

  private unlisten(): void {
    for (const fn of this.keys) fn();
    this.keys.length = 0;
  }

  dispose(): void {
    this.leave();
    for (const fn of this.cleanup) fn();
  }
}

const hosts = new WeakMap<Session, DuetHost>();

/** Minds the things that take two for a session, from its first frame. */
export function startDuets(session: Session): void {
  if (!hosts.has(session)) hosts.set(session, new DuetHost(session));
}

/** This seat's hand does what the act asks of it (the pull of a rope). */
export function duetAct(session: Session, value = 1): void {
  hosts.get(session)?.act(value);
}

export function duetLetGo(session: Session): void {
  hosts.get(session)?.letGo();
}

/** Takes hold of a waiting act; `helped` asks somebody from the town to take the other end. */
export function takeHold(session: Session, act: string, helped: boolean): void {
  session.submit(helped ? { t: 'duet.begin', act, helper: true } : { t: 'duet.begin', act }, false);
}

export function takeOther(session: Session): void {
  session.submit({ t: 'duet.join' }, false);
}

/** Opens the tag of a waiting act, and brings its spot into view. */
export function readTag(session: Session, act: string): void {
  const row = session.mirror.duets.value?.ready.find((r) => r[0] === act);
  if (!row || !duetById.has(act)) return;
  duetTag.value = act;
}
