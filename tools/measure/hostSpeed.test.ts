// The host calibration: the work is fixed, the relief is in proportion and capped, and code that
// slows down still fails its bound on a slow host.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  atReferenceSpeed,
  calibrationWork,
  describeReading,
  hostSpeed,
  hostSpeedThrough,
  MAX_RELIEF,
  REFERENCE_MS,
  ROUNDS,
  speedOf,
} from './hostSpeed';

/**
 * Rounds of side by side samples in a test that compares real timings. With every core busy (eight
 * busy loops on four cores, 150 tries), 120 rounds kept each ratio within 5% of what it is on a quiet
 * machine, and 40 let one drift a third of the way to its line.
 */
const SIDE_BY_SIDE_ROUNDS = 120;

afterEach(() => vi.restoreAllMocks());

describe('the calibration work', () => {
  it('is the same work every time, on every machine', () => {
    expect(calibrationWork()).toBe(387668067);
    expect(calibrationWork()).toBe(387668067);
    expect(calibrationWork(ROUNDS * 2)).toBe(773862964);
  });

  it('shares no code with the game: the module imports nothing', () => {
    const source = readFileSync(fileURLToPath(new URL('./hostSpeed.ts', import.meta.url)), 'utf8');
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toMatch(/\brequire\(/);
  });
});

describe('relief', () => {
  it('is none on an ordinary host, and a faster one gets no stricter bound', () => {
    expect(speedOf(REFERENCE_MS).relief).toBe(1);
    const fast = speedOf(REFERENCE_MS / 2);
    expect(fast.factor).toBeCloseTo(0.5, 6);
    expect(fast.relief).toBe(1);
    expect(atReferenceSpeed(3.9, fast)).toBe(3.9);
  });

  it('is in proportion on a slow host, and stops at the limit', () => {
    expect(speedOf(REFERENCE_MS * 2).relief).toBeCloseTo(2, 6);
    expect(speedOf(REFERENCE_MS * 4).relief).toBe(MAX_RELIEF);
  });

  it('lets a slow host hold the bound its code meets, and fails the same code twice as slow', () => {
    // A chunk build that reads 2.0 ms on an ordinary host, against the 4 ms budget.
    const slow = speedOf(REFERENCE_MS * 2);
    const onSlowHost = 2.0 * slow.factor;
    expect(onSlowHost).toBeGreaterThanOrEqual(4);
    expect(atReferenceSpeed(onSlowHost, slow)).toBeLessThan(4);
    // The regression: the same build taking twice as long, on the same slow host.
    expect(atReferenceSpeed(onSlowHost * 2, slow)).toBeGreaterThanOrEqual(4);
    // And on an ordinary host it fails as it always did.
    expect(atReferenceSpeed(2.0 * 2, speedOf(REFERENCE_MS))).toBeGreaterThanOrEqual(4);
  });

  it('gives no more past the limit: a host that slow can fail code inside its budget, and the line says why', () => {
    // A build that reads 2.6 ms on an ordinary host, on one four times slower.
    const crawling = speedOf(REFERENCE_MS * 4);
    const reading = 2.6 * crawling.factor;
    expect(atReferenceSpeed(reading, crawling)).toBeGreaterThan(4);
    expect(describeReading('chunk build', reading, crawling)).toContain('too slow to hold a time budget');
  });

  it('always prints the raw reading and the host factor', () => {
    const line = describeReading('chunk build', 4.05, speedOf(REFERENCE_MS * 2.1));
    expect(line).toContain('4.05 ms read');
    expect(line).toContain('1.93 ms at an ordinary host');
    expect(line).toContain('host factor 2.10');
    expect(line).not.toContain('too slow');
  });
});

describe('on this machine', () => {
  it('measures once a process', () => {
    const first = hostSpeed();
    expect(hostSpeed()).toBe(first);
    expect(first.ms).toBeGreaterThan(0);
    expect(first.relief).toBeGreaterThanOrEqual(1);
    expect(first.relief).toBeLessThanOrEqual(MAX_RELIEF);
    console.info(describeReading('the calibration work itself', first.ms, first));
  });

  it('sampled through a loop, keeps the best sample and wants at least one', () => {
    // A scripted clock: the samples take 3, 2 and 5 ms whatever this machine is doing meanwhile.
    const clock = [0, 3, 10, 12, 20, 25];
    const real = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => clock.shift() ?? real());
    const through = hostSpeedThrough({ work: () => 0 });
    expect(() => through.speed()).toThrow('before any sample');
    through.sample();
    expect(through.speed().ms).toBe(3);
    through.sample();
    expect(through.speed().ms).toBe(2);
    through.sample();
    expect(through.speed().ms).toBe(2);
    expect(through.speed().referenceMs).toBe(REFERENCE_MS);
    expect(clock).toEqual([]);
  });

  it('a seeded slowdown: a host half as fast gets the relief, code half as fast gets none', () => {
    // Real timings, with this machine standing in for the ordinary host whatever its speed. One round
    // of the work is the code under test; its bound is half again over what it takes here.
    //
    // The four readings are sampled side by side, round after round, each keeping its best, so a
    // busy spell on this machine (other test files run beside this one) falls on all four alike.
    // Timed one after another, one reading's whole run can sit in such a spell and read a third over
    // the next, which is all it takes to cross a line drawn halfway between once and twice.
    const codeHere = hostSpeedThrough({ work: () => calibrationWork(1) });
    const calibrationThere = hostSpeedThrough({ work: () => calibrationWork(2) });
    const codeThere = hostSpeedThrough({ work: () => calibrationWork(2) });
    const regressedThere = hostSpeedThrough({ work: () => calibrationWork(4) });
    for (let round = 0; round < SIDE_BY_SIDE_ROUNDS; round++) {
      codeHere.sample();
      calibrationThere.sample();
      codeThere.sample();
      regressedThere.sample();
    }
    const here = codeHere.speed().ms;
    const bound = here * 1.5;
    // The seeded slow host takes twice as long over everything: the calibration reads double.
    const slow = speedOf(calibrationThere.speed().ms, here);
    expect(slow.factor).toBeGreaterThan(1.5);
    // There the code takes twice as long too. Read raw it is over its bound; held at the ordinary
    // host's speed it is inside, as it should be: the code did not change.
    const unchanged = codeThere.speed().ms;
    expect(unchanged).toBeGreaterThan(bound);
    expect(atReferenceSpeed(unchanged, slow)).toBeLessThan(bound);
    // The code itself twice as slow, on that slow host, fails with the relief and all.
    const regressed = regressedThere.speed().ms;
    expect(
      atReferenceSpeed(regressed, slow),
      describeReading('the regressed code', regressed, slow),
    ).toBeGreaterThan(bound);
  });
});
