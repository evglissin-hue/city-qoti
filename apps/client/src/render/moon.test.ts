import { describe, expect, it } from 'vitest';
import { lightingAt } from './lighting';
import { HARVEST_TOP, MOON_CYCLE, MOON_TOP, moonAt, moonDay, moonLightDir, moonPhase } from './moon';

describe('P7E the moon', () => {
  it('goes through its phases on the day count: full after day 3 of spring and autumn, new after day 3 of summer and winter', () => {
    expect(moonPhase(moonDay(1, 0, 3, 24))).toBeCloseTo(0.5, 6);
    expect(moonPhase(moonDay(1, 2, 3, 24))).toBeCloseTo(0.5, 6);
    expect(moonPhase(moonDay(1, 1, 3, 24)) % 1).toBeCloseTo(0, 6);
    expect(moonPhase(moonDay(4, 3, 3, 24)) % 1).toBeCloseTo(0, 6);
    // The same phase every cycle, in any year.
    for (let t = 0; t < 40; t += 0.37) expect(moonPhase(t + MOON_CYCLE * 7)).toBeCloseTo(moonPhase(t), 6);
    // The lit share rises to the full moon and falls again.
    expect(moonAt(moonDay(1, 0, 3, 24)).lit).toBeCloseTo(1, 4);
    expect(moonAt(moonDay(1, 1, 3, 24)).lit).toBeCloseTo(0, 4);
    expect(moonAt(moonDay(1, 0, 6, 24)).lit).toBeCloseTo(0.5, 4);
  });

  it('keeps real hours: a full moon is highest at midnight and down at noon, a crescent sets in the evening', () => {
    const midnight = moonAt(moonDay(2, 0, 3, 24));
    expect(midnight.elevation).toBeCloseTo(MOON_TOP, 1);
    expect(midnight.up).toBe(1);
    expect(moonAt(moonDay(2, 0, 3, 12)).up).toBe(0);
    // Two days after the new moon: up at dusk, gone by midnight.
    expect(moonAt(moonDay(2, 1, 5, 19.5)).up).toBeGreaterThan(0.9);
    expect(moonAt(moonDay(2, 1, 5, 23.5)).up).toBe(0);
    // It is the same moon for the same calendar whoever asks.
    expect(moonAt(moonDay(3, 2, 4, 22))).toEqual(moonAt(moonDay(3, 2, 4, 22)));
  });

  it('stays inside the low sky the street view sees', () => {
    for (let t = 0; t < 48; t += 0.05) {
      const m = moonAt(t);
      expect(m.elevation).toBeLessThanOrEqual(MOON_TOP + 1e-6);
      expect(Math.hypot(...m.dir)).toBeCloseTo(1, 6);
    }
  });

  it("makes autumn's full moon the harvest moon: lower, larger and amber", () => {
    const harvest = moonAt(moonDay(1, 2, 3, 24));
    const spring = moonAt(moonDay(1, 0, 3, 24));
    expect(harvest.harvest).toBe(1);
    expect(spring.harvest).toBe(0);
    expect(harvest.elevation).toBeCloseTo(HARVEST_TOP, 1);
    expect(harvest.size).toBeGreaterThan(spring.size * 1.3);
    expect(harvest.amber).toBeGreaterThan(0.5);
    expect(spring.amber).toBeLessThan(0.1);
    // Rising, it is at its most amber.
    expect(moonAt(moonDay(1, 2, 3, 18.6)).amber).toBeGreaterThan(0.85);
    // Three days on it is an everyday moon again.
    expect(moonAt(moonDay(1, 2, 6, 24)).harvest).toBe(0);
  });

  it('gives the night a light by its phase, and leaves the day alone', () => {
    const full = moonAt(moonDay(1, 0, 3, 24));
    const none = moonAt(moonDay(1, 1, 3, 24));
    const base = lightingAt(0);
    const bright = lightingAt(0, { dir: moonLightDir(full), light: full.light, warm: full.harvest });
    const dark = lightingAt(0, { dir: moonLightDir(none), light: none.light, warm: none.harvest });
    expect(bright.sunIntensity).toBeGreaterThan(base.sunIntensity);
    expect(dark.sunIntensity).toBeLessThan(base.sunIntensity);
    // One can tell a full moon's night from a new moon's across the room, and neither is dark.
    expect(bright.sunIntensity / dark.sunIntensity).toBeGreaterThan(2);
    expect(bright.sunIntensity / dark.sunIntensity).toBeLessThan(3.5);
    expect(dark.hemiIntensity).toBeGreaterThan(base.hemiIntensity * 0.85);
    // With no moon up the light comes from where it always did.
    const old = base.sunDir;
    const len = Math.hypot(...old);
    dark.sunDir.forEach((v, i) => expect(v).toBeCloseTo(old[i]! / len, 5));
    // The key stays high, so night shadows stay short.
    expect(bright.sunDir[1]).toBeGreaterThan(0.7);
    // By day the moon changes nothing.
    const noon = lightingAt(12, { dir: moonLightDir(full), light: 1, warm: 1 });
    expect(noon.sunIntensity).toBe(lightingAt(12).sunIntensity);
    expect(noon.sunDir).toEqual(lightingAt(12).sunDir);
  });
});
