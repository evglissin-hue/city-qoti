// P5D: the air's moments (render/air.ts): a rain day's shower passes, a rainbow is rare, short and
// only with a low sun after a shower, cloud shadows only under a broken sky, mist at dawn and after
// rain, shafts at the golden hour; and a step of the air folds into the still frame, never restarts.
import { describe, expect, it } from 'vitest';
import {
  afterShower,
  cloudShadeAt,
  mistAt,
  rainbowAt,
  shaftsAt,
  showerEndAt,
  sinceShower,
  skyCoverAt,
} from './air';
import { restartsDevelopment, stillChange, type StillKeyParts } from './cache';
import { cloudField, CLOUD_MAP_SIZE } from './lighting';
import { CLEAR_WEATHER, weatherLookFor } from './seasons';

describe('the shower', () => {
  it('ends on a rain day in the afternoon, leaving broken cloud and wet ground', () => {
    for (let day = 0; day < 40; day++) {
      const end = showerEndAt('rain', day)!;
      expect(end).toBeGreaterThanOrEqual(13);
      expect(end).toBeLessThanOrEqual(17.5);
      expect(showerEndAt('storm', day)).toBeNull();
      expect(showerEndAt('clear', day)).toBeNull();
      const rain = weatherLookFor('rain', false);
      const during = afterShower(rain, 'rain', day, end - 0.5);
      expect(during.look).toEqual(rain);
      const after = afterShower(rain, 'rain', day, end + 0.25);
      expect(after.look.rain).toBe(0);
      expect(after.look.overcast).toBeLessThan(0.5);
      expect(after.wet).toBeGreaterThan(0.3);
      expect(afterShower(rain, 'rain', day, end + 3).wet).toBe(0);
    }
  });
});

describe('the rainbow', () => {
  const days = Array.from({ length: 200 }, (_, d) => d);
  it('shows only after a shower, with the sun up and low, and on about half the rain days', () => {
    let seen = 0;
    for (const day of days) {
      const end = showerEndAt('rain', day)!;
      const peak = rainbowAt('rain', day, end + 0.3, 0.3, 0);
      if (peak > 0) seen++;
      expect(peak).toBeLessThanOrEqual(1);
      // Never while it rains, never long after, never with a high sun, at night or on other days.
      expect(rainbowAt('rain', day, end - 0.1, 0.3, 0)).toBe(0);
      expect(rainbowAt('rain', day, end + 0.8, 0.3, 0)).toBe(0);
      expect(rainbowAt('rain', day, end + 0.3, 0.7, 0)).toBe(0);
      expect(rainbowAt('rain', day, end + 0.3, 0.3, 0.6)).toBe(0);
      expect(rainbowAt('cloudy', day, 16, 0.3, 0)).toBe(0);
      expect(rainbowAt('storm', day, 16, 0.3, 0)).toBe(0);
    }
    expect(seen).toBeGreaterThan(70);
    expect(seen).toBeLessThan(130);
  });
});

describe('the air by the hour', () => {
  it('casts cloud shadows only under a broken sky', () => {
    expect(cloudShadeAt(0, 0).strength).toBe(0);
    expect(cloudShadeAt(1, 0).strength).toBe(0);
    expect(cloudShadeAt(weatherLookFor('cloudy', false).overcast, 0).strength).toBeGreaterThan(0.4);
    expect(cloudShadeAt(0.4, 1).strength).toBeLessThan(cloudShadeAt(0.4, 0).strength);
    expect(skyCoverAt(0)).toBe(0);
    expect(skyCoverAt(1)).toBe(1);
  });

  it('lays mist at dawn and after a shower, burning off by mid morning', () => {
    expect(mistAt(6, 1, null, 0, 0)).toBeGreaterThan(0.8);
    expect(mistAt(11, 1, null, 0, 0)).toBe(0);
    expect(mistAt(15, 1, null, 0, 0)).toBe(0);
    expect(mistAt(15, 1, 0.8, 0, 0)).toBeGreaterThan(0.5);
    expect(mistAt(15, 1, 4, 0, 0)).toBe(0);
    // A thin evening mist in autumn only.
    expect(mistAt(21, 2, null, 0, 0)).toBeGreaterThan(0.3);
    expect(mistAt(21, 2, null, 0, 0)).toBeLessThan(0.5);
    expect(mistAt(21, 1, null, 0, 0)).toBe(0);
    expect(mistAt(6, 1, null, 0, 1)).toBe(0);
  });

  it('fans shafts at the golden hour under a clear or broken sky', () => {
    expect(shaftsAt(18, 0)).toBe(1);
    expect(shaftsAt(12, 0)).toBe(0);
    expect(shaftsAt(23, 0)).toBe(0);
    expect(shaftsAt(18, 1)).toBe(0);
    expect(shaftsAt(7, 0)).toBeGreaterThan(0.4);
  });

  it('steps in coarse quanta, so a light step holds the same terms', () => {
    for (let h = 0; h < 24; h += 0.25) {
      expect(Math.round(mistAt(h, 2, null, 0, 0) * 32)).toBeCloseTo(mistAt(h, 2, null, 0, 0) * 32, 9);
      expect(Math.round(shaftsAt(h, 0.3) * 32)).toBeCloseTo(shaftsAt(h, 0.3) * 32, 9);
    }
    expect(sinceShower('clear', 3, 12)).toBeNull();
    expect(CLEAR_WEATHER.rain).toBe(0);
  });
});

describe('the air at rest', () => {
  it('folds into the still frame on a light step, never restarts the development', () => {
    // The air's terms change only on the light step (the renderer's light revision), and cloud
    // shadows and the wind drift only on the clock that stops at rest.
    const base: StillKeyParts = {
      targets: 1,
      quality: 'medium',
      view: 4,
      content: 9,
      light: 12,
      shadows: 3,
      lamps: 2,
    };
    const change = stillChange(base, { ...base, light: 13 });
    expect(change).toBe('light');
    expect(restartsDevelopment(change!)).toBe(false);
  });

  it('draws its clouds from a tiling field the same on every laptop', () => {
    const a = cloudField(32);
    expect(Array.from(cloudField(32))).toEqual(Array.from(a));
    let lo = 255;
    let hi = 0;
    for (const v of cloudField()) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(lo).toBeLessThan(90);
    expect(hi).toBeGreaterThan(165);
    expect(cloudField().length).toBe(CLOUD_MAP_SIZE * CLOUD_MAP_SIZE);
  });
});
