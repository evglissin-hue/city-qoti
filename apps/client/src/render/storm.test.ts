// Thunder light: a blink the eye can bear, and none at all for whoever asked for calm.
import { describe, expect, it } from 'vitest';
import { THUNDER_EVERY, thunderAt } from './storm';

describe('thunder', () => {
  const STEP = 1 / 60;
  const HOUR = 1800;

  it('comes in a storm only, a few times a minute', () => {
    let strokes = 0;
    let dark = true;
    for (let t = 0; t < HOUR; t += STEP) {
      const f = thunderAt(t, 1, false).flash;
      if (f > 0.3 && dark) {
        strokes++;
        dark = false;
      } else if (f < 0.05) dark = true;
      expect(thunderAt(t, 0, false).flash).toBe(0);
    }
    expect(strokes / (HOUR / 60)).toBeGreaterThan(2);
    expect(strokes / (HOUR / 60)).toBeLessThan(60 / THUNDER_EVERY + 1);
  });

  it('never beats three times in a second, nor two strokes within eight', () => {
    const rises: number[] = [];
    let was = 0;
    let low = 0;
    let up = false;
    for (let t = 0; t < HOUR; t += STEP) {
      const f = thunderAt(t, 1, false).flash;
      if (f < was) {
        up = false;
        low = f;
      } else if (f - low > 0.1 && !up) {
        up = true;
        rises.push(t);
      }
      was = f;
    }
    expect(rises.length).toBeGreaterThan(20);
    for (let i = 2; i < rises.length; i++) expect(rises[i]! - rises[i - 2]!).toBeGreaterThan(8);
  });

  it('is a slow glow with no flash and no bolt for calm motion', () => {
    let last = 0;
    let most = 0;
    for (let t = 0; t < 600; t += STEP) {
      const s = thunderAt(t, 1, true);
      expect(s.flash).toBe(0);
      expect(s.bolt).toBe(0);
      expect(Math.abs(s.glow - last)).toBeLessThan(0.02);
      last = s.glow;
      most = Math.max(most, s.glow);
    }
    expect(most).toBeGreaterThan(0.4);
  });
});
