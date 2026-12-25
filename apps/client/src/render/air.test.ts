// The air's moments (render/air.ts): a rain day's shower passes, a rainbow is rare, short and
// only with a low sun after a shower, cloud shadows only under a broken sky, mist at dawn and after
// rain, shafts at the golden hour; and a step of the air folds into the still frame, never restarts.
import { TICKS_PER_DAY } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  cloudEdgeAt,
  cloudShadeAt,
  FOG_LIFTED,
  fogAt,
  glintAt,
  mistAt,
  rainbowAt,
  shaftsAt,
  showerEndAt,
  showerOf,
  sinceShower,
  skyCoverAt,
  weatherAtTick,
  weatherOfDay,
} from './air';
import { restartsDevelopment, stillChange, type StillKeyParts } from './cache';
import { cloudField, CLOUD_MAP_SIZE } from './lighting';
import { CLEAR_WEATHER, weatherLookFor } from './seasons';

describe('the fog', () => {
  const fog = weatherLookFor('fog', false);

  it('lies thick from the evening to the morning, and lifts off the streets for the working day', () => {
    for (const h of [0, 4, 7.75, 20, 23.5]) expect(fogAt(h)).toBeCloseTo(1, 5);
    for (const h of [10.5, 12, 14, 16.5]) expect(fogAt(h)).toBeCloseTo(FOG_LIFTED, 5);
    // No step of the light (a quarter of an hour) takes more than an eighth of it.
    for (let h = 0; h < 24; h += 0.25) expect(Math.abs(fogAt(h + 0.25) - fogAt(h))).toBeLessThan(0.125);
  });

  it('takes its cloud with it, so noon on a fog day has a sun in it', () => {
    const at = (hour: number) => weatherOfDay(fog, 'fog', 7, hour);
    expect(at(6).look).toEqual(fog);
    expect(at(12).look.fog).toBeLessThan(0.35);
    expect(at(12).look.overcast).toBeLessThan(fog.overcast);
    expect(at(12)).toMatchObject({ wet: 0, shelf: 0, gone: 0 });
  });
});

describe('the shower', () => {
  const rain = weatherLookFor('rain', false);

  it('has a fair morning, a shelf of cloud, rain, and an afternoon that shines', () => {
    for (let day = 0; day < 40; day++) {
      const s = showerOf('rain', day)!;
      expect(s.ends).toBe(showerEndAt('rain', day));
      expect(s.ends).toBeGreaterThanOrEqual(13);
      expect(s.ends).toBeLessThanOrEqual(17.5);
      expect(s.starts).toBeGreaterThanOrEqual(9);
      expect(s.ends - s.starts).toBeGreaterThanOrEqual(3);
      const at = (hour: number) => weatherOfDay(rain, 'rain', day, hour);
      // Before: dry, a few clouds, then the shelf and the light going.
      expect(at(s.gathers - 0.5)).toMatchObject({ wet: 0, shelf: 0, gone: 0 });
      expect(at(s.gathers - 0.5).look.overcast).toBeLessThan(0.3);
      expect(at(s.starts - 0.75).shelf).toBeGreaterThan(0.5);
      expect(at(s.starts - 0.75).look.rain).toBe(0);
      // During: it rains, never less than half of what the day has in it, and everything is wet.
      for (let h = s.starts + 0.75; h < s.ends - 0.6; h += 0.25) {
        expect(at(h).look.rain).toBeGreaterThan(rain.rain * 0.6);
        expect(at(h).look.rain).toBeLessThanOrEqual(rain.rain);
        expect(at(h).wet).toBeCloseTo(rain.rain, 5);
      }
      // After: no more falls, the cloud breaks, it all shines for an hour and is dry by the evening.
      expect(at(s.ends + 0.25).look.rain).toBe(0);
      expect(at(s.ends + 0.25).wet).toBeCloseTo(rain.rain, 5);
      expect(at(s.ends + 1).wet).toBeGreaterThan(rain.rain * 0.6);
      expect(at(s.ends + 0.25).gone).toBeGreaterThan(0.9);
      expect(at(s.ends + 2.5).look.overcast).toBeLessThan(0.15);
      expect(at(s.ends + 3)).toMatchObject({ wet: 0, gone: 0 });
    }
  });

  it('is a rain day’s alone', () => {
    expect(showerOf('fog', 7)).toBeNull();
    for (const kind of ['clear', 'cloudy', 'storm', 'snow', 'heat'] as const) {
      expect(showerOf(kind, 7)).toBeNull();
      const look = weatherLookFor(kind, false);
      for (const hour of [2, 9, 15]) {
        expect(weatherOfDay(look, kind, 7, hour)).toEqual({ look, wet: look.rain, shelf: 0, gone: 0 });
      }
    }
  });

  it('carries its shade over the valley with the wind, and the sun back behind it', () => {
    // Coming: nothing is shaded at first, all of it when the shelf is overhead.
    expect(cloudEdgeAt({ shelf: 0.01, gone: 0 }).along).toBeLessThan(-110);
    expect(cloudEdgeAt({ shelf: 1, gone: 0 }).along).toBeGreaterThan(110);
    expect(cloudEdgeAt({ shelf: 0.5, gone: 0 }).side).toBe(1);
    // Going: the shade that is left lies downwind, and its edge walks off the same way.
    expect(cloudEdgeAt({ shelf: 0, gone: 1 })).toMatchObject({ side: -1 });
    expect(cloudEdgeAt({ shelf: 0, gone: 0.2 }).along).toBeGreaterThan(
      cloudEdgeAt({ shelf: 0, gone: 0.8 }).along,
    );
    expect(cloudEdgeAt({ shelf: 0, gone: 0 }).shade).toBe(0);
  });
});

describe('what comes down on somebody standing in it', () => {
  const at = (day: number, hour: number): number => (day + (hour - 6) / 24) * TICKS_PER_DAY;

  it('is rain only while the shower is over them', () => {
    const s = showerOf('rain', 3)!;
    expect(weatherAtTick('rain', at(2, s.starts - 1))).toBe('cloudy');
    expect(weatherAtTick('rain', at(2, s.starts + 1))).toBe('rain');
    expect(weatherAtTick('rain', at(2, s.ends + 1))).toBe('cloudy');
  });

  it('is rain in a storm, and snow in a winter one', () => {
    for (const day of [3, 9, 15, 27]) expect(weatherAtTick('storm', at(day, 12))).toBe('storm');
    for (const day of [18, 23, 42]) expect(weatherAtTick('storm', at(day, 12))).toBe('snow');
    expect(weatherAtTick('snow', at(20, 12))).toBe('snow');
    expect(weatherAtTick('clear', at(20, 12))).toBe('clear');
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

  it('puts points of light on the frost for the first sun of a clear morning', () => {
    expect(glintAt(7.5, 3, 0, 0.2)).toBe(1);
    expect(glintAt(7.5, 1, 0, 0.2)).toBeLessThan(0.5);
    expect(glintAt(7.5, 3, 0.6, 0.2)).toBe(0);
    for (const h of [0, 5, 6, 10, 14, 20]) expect(glintAt(h, 3, 0, 0.2), `${h}`).toBe(0);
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
