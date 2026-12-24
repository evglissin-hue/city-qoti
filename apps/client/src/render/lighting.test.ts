import { describe, expect, it } from 'vitest';
import { MAP_SIZE, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import { ERA_BEGAN, eraLightTick, eraMomentDay, eraTurnTick } from './eraMoment';
import {
  districtLampEra,
  lampEraAt,
  lampTown,
  lightingAt,
  NO_LAMP_TOWN,
  placeEraAt,
  smokeShareAt,
  sunAt,
  sunDiscAt,
  sunLineAt,
  underCloud,
  valleyLampEra,
} from './lighting';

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
    for (const hour of [17.5, 18.2, 19.2]) {
      const l = lightingAt(hour);
      // The sun is warm: far more red than blue.
      expect(l.sun.r - l.sun.b).toBeGreaterThan(0.4);
      // The sky's fill is cool: at least as blue as it is red, so shade does not turn rose.
      expect(l.hemiSky.b).toBeGreaterThanOrEqual(l.hemiSky.r);
    }
  });
});

/** The light flat ground takes at an hour (its luma): the sun as it bends into the grass, and the sky's. */
function onGround(hour: number): { sun: number; sky: number; all: number } {
  const l = lightingAt(hour);
  const luma = (c: { r: number; g: number; b: number }): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const up = l.sunDir[1] / Math.hypot(...l.sunDir);
  const sun = (l.sunIntensity * luma(l.sun) * (up + l.wrap)) / (1 + l.wrap);
  const sky = l.hemiIntensity * luma(l.hemiSky);
  return { sun: sun * l.exposure, sky: sky * l.exposure, all: (sun + sky) * l.exposure };
}

describe("the sun's road", () => {
  /** Where the default camera stands, seen from what it looks at (degrees from +z toward +x). */
  const CAMERA = 25;

  it('comes up on the right of the default camera and goes down on its left, low at both ends', () => {
    expect(sunAt(6).bearing).toBeGreaterThan(CAMERA + 35);
    expect(sunAt(18).bearing).toBeLessThan(CAMERA - 100);
    expect(sunAt(6).height).toBeLessThan(9);
    expect(sunAt(18.5).height).toBeLessThan(10);
    expect(sunAt(12).height).toBeGreaterThan(44);
    // Never on the horizon itself, where a shadow map has nothing to say.
    for (let h = 0; h < 24; h += 0.25) expect(sunAt(h).height).toBeGreaterThan(3);
  });

  it('moves a shadow by less than five degrees on a step of the light', () => {
    for (let h = 5; h < 20.75; h += 0.25) {
      const a = sunAt(h);
      const b = sunAt(h + 0.25);
      expect(Math.abs(b.bearing - a.bearing)).toBeLessThan(5);
      expect(Math.abs(b.height - a.height)).toBeLessThan(2.8);
      expect(b.bearing).toBeLessThanOrEqual(a.bearing);
    }
  });

  it('sets the disc behind the hills while its light still stands on the roofs', () => {
    expect(sunDiscAt(18)).toBeGreaterThan(0.08);
    expect(sunDiscAt(19.75)).toBeLessThan(0);
    expect(sunDiscAt(12)).toBeGreaterThan(0.6);
    expect(sunDiscAt(5)).toBeLessThan(0);
  });
});

describe('light round the clock', () => {
  it('goes from hour to hour with no jump', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const a = onGround(h).all;
      const b = onGround(h + 0.25).all;
      expect(Math.abs(b - a) / Math.max(a, b), `${h}`).toBeLessThan(0.3);
    }
  });

  it('is brightest in the middle of the day, and a golden hour is still an hour of day', () => {
    const noon = onGround(12).all;
    expect(onGround(18).all).toBeLessThan(noon);
    // It was a third of noon's, which is what made it brown.
    expect(onGround(18).all).toBeGreaterThan(noon * 0.62);
    expect(onGround(7.5).all).toBeGreaterThan(noon * 0.62);
    expect(onGround(20).all).toBeLessThan(noon * 0.45);
    expect(onGround(23).all).toBeLessThan(noon * 0.4);
  });

  it('sets a warm sun against a cool shade, furthest apart at the ends of the day', () => {
    for (const hour of [6, 7.25, 9, 12, 16.5, 18, 19]) {
      const l = lightingAt(hour);
      expect(l.sun.r, `${hour}`).toBeGreaterThan(l.sun.b);
      expect(l.hemiSky.b, `${hour}`).toBeGreaterThan(l.hemiSky.r);
    }
    const apart = (hour: number): number => {
      const l = lightingAt(hour);
      return l.sun.r / l.sun.b / (l.hemiSky.r / l.hemiSky.b);
    };
    expect(apart(18)).toBeGreaterThan(apart(12) * 3);
    expect(apart(6)).toBeGreaterThan(apart(12) * 2);
  });

  it('has a blue hour between the last of the sun and the night', () => {
    const l = lightingAt(20);
    expect(l.hemiSky.b).toBeGreaterThan(l.hemiSky.r * 2);
    // Every window that will be lit is lit by then (material.ts, PANE_ON).
    expect(l.night).toBeGreaterThan(0.55);
    expect(l.windowShare).toBeGreaterThan(0.7);
  });
});

describe('the light under a cloud', () => {
  it('is the hour’s own under a broken sky, and slate under a storm', () => {
    for (const hour of [7, 12, 18, 19, 20]) {
      const l = lightingAt(hour);
      expect(underCloud(l, 0.4)).toBe(l);
      const s = underCloud(l, 1);
      for (const c of [s.sky, s.band, s.skyTop]) expect(c.b, `${hour}`).toBeGreaterThan(c.r);
      expect(s.sky.r).toBeLessThan(l.sky.r);
      expect(s.warmth).toBeLessThanOrEqual(l.warmth * 0.35 + 1e-9);
      // What is not color stays the hour's.
      expect(s.night).toBe(l.night);
      expect(s.sunDir).toEqual(l.sunDir);
    }
  });
});

describe('the line of first and last light', () => {
  it('comes down the valley in the morning: the hills, the roofs, the street', () => {
    let last = Infinity;
    for (let h = 5; h <= 6.5; h += 0.25) {
      const l = sunLineAt(h);
      expect(l.soft).toBeGreaterThan(0);
      expect(l.height).toBeLessThan(last);
      last = l.height;
    }
    // A roof stands about four tiles up, the street about one.
    expect(sunLineAt(5.75).height).toBeGreaterThan(4);
    expect(sunLineAt(6.25).height).toBeLessThan(4);
    expect(sunLineAt(6.25).height).toBeGreaterThan(1);
  });

  it('is clear of the valley all day, and goes back up it in the evening', () => {
    for (let h = 7.25; h <= 18.75; h += 0.25) expect(sunLineAt(h).soft, `${h}`).toBe(0);
    expect(sunLineAt(19.25).height).toBeGreaterThan(1);
    expect(sunLineAt(19.5).height).toBeGreaterThan(sunLineAt(19.25).height);
    expect(sunLineAt(0).soft).toBe(0);
    expect(sunLineAt(23).soft).toBe(0);
  });
});

describe('whose light a lamp burns', () => {
  /** The tick of `hour` o'clock on `day` (the sim's days turn at midnight; tick 0 is 06:00 on day 0). */
  const at = (day: number, hour: number): number =>
    day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
  const valley = (era: 'old' | 'steam' | 'bright', since: number, turned?: number) => ({
    era: { value: { era, since } },
    chronicle: { value: turned === undefined ? [] : [{ kind: ERA_BEGAN, tick: turned }] },
  });

  it('keeps the valley on candles until the lamps go out on the morning after the seal', () => {
    expect(valleyLampEra({ era: { value: null } }, at(40, 20))).toBe('old');
    expect(valleyLampEra(valley('old', 0), at(40, 20))).toBe('old');
    // Sealed at 03:08 with the night's lamps lit: they stay candle gold until 07:00.
    const steam = valley('steam', 40, at(40, 3) + 8);
    expect(eraTurnTick(steam)).toBe(at(40, 3) + 8);
    expect(valleyLampEra(steam, at(40, 3) + 8)).toBe('old');
    expect(valleyLampEra(steam, at(40, 7) - 1)).toBe('old');
    expect(valleyLampEra(steam, at(40, 7))).toBe('steam');
    expect(valleyLampEra(steam, at(40, 19))).toBe('steam');
    expect(valleyLampEra(steam, at(90, 2))).toBe('steam');
    expect(eraMomentDay(eraTurnTick(steam)!)).toBe(40);
    // The next era's first night burns the era before it, not the Old Age.
    const bright = valley('bright', 200, at(200, 1));
    expect(valleyLampEra(bright, at(200, 6))).toBe('steam');
    expect(valleyLampEra(bright, at(200, 8))).toBe('bright');
  });

  it('waits a night when the seal comes late in the evening, and none when it comes by day', () => {
    // A quick raid, sealed at 22:08 on day 40: that night stays candle-lit, and the moment is day 41's dusk.
    const late = valley('steam', 40, at(40, 22) + 8);
    expect(valleyLampEra(late, at(40, 23))).toBe('old');
    expect(valleyLampEra(late, at(41, 6))).toBe('old');
    expect(valleyLampEra(late, at(41, 7))).toBe('steam');
    expect(eraMomentDay(eraTurnTick(late)!)).toBe(41);
    // By day the lamps are out, so nothing waits.
    const noon = at(40, 12);
    expect(eraLightTick(noon)).toBe(noon);
    expect(eraLightTick(at(40, 7))).toBe(at(40, 7));
    expect(eraLightTick(at(40, 18))).toBe(at(41, 7));
    expect(eraLightTick(at(40, 0))).toBe(at(40, 7));
    expect(eraMomentDay(noon)).toBe(40);
  });

  it("reads the turn from the era's Chronicle entry, else from the midnight that began its day", () => {
    const none = valley('steam', 40);
    expect(eraTurnTick(none)).toBe(at(40, 0));
    expect(valleyLampEra(none, at(40, 6))).toBe('old');
    expect(valleyLampEra(none, at(40, 7))).toBe('steam');
    // An entry of another day's era is not this one's.
    const stale = valley('bright', 200, at(40, 3));
    expect(eraTurnTick(stale)).toBe(at(200, 0));
    expect(eraTurnTick({ era: { value: null } })).toBeNull();
  });

  it("burns a styled district's own era, the valley's in one with no style, and candles in an old town", () => {
    expect(districtLampEra({ era: 'steam', policy: null, style: 'terrace' }, 'old')).toBe('steam');
    expect(districtLampEra({ era: 'old', policy: 'market', style: 'timber' }, 'steam')).toBe('old');
    expect(districtLampEra({ era: 'steam', policy: null, style: null }, 'old')).toBe('old');
    expect(districtLampEra({ era: 'old', policy: null, style: null }, 'steam')).toBe('steam');
    expect(districtLampEra({ era: 'steam', policy: 'old-town', style: 'terrace' }, 'steam')).toBe('old');
  });

  it('finds a lamp its district by the tile it stands on', () => {
    const layer = new Uint8Array(MAP_SIZE * MAP_SIZE);
    layer[10 * MAP_SIZE + 12] = 3;
    layer[10 * MAP_SIZE + 13] = 4;
    const town = lampTown(
      {
        era: { value: { era: 'steam', since: 2 } },
        districts: {
          value: [
            { id: 3, era: 'old', policy: null, style: 'timber' },
            { id: 4, era: 'steam', policy: null, style: null },
          ],
        },
        layers: { district: layer },
      },
      at(5, 12),
    );
    expect(town.valley).toBe('steam');
    expect(placeEraAt(town, 12.4, 10.9)).toBe('old');
    expect(placeEraAt(town, 13.5, 10.5)).toBe('steam');
    expect(placeEraAt(town, 50, 50)).toBe('steam');
    expect(placeEraAt(town, -1, 4000)).toBe('steam');
    // A piece of one era burns its own light wherever it stands.
    expect(lampEraAt(town, 12.4, 10.9, ['steam'])).toBe('steam');
    expect(lampEraAt(town, 12.4, 10.9, ['old', 'steam'])).toBe('old');
    expect(lampEraAt(NO_LAMP_TOWN, 12.4, 10.9)).toBe('old');
  });

  it('keys a town by what its lamps burn, so a change that moves no lamp redraws nothing', () => {
    const layers = { district: new Uint8Array(MAP_SIZE * MAP_SIZE) };
    const key = (era: 'old' | 'steam', districts: Parameters<typeof lampTown>[0]['districts']['value']) =>
      lampTown({ era: { value: { era, since: 0 } }, districts: { value: districts }, layers }, at(3, 12)).key;
    const plain = key('old', []);
    expect(key('old', [{ id: 1, era: 'old', policy: 'market', style: null }])).toBe(plain);
    expect(key('old', [{ id: 1, era: 'old', policy: 'garden', style: 'timber' }])).toBe(plain);
    expect(key('old', [{ id: 1, era: 'steam', policy: null, style: 'terrace' }])).not.toBe(plain);
    expect(key('steam', [])).not.toBe(plain);
    expect(key('steam', [{ id: 1, era: 'steam', policy: null, style: 'terrace' }])).toBe(key('steam', []));
  });
});
