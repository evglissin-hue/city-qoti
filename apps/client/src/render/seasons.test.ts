import { SEASON_LOOK } from '@qoti/art';
import { DAYS_PER_SEASON } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { CLEAR_WEATHER, easeWeather, seasonBlendAt, weatherLookFor, swardYear } from './seasons';

describe('seasonBlendAt', () => {
  it('opens a newly founded valley green: no thaw on its very first day (P8)', () => {
    for (let q = 0; q < 96; q++) {
      const b = seasonBlendAt(0, 1, q / 4, true);
      expect(b.snow).toBe(0);
      expect(b.tint).toBe(SEASON_LOOK.spring.tint);
      expect(b.bare).toBeCloseTo(0.3, 5);
    }
    // It meets day 2 with no jump, and a later spring still thaws.
    expect(seasonBlendAt(0, 2, 0).bare).toBeCloseTo(seasonBlendAt(0, 1, 23.75, true).bare, 5);
    expect(seasonBlendAt(0, 1, 6).snow).toBeGreaterThan(0.8);
  });

  it('settles the first snow through the first day of winter and melts it on the first of spring', () => {
    expect(seasonBlendAt(3, 1, 0).snow).toBe(0);
    expect(seasonBlendAt(3, 1, 10).snow).toBeGreaterThan(0);
    expect(seasonBlendAt(3, 1, 10).snow).toBeLessThan(1);
    expect(seasonBlendAt(3, 3, 12).snow).toBe(1);
    expect(seasonBlendAt(0, 1, 0).snow).toBe(1);
    expect(seasonBlendAt(0, 1, 23.75).snow).toBe(0);
    expect(seasonBlendAt(1, 3, 12).snow).toBe(0);
  });

  it('never steps by more than a little between quarter hours', () => {
    for (let s = 0; s < 4; s++)
      for (let d = 1; d <= DAYS_PER_SEASON; d++)
        for (let q = 0; q < 95; q++) {
          const a = seasonBlendAt(s, d, q / 4);
          const b = seasonBlendAt(s, d, (q + 1) / 4);
          for (const k of ['snow', 'autumn', 'bare', 'blossom'] as const)
            expect(Math.abs(a[k] - b[k])).toBeLessThan(0.1);
        }
  });

  it('turns the foliage tint from the season before over the first day', () => {
    expect(seasonBlendAt(2, 1, 0).tint).toBe(SEASON_LOOK.summer.tint);
    expect(seasonBlendAt(2, 2, 12).tint).toBe(SEASON_LOOK.autumn.tint);
  });

  it('has autumn colors in autumn, bare branches in winter and blossom in spring', () => {
    expect(seasonBlendAt(2, 4, 12).autumn).toBeGreaterThan(0.9);
    expect(seasonBlendAt(3, 3, 12).bare).toBe(1);
    expect(seasonBlendAt(0, 2, 12).blossom).toBeGreaterThan(0.5);
    expect(seasonBlendAt(1, 4, 12)).toMatchObject({ autumn: 0, bare: 0, blossom: 0, snow: 0 });
  });
});

describe('weather looks', () => {
  it('maps each kind and eases toward it', () => {
    expect(weatherLookFor('storm', false)).toMatchObject({ rain: 1, snowfall: 0, storm: 1, overcast: 1 });
    // In winter what a storm drives is snow, and not a drop of rain with it.
    expect(weatherLookFor('storm', false, true)).toMatchObject({ rain: 0, snowfall: 1, storm: 1 });
    expect(weatherLookFor('rain', false, true)).toEqual(weatherLookFor('rain', false));
    expect(weatherLookFor('clear', true).dry).toBe(1);
    expect(weatherLookFor(null, false)).toEqual(CLEAR_WEATHER);
    const cur = { ...CLEAR_WEATHER };
    expect(easeWeather(cur, weatherLookFor('fog', false), 1)).toBe(true);
    expect(cur.fog).toBeCloseTo(0.25);
    for (let i = 0; i < 10; i++) easeWeather(cur, weatherLookFor('fog', false), 1);
    expect(cur.fog).toBe(1);
    expect(easeWeather(cur, weatherLookFor('fog', false), 1)).toBe(false);
  });
});

describe("the meadow's year", () => {
  it('stands tallest in June, is straw by August and flat under the snow', () => {
    const [april, june, august, january] = [3.5, 7.5, 11.5, 20.5].map(swardYear);
    expect(june![0]).toBe(1);
    expect(april![0]).toBeLessThan(0.8);
    expect(january![0]).toBeLessThan(0.5);
    expect(june![1]).toBeLessThan(0.1);
    expect(august![1]).toBeGreaterThan(0.6);
    expect(april![2]).toBeGreaterThan(0.7);
    expect(june![2]).toBeLessThan(0.3);
    expect(august![3]).toBe(1);
    expect(june![3]).toBe(0);
  });

  it('turns by small steps, the end of the year into its beginning too', () => {
    for (let q = 0; q < 24 * 8; q++) {
      const [a, b] = [swardYear(q / 8), swardYear(((q + 1) / 8) % 24)];
      a.forEach((v, k) => expect(Math.abs(v - b[k]!), `${k} on day ${q / 8}`).toBeLessThan(0.16));
    }
  });
});
