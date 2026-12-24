// The two at the table (docs/spec/23-two-at-the-table.md): what the players of each feature share. Whoever
// sits here sends commands and nothing else, and knows what their own screen would show them; what one of
// them knows and the other does not is said across the table (`told`).
import {
  handlerFor,
  roll,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Command,
  type RejectReason,
  type WorldState,
} from '@qoti/sim';
import { Follower } from '../cardFollower';
import { command, type Hamlet } from '../hamlet';
import type { Company, Manner, Seat } from './company';
import { Diary } from './diary';

/** Something a player ran into that a person would have been stuck on, cheated by or left alone with. */
export interface Flag {
  kind: string;
  day: number;
  detail: string;
}

export class Table {
  readonly diary = new Diary();
  readonly flags: Flag[] = [];
  readonly follower: Follower;

  constructor(
    readonly h: Hamlet,
    readonly company: Company,
  ) {
    this.follower = new Follower(h);
  }

  get w(): WorldState {
    return this.h.world;
  }

  /** The day index and the hour now. */
  get now(): { day: number; hour: number } {
    const t = this.w.tick + START_HOUR * TICKS_PER_HOUR;
    return {
      day: Math.floor(t / TICKS_PER_DAY),
      hour: Math.floor((t % TICKS_PER_DAY) / TICKS_PER_HOUR),
    };
  }

  manner(seat: Seat): Manner {
    return this.company.manner(seat);
  }

  /** The seats in the valley at the moment. */
  here(): Seat[] {
    return this.w.time.connected.filter((s): s is Seat => s === 0 || s === 1);
  }

  /** Those of them who take part in what lies on the table. */
  players(): Seat[] {
    return this.here().filter((s) => this.manner(s) !== 'ignores');
  }

  /** A die of the pair's own, fixed by the valley's seed: it moves nobody else's. */
  roll(name: string, n: number, a = this.now.day, b = 0, c = 0): number {
    return roll(this.w, `pair-${name}`, n, a, b, c);
  }

  /** Why the town would not take a command from a seat, or null when it would. */
  refused(seat: Seat, cmd: Command): RejectReason | null {
    const h = handlerFor(cmd) as unknown as {
      validate(s: WorldState, seat: Seat, c: Command): RejectReason | null;
    };
    try {
      return h.validate(this.w, seat, cmd);
    } catch {
      return 'INVALID';
    }
  }

  /** Sends a command as a seat. True when the town took it. */
  send(seat: Seat, cmd: Command): boolean {
    return command(this.h, [cmd], seat)[0]!;
  }

  note(kind: string, what = ''): void {
    this.diary.note(this.now, kind, what);
  }

  /** Whose doing it was, for who does what: Ada in the first seat, Bo in the second, both, or the town's. */
  whose(by: readonly number[] | undefined): string {
    if (!by || by.length === 0) return 'the town';
    return by.length > 1 ? 'both' : by[0] === 0 ? 'Ada' : 'Bo';
  }

  flag(kind: string, detail: string): void {
    this.flags.push({ kind, day: this.now.day, detail });
  }
}
