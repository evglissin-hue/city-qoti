// The clock of something that takes two, on this screen (docs/spec/23-two-at-the-table.md, 8). The sim counts
// a tenth of a second a turn and tells the screens only when something changes; between two words the count
// is carried on here by the turns as they arrive, smoothed, so a foreman's sentence runs on evenly over a
// relay that does not. What a hand does is stamped with this count (`at`), which is how the beat is judged by
// what the player saw. Everything that shows an act (the layer, the words, the hand) reads this one clock.
import type { ClockView, DuetsView } from '@qoti/sim';

/** What it reads of the valley (the Mirror fits). */
export interface DuetReads {
  readonly duets: { readonly value: DuetsView | null };
  readonly lastTurn: { readonly value: number };
  readonly clock: { readonly value: ClockView };
}

/** Counts it may run past the last turn that arrived, before the next. */
const AHEAD = 1.5;
/** Further out than this it jumps; nearer, it leans. */
const JUMP = 6;
const COUNT_MS = 100;

export class DuetClock {
  private value = -1;
  private act = '';
  private turn = -1;
  private turnAt = 0;
  private last = 0;

  /** The count now (fractional), or -1 with nothing going on. `now` in milliseconds. */
  read(r: DuetReads, now: number): number {
    const d = r.duets.value?.now ?? null;
    const passed = Math.max(0, now - this.last);
    this.last = now;
    if (!d || d.count < 0) {
      this.value = -1;
      this.act = '';
      return -1;
    }
    const turn = r.lastTurn.value;
    if (turn !== this.turn) {
      this.turn = turn;
      this.turnAt = now;
    }
    if (this.value < 0 || this.act !== d.act) {
      this.act = d.act;
      this.value = d.count;
      return this.value;
    }
    // Paused, or held for somebody who has dropped: the breath is held too.
    if (r.clock.value.speed === 0 || d.slack > 0) return this.value;
    const goal = d.count + Math.max(0, turn - d.turn) + Math.min(AHEAD, (now - this.turnAt) / COUNT_MS);
    const off = goal - this.value;
    if (Math.abs(off) > JUMP) this.value = goal;
    else this.value += (passed / COUNT_MS) * (1 + Math.max(-0.5, Math.min(0.5, off * 0.5)));
    return this.value;
  }
}

/** The page's one clock. */
export const duetClock = new DuetClock();
