// How the snow lies: deeper by the day, off the south sides at a clear noon, slush on a busy street by the
// middle of the morning, and all of it white again the morning it snows.
import { describe, expect, it } from 'vitest';
import { applySnowLie, SNOW_LIE, snowLieAt, type SnowLieInput } from './snowLie';

const at = (o: Partial<SnowLieInput>) =>
  snowLieAt({ season: 3, day: 3, hour: 12, today: 'clear', frozen: false, ...o });

describe('how the snow lies', () => {
  it('starts as a dusting and gets deeper every day', () => {
    expect(at({ day: 1, hour: 18 }).depth).toBeLessThan(0.3);
    let last = -1;
    for (let day = 1; day <= 6; day++) {
      const d = at({ day }).depth;
      expect(d).toBeGreaterThanOrEqual(last);
      last = d;
    }
    expect(at({ day: 6 }).depth).toBe(1);
  });

  it('goes off the south sides by noon on a clear day, never in a hard frost or while it falls', () => {
    expect(at({ hour: 8 }).thaw).toBeLessThan(0.2);
    expect(at({ hour: 13 }).thaw).toBeGreaterThan(0.9);
    expect(at({ hour: 13, today: 'cloudy' }).thaw).toBeLessThan(0.5);
    expect(at({ hour: 13, frozen: true }).thaw).toBeLessThan(0.25);
    expect(at({ hour: 13, today: 'snow' }).thaw).toBe(0);
    // It does not come back by itself: a south roof late in the winter stays thin at night.
    expect(at({ day: 5, hour: 23 }).thaw).toBeGreaterThan(at({ day: 1, hour: 23, frozen: true }).thaw);
  });

  it('is slush on the streets once the town is about, and white again under a new fall', () => {
    expect(at({ hour: 5 }).slush).toBeLessThan(at({ hour: 12 }).slush);
    expect(at({ hour: 12 }).slush).toBeGreaterThan(0.9);
    expect(at({ hour: 12, today: 'snow' }).slush).toBeLessThan(0.4);
    expect(at({ hour: 12, today: 'snow' }).fresh).toBe(1);
    // A storm in winter is a snowstorm: it lies as any other fall does.
    expect(at({ hour: 12, today: 'storm' })).toEqual(at({ hour: 12, today: 'snow' }));
    expect(at({ hour: 12 }).fresh).toBeLessThan(0.2);
  });

  it('moves in small steps through every day, and tells the renderer only when it has', () => {
    for (let day = 1; day <= 6; day++)
      for (let h = 0; h < 23.75; h += 0.25)
        for (const today of ['clear', 'cloudy', 'snow'] as const) {
          const a = at({ day, hour: h, today });
          const b = at({ day, hour: h + 0.25, today });
          for (const k of ['depth', 'thaw', 'slush', 'fresh'] as const) {
            expect(a[k]).toBeGreaterThanOrEqual(0);
            expect(a[k]).toBeLessThanOrEqual(1);
            expect(Math.abs(b[k] - a[k]), `${today} ${day} ${h} ${k}`).toBeLessThan(0.16);
          }
        }
    const i: SnowLieInput = { season: 3, day: 2, hour: 9, today: 'clear', frozen: false };
    applySnowLie(i);
    expect(applySnowLie(i)).toBe(false);
    expect(applySnowLie({ ...i, hour: 13 })).toBe(true);
    // Shared by reference with every material that wears snow.
    expect(SNOW_LIE.value.clone()).toBe(SNOW_LIE.value);
  });
});
