// What the beasts are drawn from, made before it is wanted. A near make takes tens of milliseconds (packages/art/src/making.ts), so
// nobody waits for one: whoever would draw it asks here whether it is there (`has`), draws what it has if not, and it is
// made in the moments the machine has to spare, a few milliseconds of one, one thing at a time.
//
// What somebody has asked for comes first, and may start as soon as there is a picture on the screen. The rest is what the
// layers say they will want (`coming`): the near makes of the kinds this valley has. That waits until the town has stood
// on the screen for a moment and nothing of it is still being built, and only happens where somebody is playing.
import type { Making } from '@qoti/art';

/** Something a layer will want before long. */
export interface Coming {
  making: Making;
  /** Once it is made: puts it where it will be drawn from, so the graphics card has it too. */
  ready?: () => void;
}

/**
 * The most of a frame that is taken, as a share of what it lasts: for what somebody is waiting to draw, and for what is only
 * coming. At sixty frames a second that is six milliseconds and four; on a machine that is slow anyway, more, or it would never be done.
 */
export const SHARE = { wanted: 0.4, coming: 0.25 } as const;
/** And what a frame is reckoned to last, at least and at most (milliseconds). */
const FRAME = [15, 120] as const;
/** The town has stood still on the screen for this long before anything is made for later, or has been there for so long. */
export const SETTLED_MS = 1200;
export const LONG_ENOUGH_MS = 12_000;
/** How often the layers are asked what is coming. */
const ASK_MS = 1500;
/** An idle moment is waited for this long (milliseconds), then it is done all the same. */
const PATIENCE = 100;

/** What there is left of the moment, as `requestIdleCallback` has it. */
export interface Moment {
  timeRemaining(): number;
  readonly didTimeout: boolean;
}
type Idle = (work: (m: Moment) => void) => void;

/** A moment between two frames: the browser's own, or, where it has none (Safari), right after this one. */
const spare: Idle = (work) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(work, { timeout: PATIENCE });
  else setTimeout(() => work({ timeRemaining: () => 0, didTimeout: true }), 0);
};

export class Ahead {
  /** Asked for by somebody who would have drawn it, in the order they asked. */
  private readonly wanted: Making[] = [];
  private coming: Coming[] = [];
  private askedAt = -Infinity;
  private waiting = false;
  private firstAt: number | null = null;
  private stillSince = 0;
  private built = -1;
  private last: number | null = null;
  /** How long a frame lasts just now (milliseconds, eased). */
  private lasts = FRAME[0] as number;
  /** Milliseconds spent so far, the longest moment taken, and how many things were made (debug and measuring). */
  readonly spent = { ms: 0, longest: 0, made: 0 };

  constructor(
    private readonly clock: () => number = () => performance.now(),
    private readonly idle: Idle = spare,
  ) {}

  /** Whether a thing is there to be drawn. If it is not, it is made next. */
  has(m: Making): boolean {
    if (m.ready) return true;
    if (!this.wanted.includes(m)) this.wanted.push(m);
    return false;
  }

  /** What is still to be made, as far as anybody has said. */
  get left(): number {
    return this.wanted.length + this.coming.length;
  }

  /**
   * Once a frame, after it is drawn. `built` changes while the town is still being put on the screen; `list` is what the
   * layers will want (asked now and then), or null where nothing is to be made for later (the title's picture).
   */
  frame(built: number, list: (() => Iterable<Coming>) | null): void {
    const now = this.clock();
    this.firstAt ??= now;
    if (this.last !== null)
      this.lasts += (Math.min(FRAME[1], Math.max(FRAME[0], now - this.last)) - this.lasts) * 0.2;
    this.last = now;
    if (built !== this.built) {
      this.built = built;
      this.stillSince = now;
    }
    const settled = now - this.stillSince >= SETTLED_MS || now - this.firstAt >= LONG_ENOUGH_MS;
    if (list && settled && now - this.askedAt >= ASK_MS && this.coming.length === 0) {
      this.askedAt = now;
      this.coming = [...list()].filter((c) => !c.making.ready);
    }
    if (this.waiting || this.left === 0) return;
    this.waiting = true;
    this.idle((m) => {
      this.waiting = false;
      this.work(m);
    });
  }

  /** Takes the thing in hand as far as the moment allows. */
  private work(m: Moment): void {
    const start = this.clock();
    const most = this.lasts * (this.wanted.length ? SHARE.wanted : SHARE.coming);
    const take = m.didTimeout ? most : Math.min(most, m.timeRemaining());
    let spent = 0;
    while (this.left > 0 && spent < take) {
      if (this.wanted.length) {
        if (this.wanted[0]!.step()) {
          this.wanted.shift();
          this.spent.made++;
        }
      } else if (this.coming[0]!.making.step()) {
        this.spent.made++;
        this.coming.shift()!.ready?.();
      }
      spent = this.clock() - start;
    }
    this.spent.ms += spent;
    this.spent.longest = Math.max(this.spent.longest, spent);
  }

  /** Makes all there is to make now (pictures and tests that will not wait). */
  finish(list: Iterable<Coming> = []): void {
    for (const m of this.wanted.splice(0)) m.get();
    for (const c of [...this.coming.splice(0), ...list]) {
      c.making.get();
      c.ready?.();
    }
  }
}
