// P5A: the sky dial's sun and moon by hour, and the strip's trend mark.
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { hourOf, skyReading, SUNRISE, SUNSET } from './skyDial';
import { coverTrend } from './strip';

/** The tick at an hour of the first day (the calendar starts at 06:00). */
const at = (hour: number, day = 0) => day * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR;

describe('the sky dial', () => {
  it('reads the hour from the tick, on any day', () => {
    expect(hourOf(at(6))).toBeCloseTo(6);
    expect(hourOf(at(14.5))).toBeCloseTo(14.5);
    expect(hourOf(at(2, 3))).toBeCloseTo(2);
  });

  it('puts the sun on the left horizon at sunrise, at the top at midday and on the right at sunset', () => {
    const rise = skyReading(at(SUNRISE)).sun;
    expect(rise.up).toBe(true);
    expect(rise.x).toBeCloseTo(0);
    expect(rise.y).toBeCloseTo(0);
    const noon = skyReading(at((SUNRISE + SUNSET) / 2)).sun;
    expect(noon.x).toBeCloseTo(0.5);
    expect(noon.y).toBeCloseTo(1);
    const set = skyReading(at(SUNSET)).sun;
    expect(set.x).toBeCloseTo(1);
    expect(set.y).toBeCloseTo(0, 5);
  });

  it('has the moon up exactly while the sun is down', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const s = skyReading(at(h, 1));
      const sunUp = h >= SUNRISE && h <= SUNSET;
      expect(s.sun.up, `sun at ${h}`).toBe(sunUp);
      if (h !== SUNRISE && h !== SUNSET) expect(s.moon.up, `moon at ${h}`).toBe(!sunUp);
    }
    const midnight = skyReading(at(1, 1)).moon;
    expect(midnight.x).toBeCloseTo(0.5);
    expect(midnight.y).toBeCloseTo(1);
  });

  it('moves smoothly: a minute never moves a body more than a hair', () => {
    for (let t = at(0, 1); t < at(24, 1); t += TICKS_PER_HOUR / 60) {
      const a = skyReading(t);
      const b = skyReading(t + TICKS_PER_HOUR / 60);
      for (const k of ['sun', 'moon'] as const) {
        if (!a[k].up || !b[k].up) continue;
        expect(Math.hypot(a[k].x - b[k].x, a[k].y - b[k].y)).toBeLessThan(0.01);
      }
    }
  });

  it('tints the sky by the hour', () => {
    expect(skyReading(at(6)).tone).toBe('dawn');
    expect(skyReading(at(12)).tone).toBe('day');
    expect(skyReading(at(19)).tone).toBe('dusk');
    expect(skyReading(at(23)).tone).toBe('night');
    expect(skyReading(at(3)).tone).toBe('night');
  });
});

describe('the trend mark', () => {
  it('reads the last two days of cover, and keeps quiet for small moves', () => {
    expect(coverTrend([])).toBeNull();
    expect(coverTrend([400])).toBeNull();
    expect(coverTrend([400, 600])).toBe('up');
    expect(coverTrend([600, 400])).toBe('down');
    expect(coverTrend([1000, 1040])).toBe('flat');
    expect(coverTrend([100, 130])).toBe('flat');
  });
});
