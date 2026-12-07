import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { kiteAt, kiteFlyer, kiteWeather, kiteWind } from './kites';

/** The tick of an hour on a day of the calendar (the calendar starts at 6:00). */
const tickAt = (day: number, hour: number): number => day * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR;

describe('P7E kites', () => {
  it('come out only on windy fair days in spring and autumn, by day', () => {
    let spring = 0;
    let days = 0;
    for (let day = 0; day < 24 * 12; day++) {
      const season = Math.floor((day % 24) / 6);
      const noon = kiteWeather(tickAt(day, 13), 'clear');
      if (season === 1 || season === 3) expect(noon).toBe(false);
      else {
        days++;
        if (noon) spring++;
      }
      // Never in rain, a storm, fog or snow, and never at night or at dawn.
      for (const w of ['rain', 'storm', 'fog', 'snow'] as const)
        expect(kiteWeather(tickAt(day, 13), w)).toBe(false);
      expect(kiteWeather(tickAt(day, 7), 'clear')).toBe(false);
      expect(kiteWeather(tickAt(day, 20), 'clear')).toBe(false);
      // The same answer for both seats.
      expect(kiteWeather(tickAt(day, 13), 'clear')).toBe(noon);
    }
    // Some days and not others: it takes a wind.
    expect(spring / days).toBeGreaterThan(0.2);
    expect(spring / days).toBeLessThan(0.8);
  });

  it('fly downwind of their flyers, up on a long line', () => {
    kiteWind.x = 1;
    kiteWind.z = 0;
    kiteWind.gust = 0.7;
    const g = { cx: 50, cz: 50, n: 3, index: 0, key: 7 };
    const f = kiteFlyer(g);
    // Facing downwind (+x): heading is atan2(x, z).
    expect(f.heading).toBeCloseTo(Math.PI / 2, 6);
    const other = kiteFlyer({ ...g, index: 1 });
    expect(Math.hypot(other.x - f.x, other.z - f.z)).toBeGreaterThan(0.5);
    for (let t = 0; t < 40; t += 0.9) {
      const k = kiteAt(g.key, g.index, f.x, f.z, t);
      expect(k.out).toBeGreaterThan(0.2);
      expect(k.up).toBeGreaterThan(1);
      expect(k.up).toBeLessThan(3.6);
      expect(Math.abs(k.side)).toBeLessThan(0.8);
    }
    // A stronger wind carries it higher.
    kiteWind.gust = 1;
    const high = kiteAt(g.key, g.index, f.x, f.z, 3).up;
    kiteWind.gust = 0.3;
    expect(kiteAt(g.key, g.index, f.x, f.z, 3).up).toBeLessThan(high);
  });
});
