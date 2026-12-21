// How fast this machine is, for the tests and the bench that hold code to a time budget.
//
// A budget in milliseconds means a machine. The hosts CI hands out differ by a factor of two from
// run to run (docs/spec/22-quality.md, Budgets), so a bound read on the wall clock failed about one
// run in three on code that met it. This module times a fixed piece of work that shares no code with
// the game and says how this host compares with an ordinary one; a reading is then held to its
// unchanged bound at the ordinary host's speed.
//
// The rule: a reading is divided by the host's factor, held between 1 and MAX_RELIEF. A faster
// machine gets no stricter bound than the number in the spec, a slower one gets relief in proportion
// to how slow it is, and none past MAX_RELIEF: a host slower than that fails and says so, it never
// skips. Code that slows down fails as before, because the work here does not slow down with it.
//
// For tests and the bench only. Game code never imports this, and this imports nothing from
// packages/ or apps/.

/**
 * The work's best run on an ordinary CI host with nothing else running, in milliseconds: what the
 * bench's first line prints on a run whose fast tier took about 200 s. A budget is about a machine
 * running the game, not one sharing its cores with other test files, so a test file's calibration,
 * taken beside the others, reads higher on the same host and its readings get that room too.
 *
 * Read on 2026-12-21 from three check jobs. An ordinary host (fast tier 207 s, meadow chunk 1.99 ms):
 * 0.94 ms in the bench, 1.05 to 1.39 in the test files. One about a third slower (268 s, 2.66 ms):
 * 1.56 to 1.94 in the test files. A slow one (322 s, 3.46 ms): 1.85 to 2.23. To record it again,
 * take the bench's figure the ordinary runs agree on (about two runs in three).
 */
export const REFERENCE_MS = 1.0;

/** The most a reading is divided by. Past it the host is too slow to say anything about the code. */
export const MAX_RELIEF = 2.5;

/** Rounds of the work in one timed run. */
export const ROUNDS = 2;

const WARM_RUNS = 24;
const TIMED_RUNS = 15;

const N = 1 << 15;
const ints = new Int32Array(N);
const verts = new Float32Array(N * 3);
const buckets = new Uint32Array(256);
const table = new Map<number, number>();

/**
 * The fixed work: integer mixing into a typed array, vertex-like float writes, counting into
 * buckets, and a Map filled, read and emptied, roughly the mix the sim's tick and the client's
 * geometry builders are made of. Deterministic; returns a checksum so no engine may skip it.
 */
export function calibrationWork(rounds: number = ROUNDS): number {
  let h = 0x9e3779b9 | 0;
  let sum = 0;
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < N; i++) {
      h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + i) | 0;
      h ^= h >>> 12;
      ints[i] = h;
    }
    for (let i = 0, o = 0; i < N; i++, o += 3) {
      const v = ints[i]!;
      const x = (v & 1023) * 0.125;
      const z = ((v >>> 10) & 1023) * 0.125;
      const y = x * 0.37 + z * 0.21 + ((v >>> 20) & 255) * 0.01;
      verts[o] = x;
      verts[o + 1] = y;
      verts[o + 2] = z;
      sum += y;
    }
    buckets.fill(0);
    for (let i = 0; i < N; i++) {
      const b = ints[i]! & 255;
      buckets[b] = buckets[b]! + 1;
    }
    for (let i = 0; i < N; i += 4) table.set(ints[i]! & 4095, i);
    for (let i = 0; i < N; i += 4) sum += table.get(ints[i]! & 4095) ?? 0;
    table.clear();
    sum += buckets[r & 255]! + verts[(r * 3) % verts.length]!;
  }
  return Math.round(sum) + (h & 0xffff);
}

export interface HostSpeed {
  /** The work's best run on this host, in milliseconds. */
  ms: number;
  /** The ordinary host's figure for the same work. */
  referenceMs: number;
  /** `ms` over `referenceMs`: 2 means this host does half as much in a millisecond. */
  factor: number;
  /** What a reading is divided by: the factor, held between 1 and MAX_RELIEF. */
  relief: number;
}

export interface MeasureOptions {
  /** The work to time. The tests seed a slow host with a heavier one. */
  work?: () => number;
  /** The ordinary host's figure for that work. */
  referenceMs?: number;
}

/** Times the work now: warm-up runs first, then the best of several. About 50 ms on an ordinary host. */
export function measureHostSpeed(options: MeasureOptions = {}): HostSpeed {
  const work = options.work ?? calibrationWork;
  const referenceMs = options.referenceMs ?? REFERENCE_MS;
  for (let i = 0; i < WARM_RUNS; i++) work();
  let best = Infinity;
  for (let i = 0; i < TIMED_RUNS; i++) {
    const t0 = performance.now();
    work();
    best = Math.min(best, performance.now() - t0);
  }
  return speedOf(best, referenceMs);
}

/** The host speed a calibration reading of `ms` stands for. */
export function speedOf(ms: number, referenceMs: number = REFERENCE_MS): HostSpeed {
  const factor = ms / referenceMs;
  return { ms, referenceMs, factor, relief: Math.min(MAX_RELIEF, Math.max(1, factor)) };
}

let cached: HostSpeed | null = null;

/**
 * This host's speed, measured on the first call and kept for the life of the process. A test file
 * runs in a process of its own, so there this is the speed at the moment its timed test ran.
 */
export function hostSpeed(): HostSpeed {
  cached ??= measureHostSpeed();
  return cached;
}

/**
 * A calibration spread through a long timed loop, for a reading that takes a second or so to gather.
 * `hostSpeed()` times 50 ms once, and on a machine busy with other test files that moment and the
 * loop's can differ by half (CI, 2026-12-21: 1.38 ms in a process whose terrain chunks took 1.8 times
 * an ordinary run's). Call `sample()` every few iterations of the loop and `speed()` after it: the
 * best sample, as `measureHostSpeed` keeps the best run, so pair it with readings that are best-ofs too.
 */
export function hostSpeedThrough(options: MeasureOptions = {}): { sample(): void; speed(): HostSpeed } {
  const work = options.work ?? calibrationWork;
  const referenceMs = options.referenceMs ?? REFERENCE_MS;
  for (let i = 0; i < WARM_RUNS; i++) work();
  let best = Infinity;
  return {
    sample(): void {
      const t0 = performance.now();
      work();
      best = Math.min(best, performance.now() - t0);
    },
    speed(): HostSpeed {
      if (best === Infinity) throw new Error('hostSpeedThrough: speed() before any sample()');
      return speedOf(best, referenceMs);
    },
  };
}

/** A reading in milliseconds as an ordinary host would have read it: what the bound is held against. */
export function atReferenceSpeed(rawMs: number, host: HostSpeed = hostSpeed()): number {
  return rawMs / host.relief;
}

/**
 * One line for the log and for a failed expectation: the raw reading, the host's factor, and the
 * reading the bound is held against. Always the raw number too, so a log can be read without this file.
 */
export function describeReading(label: string, rawMs: number, host: HostSpeed = hostSpeed()): string {
  const digits = rawMs < 1 ? 4 : 2;
  const capped =
    host.factor > MAX_RELIEF
      ? `, past the ${MAX_RELIEF} a reading is divided by: this host is too slow to hold a time budget`
      : '';
  return (
    `${label}: ${rawMs.toFixed(digits)} ms read, ${atReferenceSpeed(rawMs, host).toFixed(digits)} ms at an ordinary host's speed ` +
    `(host factor ${host.factor.toFixed(2)}: the calibration took ${host.ms.toFixed(2)} ms against an ordinary host's ${host.referenceMs.toFixed(2)}${capped})`
  );
}
