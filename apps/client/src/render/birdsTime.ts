// The time the birds keep. A bird in the air stays in the air whatever becomes of the clock: a pause, the slow dusk
// and an evening walk all stop or slow the town's hours, and a swallow has never heard of them.
//
// Two times, then. `air` is seconds on the wall's clock, for whatever goes round and round (a swallow's loops, a
// kestrel's hang, a stork's circle): nearly the same at both seats, and never quicker than a bird. `tick` is the
// game's, smoothed, for whatever happens by the hour (geese crossing, rooks going home, an owl off its gable): it goes
// on by itself while anybody is up on such an errand, and once they are down it waits for the game to catch up. It
// never goes back.
import { TICKS_PER_SECOND } from '@qoti/sim';

/** A step of the game's clock longer than this (ticks) is a jump, not time going by. */
const JUMP = 80;
/** The birds get this far ahead of the game at most (ticks): the longest errand is a skein's three hours. */
const AHEAD = 620;
/** How closely the smoothed tick follows the game's (a second; critically damped). */
const FOLLOW = 4;

export interface BirdsFrame {
  /** Seconds since the last frame, and seconds on the wall's clock. */
  dt: number;
  wall: number;
  /** The game's tick, which steps a turn at a time. */
  tick: number;
  /** Somebody was up on an errand by the hour when last drawn. */
  aloft: boolean;
  /** Debug: nobody moves; and seconds to move on at once. */
  hold?: boolean;
  skip?: number;
}

export class BirdsTime {
  air = 0;
  /** The tick the birds go by, with its fraction; negative before the first frame. */
  tick = -1;
  private game = -1;
  private pace = 0;
  private last = Number.NaN;
  private lag = 0;

  step(f: BirdsFrame): void {
    if (f.hold && !Number.isNaN(this.last)) this.lag += f.wall - this.last;
    this.lag -= f.skip ?? 0;
    this.last = f.wall;
    this.air = f.wall - this.lag;

    const off = f.tick - this.game;
    if (this.tick < 0 || Math.abs(off) > JUMP || this.tick - f.tick > AHEAD) {
      this.game = this.tick = f.tick;
      this.pace = 0;
      return;
    }
    this.pace += off * FOLLOW * f.dt;
    this.game += (this.pace + off * FOLLOW) * f.dt;
    if (f.hold) return;
    if (f.aloft) this.tick += TICKS_PER_SECOND * f.dt;
    this.tick = Math.max(this.tick, this.game);
  }
}
