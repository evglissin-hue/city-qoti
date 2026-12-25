// The duck stack: why the soundtrack is lowered, held per reason. Each `hold(reason)` lasts
// until its own `release(reason)` (or, for `holdFor`, until the audio clock passes its time), so two
// holders never end each other's duck early, and the music sits at the lowest level any held reason
// asks for. Pure, with no timers: the engine calls `step(now)` on the audio clock.
import type { DuckReason } from './api';

export type { DuckReason };

/** How low a reason keeps the music, and the time constants (seconds) of going down and coming back. */
export interface DuckSpec {
  level: number;
  attack: number;
  release: number;
}

export const DUCKS: Readonly<Record<DuckReason, DuckSpec>> = {
  card: { level: 0.3, attack: 0.15, release: 0.6 },
  letter: { level: 0.3, attack: 0.15, release: 0.6 },
  'rank-up': { level: 0.3, attack: 0.15, release: 0.6 },
  raid: { level: 0.3, attack: 0.15, release: 0.6 },
  // A recorded fanfare plays over a quieter bed than a letter does, and lets it back slowly.
  stinger: { level: 0.2, attack: 0.1, release: 0.8 },
  // A live tune in the world: the soundtrack slips out over about 4 s, and takes twice that to come back.
  live: { level: 0, attack: 1.4, release: 2.8 },
  // Out on the evening walk the town is what is heard: the tune comes down as the two of you do.
  walk: { level: 0.45, attack: 1.6, release: 2 },
};

/** The level the music should sit at and how fast it gets there (a time constant, seconds). */
export interface DuckTarget {
  level: number;
  tau: number;
}

export class DuckStack {
  private readonly counts = new Map<DuckReason, number>();
  private readonly timed: { reason: DuckReason; until: number }[] = [];
  /** The time constant of the latest change: the attack going down, the release coming back up. */
  private tau = DUCKS.card.release;
  /** The same for live music, which follows every reason but its own. */
  private liveTau = DUCKS.card.release;

  /** Holds a reason (counted: each hold needs its own release). */
  hold(reason: DuckReason): void {
    const before = this.level();
    const liveBefore = this.level('live');
    this.counts.set(reason, (this.counts.get(reason) ?? 0) + 1);
    if (this.level() < before) this.tau = DUCKS[reason].attack;
    if (this.level('live') < liveBefore) this.liveTau = DUCKS[reason].attack;
  }

  /** Lets one hold of a reason go (clamped at zero: a stray release does nothing). */
  release(reason: DuckReason): void {
    const n = this.counts.get(reason) ?? 0;
    if (n <= 0) return;
    const before = this.level();
    const liveBefore = this.level('live');
    if (n === 1) this.counts.delete(reason);
    else this.counts.set(reason, n - 1);
    if (this.level() > before) this.tau = DUCKS[reason].release;
    if (this.level('live') > liveBefore) this.liveTau = DUCKS[reason].release;
  }

  /** Holds a reason until audio time `now + seconds`; `step` lets it go. */
  holdFor(reason: DuckReason, seconds: number, now: number): void {
    this.hold(reason);
    this.timed.push({ reason, until: now + Math.max(0, seconds) });
  }

  /** Lets go of every timed hold whose time has come. Returns whether any went. */
  step(now: number): boolean {
    let any = false;
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i]!;
      if (t.until > now) continue;
      this.timed.splice(i, 1);
      this.release(t.reason);
      any = true;
    }
    return any;
  }

  private level(except?: DuckReason): number {
    let level = 1;
    for (const r of this.counts.keys()) if (r !== except) level = Math.min(level, DUCKS[r].level);
    return level;
  }

  /** The level (the minimum over held reasons, 1 when none) and the time constant to get there. */
  target(): DuckTarget {
    return { level: this.level(), tau: this.tau };
  }

  /**
   * Where live music in the world sits: the minimum over every held reason but `live` itself, so a
   * stinger, a letter or a raid lowers a nearby tune as it lowers the soundtrack, and two tunes are
   * never both up at once.
   */
  liveTarget(): DuckTarget {
    return { level: this.level('live'), tau: this.liveTau };
  }

  /** The reasons held now, sorted (for the debug hook). */
  held(): DuckReason[] {
    return [...this.counts.keys()].sort();
  }
}
