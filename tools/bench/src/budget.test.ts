import { applyTurn } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { calibrationWork, hostSpeedThrough, speedOf } from '../../measure/hostSpeed';
import { calibrationLine, held, heldBudgets, setBenchHost } from './budget';
import { fortyResidentHamlet, runTicks } from './hamlet';

afterEach(() => setBenchHost(null));

describe('a bench reading against its budget', () => {
  it('is held as read on an ordinary host, and a faster one gets no stricter budget', () => {
    setBenchHost(speedOf(1.5, 1.5));
    expect(held('a day', 0.49, 0.5).pass).toBe(true);
    const over = held('a day', 0.502, 0.5);
    expect(over.pass).toBe(false);
    expect(over.verdict).toBe('OVER BUDGET (0.502 ms on an ordinary host)');
    setBenchHost(speedOf(0.9, 1.5));
    expect(held('a day', 0.49, 0.5).atReferenceMs).toBe(0.49);
    expect(held('a day', 0.502, 0.5).pass).toBe(false);
  });

  it('gets room in proportion on a slow host, and the same code twice as slow still fails there', () => {
    // CI's check job on 2026-12-21: the carrier's day read 0.502 ms against 0.5 on a host 1.2 times slower.
    setBenchHost(speedOf(1.8, 1.5));
    const day = held('r1 carrier day', 0.502, 0.5);
    expect(day.pass).toBe(true);
    expect(day.atReferenceMs).toBeCloseTo(0.4183, 4);
    expect(day.verdict).toBe('ok (0.418 ms on an ordinary host)');
    expect(held('r1 carrier day', 1.004, 0.5).pass).toBe(false);
  });

  it('gets no more room past the limit, and the line says the host is too slow', () => {
    setBenchHost(speedOf(6, 1.5));
    const day = held('a day', 1.5, 0.5);
    expect(day.atReferenceMs).toBeCloseTo(0.6, 6);
    expect(day.pass).toBe(false);
    expect(day.verdict).toContain(
      'OVER BUDGET (0.600 ms on an ordinary host, though this host is past the 2.5',
    );
    expect(calibrationLine()).toContain('too slow to hold a time budget');
  });

  it('keeps every reading, as read and as held, for the report', () => {
    setBenchHost(speedOf(3, 1.5));
    held('worldgen, max', 55.3, 300);
    held('a tick', 0.0148, 1);
    expect(heldBudgets()).toEqual([
      { label: 'worldgen, max', readMs: 55.3, atReferenceMs: 27.65, budgetMs: 300, pass: true },
      { label: 'a tick', readMs: 0.0148, atReferenceMs: 0.0074, budgetMs: 1, pass: true },
    ]);
    setBenchHost(null);
    expect(heldBudgets()).toEqual([]);
  });

  it('says in the first line how the host compares and what that does to the budgets', () => {
    expect(calibrationLine(speedOf(1.2, 1.5))).toBe(
      "calibration     1.20 ms against an ordinary host's 1.50 (host factor 0.80): " +
        'no slower than an ordinary host, so every time budget is held against its reading as read',
    );
    expect(calibrationLine(speedOf(1.8, 1.5))).toBe(
      "calibration     1.80 ms against an ordinary host's 1.50 (host factor 1.20): " +
        'every time budget is held against its reading divided by 1.20',
    );
  });
});

describe('a seeded slowdown in a scene', () => {
  const WARM_TICKS = 200;
  const BATCH_TICKS = 25;
  // Rounds of side by side readings. With every core busy, 120 rounds of the calibration kept its
  // ratio within 5% of a quiet machine's (tools/measure/hostSpeed.test.ts has the figures).
  const ROUNDS = 120;
  // The slowed scene is ten times over its budget, so a few of its slow batches are enough.
  const SLOWED_EVERY = 8;

  /**
   * A scene for this test only: the 40-resident hamlet, the same seed and so the same ticks every
   * time. `slowdown` is the regression, one line of busy work a tick. It is timed a batch of ticks
   * at a time and keeps its best batch, in milliseconds a tick.
   */
  function scene(slowdown = false): { batch(): void; ms(): number } {
    const h = fortyResidentHamlet('hazel');
    runTicks(h, WARM_TICKS);
    let best = Infinity;
    return {
      batch(): void {
        const t0 = performance.now();
        for (let i = 0; i < BATCH_TICKS; i++) {
          applyTurn(h.world, { t: h.world.lastTurn + 1, cmds: [] }, h.ctx);
          h.ctx.events.length = 0;
          h.ctx.dirty.clear();
          if (slowdown) calibrationWork(1);
        }
        best = Math.min(best, (performance.now() - t0) / BATCH_TICKS);
      },
      ms: () => best,
    };
  }

  it('fails the check on this host, on a faster one and on a slower one, and a slow host alone does not', () => {
    // Real timings, with this machine standing in for the ordinary host whatever its speed.
    //
    // Every reading is taken side by side with the others, round after round, each keeping its best:
    // two runs of the unchanged scene (the same ticks, batch for batch), the slowed one, and the
    // calibration once and twice over. A busy spell on this machine (other test files run beside
    // this one) then falls on all of them alike. Timed one after another, one reading's whole run
    // can sit in such a spell and read a third over the next.
    const first = scene();
    const again = scene();
    const withSlowdown = scene(true);
    const once = hostSpeedThrough({ work: () => calibrationWork(1) });
    const twice = hostSpeedThrough({ work: () => calibrationWork(2) });
    for (let round = 0; round < ROUNDS; round++) {
      first.batch();
      again.batch();
      if (round % SLOWED_EVERY === 0) withSlowdown.batch();
      once.sample();
      twice.sample();
    }
    // The scene's budget is half again over what it takes here.
    const here = first.ms();
    const budget = here * 1.5;
    const slowed = withSlowdown.ms();
    const ordinary = speedOf(1.5, 1.5);

    setBenchHost(ordinary);
    expect(held('the scene, unchanged', again.ms(), budget).pass).toBe(true);
    const onThisHost = held('the scene, slowed', slowed, budget);
    expect(onThisHost.pass, onThisHost.verdict).toBe(false);

    // A faster host gives the slow code nothing.
    setBenchHost(speedOf(0.75, 1.5));
    expect(held('the scene, slowed', slowed / 2, budget).pass).toBe(false);

    // The seeded slow host takes twice as long over everything: its calibration reads double (timed
    // for real, twice the work against this machine's once), and so does the scene.
    const slowHost = speedOf(twice.speed().ms, once.speed().ms);
    expect(slowHost.factor).toBeGreaterThan(1.5);
    setBenchHost(slowHost);
    // The unchanged scene there is over its budget as read and inside it as held: the code did not change.
    expect(here * 2).toBeGreaterThan(budget);
    expect(held('the scene, unchanged, on the slow host', here * 2, budget).pass).toBe(true);
    // The slowed scene there fails, relief and all.
    const onSlowHost = held('the scene, slowed, on the slow host', slowed * 2, budget);
    expect(onSlowHost.pass, onSlowHost.verdict).toBe(false);
  });
});
