// What the two at the table met, as it happened: a line a thing, by the day and the hour, and how many of
// each kind a season. The tables and the hunt's flags are read from here; nothing in it reaches the sim.
import { DAYS_PER_SEASON } from '@qoti/sim';

export interface Entry {
  /** Day index and hour. */
  day: number;
  hour: number;
  /** What sort of thing (`walk.off`, `walk.noticed`, `card.stamped`). */
  kind: string;
  what: string;
}

export class Diary {
  readonly entries: Entry[] = [];

  note(at: { day: number; hour: number }, kind: string, what = ''): void {
    this.entries.push({ day: at.day, hour: at.hour, kind, what });
  }

  count(kind: string, from = 0, to = Infinity): number {
    let n = 0;
    for (const e of this.entries) if (e.kind === kind && e.day >= from && e.day < to) n++;
    return n;
  }

  /** How many of a kind there were in each season so far, by absolute season. */
  bySeason(kind: string, seasons: number): number[] {
    const out = new Array<number>(seasons).fill(0);
    for (const e of this.entries) {
      const s = Math.floor(e.day / DAYS_PER_SEASON);
      if (e.kind === kind && s < seasons) out[s]! += 1;
    }
    return out;
  }

  /** What was noted of a kind, and how often each, the most often first. */
  tally(kind: string): [string, number][] {
    const n = new Map<string, number>();
    for (const e of this.entries) if (e.kind === kind) n.set(e.what, (n.get(e.what) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  }
}
