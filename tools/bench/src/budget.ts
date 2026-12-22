// Where a bench reading meets its budget.
//
// A budget in milliseconds means a machine, and the hosts CI hands out differ by a factor of two
// (docs/spec/22-quality.md, Budgets). Every enforced time budget in the bench goes through `held`:
// the reading is divided by this host's factor from tools/measure/hostSpeed.ts, held between 1 and
// MAX_RELIEF, and that is what the budget is compared with. The rule is the wall-clock unit tests':
// a faster machine gets no stricter budget, a slower one room in proportion, and one past the limit
// fails its lines and says so. Code that slows down fails as before, because the calibration's work
// shares no code with the game.
//
// The calibration times processor work in a small working set, which is how CI's slow hosts are
// slow (their geometry tests and their bench lines slow down together). A host slow another way,
// short of memory or cache for a City-scale scene, reads no slower on it and gets no room: its
// lines read over as they did before.
//
// The calibration is measured in the same process, before the first reading. Never give a budget
// more room any other way. A new bench line calls `held` and prints `verdict` (or its own word and
// `at`), so its raw reading and its reading at an ordinary host's speed are both on the line, and
// `heldBudgets()` puts both in bench-report.json.
import { atReferenceSpeed, hostSpeed, MAX_RELIEF, type HostSpeed } from '../../measure/hostSpeed';

/** One reading against one budget. */
export interface Held {
  label: string;
  /** The reading as timed on this host, in milliseconds. */
  readMs: number;
  /** The reading at an ordinary host's speed: what the budget is compared with. */
  atReferenceMs: number;
  budgetMs: number;
  pass: boolean;
  /** " (0.418 ms on an ordinary host)": the reading the budget was compared with, for the line. */
  at: string;
  /** `ok` or `OVER BUDGET`, then `at`. */
  verdict: string;
}

/** A row of bench-report.json: `Held` without the words. */
export type HeldRow = Pick<Held, 'label' | 'readMs' | 'atReferenceMs' | 'budgetMs' | 'pass'>;

let host: HostSpeed | null = null;
let rows: HeldRow[] = [];

/** This run's host speed: measured on the first call, before the first reading is held. */
export function benchHost(): HostSpeed {
  host ??= hostSpeed();
  return host;
}

/** For the tests: holds the bench to a given host (null measures this one again) and forgets the rows. */
export function setBenchHost(next: HostSpeed | null): void {
  host = next;
  rows = [];
}

/** Digits that show a reading of this size: three places under 10 ms, more for a tick's fraction. */
function digitsFor(ms: number): number {
  const size = Math.abs(ms);
  if (size >= 10) return 1;
  if (size >= 0.1) return 3;
  return 4;
}

/**
 * Holds a reading to its budget at an ordinary host's speed, and keeps the row for the report.
 * `label` names the line and the number in it ("r1 carrier day", "lots after a stroke").
 */
export function held(label: string, readMs: number, budgetMs: number): Held {
  const speed = benchHost();
  const atReferenceMs = atReferenceSpeed(readMs, speed);
  const pass = atReferenceMs <= budgetMs;
  rows.push({ label, readMs, atReferenceMs, budgetMs, pass });
  const slow =
    speed.factor > MAX_RELIEF ? `, though this host is past the ${MAX_RELIEF} a reading is divided by` : '';
  const at = ` (${atReferenceMs.toFixed(digitsFor(atReferenceMs))} ms on an ordinary host${slow})`;
  return {
    label,
    readMs,
    atReferenceMs,
    budgetMs,
    pass,
    at,
    verdict: `${pass ? 'ok' : 'OVER BUDGET'}${at}`,
  };
}

/** Every reading held so far, in order, for bench-report.json. */
export function heldBudgets(): readonly HeldRow[] {
  return rows;
}

/** The calibration, for the first line of the bench and for the report. */
export function calibrationLine(speed: HostSpeed = benchHost()): string {
  const rule =
    speed.factor > MAX_RELIEF
      ? `past the ${MAX_RELIEF} a reading is divided by, so this host is too slow to hold a time budget`
      : speed.relief > 1
        ? `every time budget is held against its reading divided by ${speed.relief.toFixed(2)}`
        : 'no slower than an ordinary host, so every time budget is held against its reading as read';
  return (
    `calibration     ${speed.ms.toFixed(2)} ms against an ordinary host's ${speed.referenceMs.toFixed(2)} ` +
    `(host factor ${speed.factor.toFixed(2)}): ${rule}`
  );
}
