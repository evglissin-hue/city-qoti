// The host calibration: the work is fixed, the relief is in proportion and capped, and code that
// slows down still fails its bound on a slow host.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  atReferenceSpeed,
  calibrationWork,
  describeReading,
  hostSpeed,
  hostSpeedThrough,
  MAX_RELIEF,
  measureHostSpeed,
  REFERENCE_MS,
  ROUNDS,
  speedOf,
} from './hostSpeed';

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
    // Samples of a work that takes longer each time it runs: the first is the best, and it is kept.
    let rounds = 0;
    const through = hostSpeedThrough({ work: () => calibrationWork(rounds++ < 24 ? 1 : rounds - 23) });
    expect(() => through.speed()).toThrow('before any sample');
    through.sample();
    const first = through.speed().ms;
    for (let i = 0; i < 4; i++) through.sample();
    expect(through.speed().ms).toBe(first);
    expect(through.speed().referenceMs).toBe(REFERENCE_MS);
  });

  it('a seeded slowdown: a host half as fast gets the relief, code half as fast gets none', () => {
    // Real timings, with this machine standing in for the ordinary host whatever its speed. One round
    // of the work is the code under test; its bound is half again over what it takes here.
    const once = (): number => calibrationWork(1);
    const twice = (): number => calibrationWork(2);
    const fourTimes = (): number => calibrationWork(4);
    const here = measureHostSpeed({ work: once }).ms;
    const timeOf = (work: () => number): number => measureHostSpeed({ work, referenceMs: here }).ms;
    const bound = here * 1.5;
    // The seeded slow host takes twice as long over everything: the calibration reads double.
    const slow = measureHostSpeed({ work: twice, referenceMs: here });
    expect(slow.factor).toBeGreaterThan(1.5);
    // There the code takes twice as long too. Read raw it is over its bound; held at the ordinary
    // host's speed it is inside, as it should be: the code did not change.
    const unchanged = timeOf(twice);
    expect(unchanged).toBeGreaterThan(bound);
    expect(atReferenceSpeed(unchanged, slow)).toBeLessThan(bound);
    // The code itself twice as slow, on that slow host, fails with the relief and all.
    const regressed = timeOf(fourTimes);
    expect(
      atReferenceSpeed(regressed, slow),
      describeReading('the regressed code', regressed, slow),
    ).toBeGreaterThan(bound);
  });
});
