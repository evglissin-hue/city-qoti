import { WILD_KINDS } from '@qoti/art';
import { describe, expect, it } from 'vitest';
import { PRESENCE } from './presence';
import { WILD_SIZE, wildSize } from './wildSize';

describe('the size of the wild ones', () => {
  it('is true near the eye, grows with distance and never jumps', () => {
    for (const kind of WILD_KINDS) {
      const [near, far] = WILD_SIZE[kind] ?? [1, 1];
      expect(wildSize(kind, 0), kind).toBe(near);
      expect(wildSize(kind, PRESENCE.from), kind).toBe(near);
      expect(wildSize(kind, PRESENCE.full), kind).toBeCloseTo(far, 12);
      expect(wildSize(kind, 500), kind).toBeCloseTo(far, 12);
      let last = near;
      for (let d = 0; d <= 60; d += 0.25) {
        const now = wildSize(kind, d);
        expect(now, kind).toBeGreaterThanOrEqual(last - 1e-12);
        expect(now / last, kind).toBeLessThan(1.02);
        last = now;
      }
    }
  });

  it('keeps a rabbit well under a person near the eye, and under a hare everywhere', () => {
    // A person stands half a tile; the crouched rabbit is 0.17 of a tile long at scale 1 (kits/rabbit.ts).
    expect(wildSize('rabbit', 5) * 0.17).toBeLessThan(0.5 / 3);
    for (const d of [2, 14, 20, 28, 40]) expect(wildSize('rabbit', d)).toBeLessThan(wildSize('hare', d));
  });
});
