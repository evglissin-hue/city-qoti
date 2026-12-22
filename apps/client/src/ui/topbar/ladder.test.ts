// The one-row bar's width ladder. Icons are not a rung; the store words are.
import { describe, expect, it } from 'vitest';
import { barLadder, chipClass, CHIPS, LADDER, ladderClass } from './ladder';

describe('the top bar ladder', () => {
  it('gives up words from the least read first as the bar narrows', () => {
    expect(Object.values(barLadder(2300)).every(Boolean)).toBe(true);
    expect(Object.values(barLadder(1250)).some(Boolean)).toBe(false);
    expect(barLadder(1366)).toMatchObject({ jobsWord: false, dialWords: false });
    // The date comes back first: a 1440 px laptop reads "Spring, day 1" under the time.
    expect(barLadder(1440)).toMatchObject({ dialWords: true, jobsWord: false });
    expect(barLadder(1500)).toMatchObject({ jobsWord: true, rankWord: false, dialWords: true });
    expect(barLadder(1700)).toMatchObject({ valley: true, storeWords: false, goalWords: false });
    // The goal's line is the last to come back: it is read least and is the widest.
    const order = LADDER.map(([rung]) => rung);
    expect(order[order.length - 1]).toBe('goalWords');
  });

  it('keeps the stores as icons at every width: there is no icon rung, only the words beside them', () => {
    expect(LADDER.map(([rung]) => rung as string)).not.toContain('goodIcons');
    expect(barLadder(1250).storeWords).toBe(false);
    expect(barLadder(1800).storeWords).toBe(true);
  });

  it('never brings a rung back as the bar narrows', () => {
    let shown = Infinity;
    for (let w = 2400; w >= 1000; w -= 10) {
      const n = Object.values(barLadder(w)).filter(Boolean).length;
      expect(n).toBeLessThanOrEqual(shown);
      shown = n;
    }
  });

  it('counts a larger interface as a narrower screen', () => {
    expect(barLadder(1800, 1.2).coverDays).toBe(false);
    expect(barLadder(2400, 1.2).coverDays).toBe(true);
  });

  it('lets go of whole chips only when the interface is turned up on a small laptop', () => {
    for (const w of [1250, 1366, 1440, 1920]) expect(chipClass(w)).toBe('');
    expect(chipClass(1440, 1.25)).toBe('no-renown');
    expect(chipClass(1280, 1.25)).toBe('no-renown no-gaps no-patterns');
    expect(chipClass(1000).split(' ')).toHaveLength(CHIPS.length);
  });

  it('names a class for each rung that shows', () => {
    expect(ladderClass(barLadder(1500))).toBe('show-dial-words show-jobs-word');
    expect(ladderClass(barLadder(2300)).split(' ')).toHaveLength(LADDER.length);
    expect(ladderClass(barLadder(2300))).toContain('show-store-words');
  });
});
