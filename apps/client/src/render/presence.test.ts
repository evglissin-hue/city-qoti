import { describe, expect, it } from 'vitest';
import { PRESENCE, presenceAt, presenceShare } from './presence';

describe('P11C round two: presence at the play camera', () => {
  it('is the figure as made close in, the caps far off, and grows steadily between', () => {
    expect(presenceAt(2)).toEqual({ breadth: 1, head: 1 });
    expect(presenceAt(PRESENCE.from)).toEqual({ breadth: 1, head: 1 });
    const far = presenceAt(PRESENCE.full);
    expect(far.breadth).toBeCloseTo(PRESENCE.breadth, 12);
    expect(far.head).toBeCloseTo(PRESENCE.head, 12);
    expect(presenceAt(400).head).toBeCloseTo(PRESENCE.head, 12);
    let last = presenceAt(0);
    for (let d = 0; d <= 60; d += 0.25) {
      const now = presenceAt(d);
      expect(now.breadth).toBeGreaterThanOrEqual(last.breadth);
      expect(now.head).toBeGreaterThanOrEqual(last.head);
      // No pop: a quarter tile never moves it by more than a few hundredths.
      expect(now.head - last.head).toBeLessThan(0.02);
      last = { ...now };
    }
  });

  it('waits for the preset near range when that is further', () => {
    expect(presenceShare(16, 16)).toBe(0);
    expect(presenceShare(15, 16)).toBe(0);
    expect(presenceShare(PRESENCE.full + 1, 16)).toBe(1);
    expect(PRESENCE.breadth).toBeLessThanOrEqual(1.14);
    expect(PRESENCE.head).toBeLessThanOrEqual(1.2);
  });
});
