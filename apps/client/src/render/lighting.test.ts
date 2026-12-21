import { describe, expect, it } from 'vitest';
import { lightingAt, smokeShareAt } from './lighting';

describe('the hours of the light', () => {
  it('lights most hearths for breakfast and supper and about a third at midday', () => {
    expect(smokeShareAt(7.5)).toBeGreaterThan(0.7);
    expect(smokeShareAt(19)).toBeGreaterThan(0.8);
    expect(smokeShareAt(12)).toBeGreaterThan(0.3);
    expect(smokeShareAt(12)).toBeLessThan(0.45);
    expect(smokeShareAt(3)).toBeLessThan(smokeShareAt(7.5));
  });

  it('keeps the share of hearths whole and smooth round the clock', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const s = smokeShareAt(h);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
      expect(Math.abs(smokeShareAt(h + 0.25) - s)).toBeLessThan(0.12);
    }
    expect(smokeShareAt(23.999)).toBeCloseTo(smokeShareAt(0), 2);
    expect(smokeShareAt(-1)).toBeCloseTo(smokeShareAt(23), 6);
    expect(lightingAt(19).smokeShare).toBe(smokeShareAt(19));
  });

  it('warms the lit side at golden hour and dusk while the shade keeps a cool fill', () => {
    for (const hour of [18.2, 19.2]) {
      const l = lightingAt(hour);
      // The sun is warm: far more red than blue.
      expect(l.sun.r - l.sun.b).toBeGreaterThan(0.4);
      // The sky's fill is cool: at least as blue as it is red, so shade does not turn rose.
      expect(l.hemiSky.b).toBeGreaterThanOrEqual(l.hemiSky.r);
    }
  });
});
