import { describe, expect, it } from 'vitest';
import { TownTime } from './townTime';

const FRAME = 1 / 60;

/** Runs `seconds` of frames from page time `from`; returns the town's seconds and the page time after. */
function run(t: TownTime, seconds: number, speed: number, from: number): { went: number; page: number } {
  let went = 0;
  let page = from;
  for (let k = 0; k < Math.round(seconds / FRAME); k++) {
    page += FRAME;
    went += t.step(FRAME, speed, page);
  }
  return { went, page };
}

describe("the town's own time", () => {
  it('runs with the page while the game runs, at one rate whatever its speed', () => {
    const t = new TownTime();
    t.holds = true;
    expect(run(t, 2, 1, 0).went).toBeCloseTo(2, 5);
    expect(run(t, 2, 3, 2).went).toBeCloseTo(2, 5);
    expect(t.now).toBeCloseTo(4, 5);
  });

  it('comes to a full stop within a third of a second of a pause, and gets going again as soon', () => {
    const t = new TownTime();
    t.holds = true;
    run(t, 1, 1, 0);
    const first = run(t, 0.34, 0, 1);
    expect(first.went).toBeGreaterThan(0.05);
    expect(first.went).toBeLessThan(0.2);
    expect(t.rate).toBe(0);
    const held = t.now;
    expect(run(t, 60, 0, first.page).went).toBe(0);
    expect(t.now).toBe(held);
    run(t, 0.34, 1, 61.34);
    expect(t.rate).toBe(1);
  });

  it('keeps the band and its dancers on the page clock, and holds them through a pause', () => {
    const t = new TownTime();
    t.holds = true;
    const a = run(t, 1, 1, 100);
    expect(t.beat).toBeCloseTo(a.page, 6);
    const b = run(t, 5, 0, a.page);
    expect(t.beat).toBeLessThan(a.page + 0.2);
    const c = run(t, 1, 1, b.page);
    expect(t.beat).toBeCloseTo(c.page, 6);
  });

  it('never holds where nobody plays: the title valley and the showcases have a clock at rest', () => {
    const t = new TownTime();
    expect(run(t, 3, 0, 0).went).toBeCloseTo(3, 5);
  });
});
