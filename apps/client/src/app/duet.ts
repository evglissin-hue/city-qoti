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
import { inLeaf, lampsNear } from '../render/duets/canopies';
import { duetClock } from '../render/duets/clock';
import { forget, mine } from '../render/duets/mine';
import type { StageNews } from '../render/duets/scene';
import { clearShot } from '../render/duets/ground';
import { onStage, stage } from '../render/duets/stage';
import { markSpot } from '../render/layers/duetMarks';
import { plateAt, plateShots } from '../render/duets/seeOff';
import type { StageShot } from '../input/camera';
import { HANDS } from './duetHands';
import type { Hands } from './duetHands/types';
import type { Session } from './session';
import { myWalk } from './stroll';
import { mindTower } from './towerTune';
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

/**
 * Seconds from the sim's word that it is done to the plate, and how long the plate is read before it goes
 * home by itself: together less than an act lingers on the stage (`LINGERS`), which is what ends it.
 */
const LOOK_FIRST = 0.9;
const READ_FOR = 15;

class DuetHost {
  private readonly cleanup: (() => void)[] = [];
  private readonly keys: (() => void)[] = [];
  private hands: Hands | null = null;
  private doneFor = 0;
  private seen = 0;

  constructor(private readonly session: Session) {
    this.seen = session.mirror.duets.value?.done.length ?? 0;
    this.cleanup.push(session.mirror.duets.subscribe((v) => this.look(v)));
    this.cleanup.push(onStage((news, dt) => this.step(news, dt)));
    this.cleanup.push(mindTower(session.mirror));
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
    this.hands?.dispose?.();
    this.hands = this.handsOf(d.act);
    this.listen();
    s.renderer?.setSignsQuiet('duet', true);
    audio().duck(true, 'card');
  }

  /** Back to the valley, and to the view this seat had. */
  leave(): void {
    if (!duetStage.value) return;
    duetStage.value = null;
    this.leftAt = Date.now();
    this.hands?.dispose?.();
    this.hands = null;
    forget();
    this.unlisten();
    this.session.renderer?.rig.stage(null);
    this.session.renderer?.setSignsQuiet('duet', false);
    audio().duck(false, 'card');
  }

  /** The act's own hands, and what they can reach of this. */
  private handsOf(act: string): Hands | null {
    const { session } = this;
    const duet = (): Duet | null => {
      const d = session.mirror.duets.value?.now;
      return d && duetStage.value?.phase === 'on' && d.count >= 0 && d.beat < d.beats ? d : null;
    };
    return (
      HANDS[act]?.({
        session,
        get hand() {
          return duetStage.value?.hand ?? 0;
        },
        duet,
        scene: () => stage.scene,
        count: () => duetClock.read(session.mirror, performance.now()),
        send: (n, at) => {
          if (duet())
            session.submit({ t: 'duet.act', n, ...(at !== undefined && { at: Math.round(at) }) }, false);
        },
      }) ?? null
    );
  }

  /** The pointer over the stage, and a button of the act's own on it. */
  pointer(what: 'down' | 'move' | 'up', x: number, y: number, touch: boolean): void {
    this.hands?.pointer?.(what, x, y, touch);
  }

  press(n: number): void {
    this.hands?.press?.(n);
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
    this.hands?.step?.(dt);
    for (const n of news) this.hands?.hear(n);
  }

  private shot(at: DuetStageUi): StageShot | null {
    const { mirror } = this.session;
    if (at.phase === 'plate' && at.done?.plaque) {
      const p = plateAt(mirror, at.done.plaque, at.act);
      if (p) return this.clear(plateShots(p), [p.at[0], p.at[1] + 0.12, p.at[2]]);
    }
    const { scene, duet } = stage;
    if (!scene || !duet) return null;
    const shot = scene.shot(duet, at.hand);
    const over = scene.over?.(at.hand);
    return over ? this.clear([shot, ...over.or], over.from) : shot;
  }

  /** The likeliest of a few shots, brought in from whatever is in the way of it. */
  private clear(shots: readonly StageShot[], from: readonly [number, number, number]): StageShot {
    const { mirror, renderer } = this.session;
    const roof = renderer?.rig.obstacleTop;
    return clearShot(shots, from, {
      blocks: (x, y, z) => {
        const top = roof?.(Math.floor(x), Math.floor(z)) ?? null;
        return (top !== null && top > y) || inLeaf(mirror, x, z, y - from[1] + 0.45);
      },
      posts: lampsNear(mirror, from[0], from[2], 3),
    });
  }

  /** The keys are the act's while the stage is this seat's: nothing else in the valley hears one. */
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
      } else this.hands?.key?.(e, true);
    };
    const up = (e: KeyboardEvent): void => {
      if (isTyping(e)) return;
      e.stopPropagation();
      this.hands?.key?.(e, false);
    };
    addEventListener('keydown', down, { capture: true });
    addEventListener('keyup', up, { capture: true });
    this.keys.push(() => {
      removeEventListener('keydown', down, { capture: true });
      removeEventListener('keyup', up, { capture: true });
    });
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

/** The pointer over the stage of an act, in the window's pixels. */
export function duetPointer(
  session: Session,
  what: 'down' | 'move' | 'up',
  x: number,
  y: number,
  touch = false,
): void {
  hosts.get(session)?.pointer(what, x, y, touch);
}

/** A button of the act's own on the stage. */
export function duetPress(session: Session, n = 1): void {
  hosts.get(session)?.press(n);
}

export function duetLetGo(session: Session): void {
  hosts.get(session)?.letGo();
}

/** Takes hold of a waiting act; `helped` asks somebody from the town to take the other end. */
export function takeHold(session: Session, act: string, helped: boolean): void {
  session.submit(helped ? { t: 'duet.begin', act, helper: true } : { t: 'duet.begin', act }, false);
}

/** Takes the other end. Nobody holds a rope and a lantern: whoever is out on the evening walk goes home first. */
export function takeOther(session: Session): void {
  if (myWalk(session)) session.submit({ t: 'walk.leave' }, false);
  session.submit({ t: 'duet.join' }, false);
}

/** Where the mark of a waiting act stands. */
export function duetSpot(session: Session, act: string | undefined): { x: number; z: number } | null {
  const row = session.mirror.duets.value?.ready.find((r) => r[0] === act);
  return row ? markSpot(session.mirror, row) : null;
}

/** Opens the tag of a waiting act; the tag brings its spot into view. */
export function readTag(session: Session, act: string): void {
  const row = session.mirror.duets.value?.ready.find((r) => r[0] === act);
  if (!row || !duetById.has(act)) return;
  duetTag.value = act;
}
