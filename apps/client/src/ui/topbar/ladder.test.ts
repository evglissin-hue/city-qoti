// P5A: the one-row bar's width ladder.
import { describe, expect, it } from 'vitest';
import { barLadder, LADDER, ladderClass } from './ladder';

describe('the top bar ladder', () => {
  it('gives up words from the least read first as the bar narrows', () => {
    expect(Object.values(barLadder(2000)).every(Boolean)).toBe(true);
    expect(Object.values(barLadder(1250)).some(Boolean)).toBe(false);
    expect(barLadder(1366)).toMatchObject({ jobsWord: true, dialWords: false });
    expect(barLadder(1440)).toMatchObject({ dialWords: true, coverDays: false, goalWords: false });
    expect(barLadder(1600)).toMatchObject({ coverDays: true, rankWord: true, goodIcons: false });
    // The goal's line is the last to come back: it is read least and is the widest.
    const order = LADDER.map(([rung]) => rung);
    expect(order[order.length - 1]).toBe('goalWords');
  });

  it('never brings a rung back as the bar narrows', () => {
    let shown = Infinity;
    for (let w = 2200; w >= 1000; w -= 10) {
      const n = Object.values(barLadder(w)).filter(Boolean).length;
      expect(n).toBeLessThanOrEqual(shown);
      shown = n;
    }
  });

  it('counts a larger interface as a narrower screen', () => {
    expect(barLadder(1600, 1.2).coverDays).toBe(false);
    expect(barLadder(1920, 1.2).coverDays).toBe(true);
  });

  it('names a class for each rung that shows', () => {
    expect(ladderClass(barLadder(1366))).toBe('show-jobs-word');
    expect(ladderClass(barLadder(2000)).split(' ')).toHaveLength(LADDER.length);
    expect(ladderClass(barLadder(2000))).toContain('show-good-icons');
  });
});
