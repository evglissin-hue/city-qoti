/** The room sends a turn every 100 ms; this long without a frame means the socket is gone (sleep, lost wifi). */
export const SILENCE_MS = 5000;
/** How often the watchdog looks. */
export const TICK_MS = 1000;
/** The most that one gap between the watchdog's looks counts toward a silence. */
const MAX_GAP_MS = 2 * TICK_MS;

/**
 * A socket's silence, as the watchdog hears it. Between two looks it counts the time it could have
 * heard a frame, and a gap over two seconds counts as two: in a longer one the page itself was
 * frozen (a long task held the main thread, or the machine slept), and the frames that came
 * meanwhile wait unread behind the freeze. Counted whole, a page frozen for over 5 s (making a second
 * WebGL context beside a partner's page on a shared software GPU took 20) dropped a live socket, and
 * with it the command the player sent next. A socket that is really gone is still replaced: a few
 * seconds after a sleep, and on a page that is slow all along, a little later than on a quick one.
 */
export class SilenceClock {
  /** The silence heard since the last frame, in ms. */
  private heard = 0;
  /** The last look, or the last frame if it came after. */
  private last: number;
  private lastFrame: number;

  constructor(now: number) {
    this.last = now;
    this.lastFrame = now;
  }

  /** A frame arrived, or a socket opened. */
  frame(now: number): void {
    this.heard = 0;
    this.last = now;
    this.lastFrame = now;
  }

  /** The watchdog's look, once a tick: whether the socket has been silent too long. */
  tick(now: number): boolean {
    // A clock set back counts nothing.
    this.heard += Math.max(0, Math.min(now - this.last, MAX_GAP_MS));
    this.last = now;
    return this.heard > SILENCE_MS;
  }

  /** A look outside the ticks (the tab came back into view): whether no frame came for too long. */
  silent(now: number): boolean {
    return now - this.lastFrame > SILENCE_MS;
  }
}
