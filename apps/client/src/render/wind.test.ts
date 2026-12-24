// The one wind (render/wind.ts): its GLSL reads the uniforms `windUniforms` binds; P5D: a gust
// stays in 0 to its gustiness, is 0 on a still day, travels downwind, and the weather sets the wind.
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { createWorldEnv } from './env';
import { compassAngle, GUST_ALONG, GUST_SPEED, gustAt, WIND_GLSL, windAt, windUniforms } from './wind';

const CLEAR = { storm: 0, rain: 0, fog: 0, overcast: 0 };

describe('the wind', () => {
  it('gets up ahead of a shower, and drops when the rain comes', () => {
    const w = { storm: 0, rain: 0, fog: 0, overcast: 0.5 };
    for (const day of [1, 9, 40]) {
      const before = windAt({ ...w, shelf: 0 }, day, 9).gust;
      const shelf = windAt({ ...w, shelf: 1 }, day, 10).gust;
      const rain = windAt({ ...w, rain: 0.7, overcast: 0.75, shelf: 1 }, day, 12).gust;
      expect(shelf).toBeGreaterThan(before + 0.2);
      expect(shelf).toBeGreaterThan(rain);
    }
  });

  it('binds the uniforms its GLSL declares, from the env', () => {
    const env = createWorldEnv(new PerspectiveCamera());
    const u = windUniforms(env);
    expect(Object.keys(u).sort()).toEqual(['uWindDir', 'uWindGust']);
    expect(WIND_GLSL).toContain('uniform vec2 uWindDir;');
    expect(WIND_GLSL).toContain('uniform float uWindGust;');
    expect(u.uWindDir).toBe(env.windDir);
    expect(u.uWindGust).toBe(env.windGust);
    expect(WIND_GLSL).toMatch(/float qGust\(vec2 xz, float t\)/);
    expect(Math.hypot(env.windDir.value.x, env.windDir.value.y)).toBeCloseTo(1, 2);
  });

  it('stays in 0 to its gustiness, is still on a still day, and has crests and lulls', () => {
    const dir = { x: 0.79, y: 0.61 };
    let hi = 0;
    let lo = 1;
    for (let i = 0; i < 400; i++) {
      const g = gustAt(i * 1.7, i * 0.9, i * 0.37, dir, 0.6);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(0.6);
      hi = Math.max(hi, g);
      lo = Math.min(lo, g);
      expect(gustAt(i * 1.7, i * 0.9, i * 0.37, dir, 0)).toBe(0);
    }
    expect(hi).toBeGreaterThan(0.45);
    expect(lo).toBeLessThan(0.05);
  });

  it('travels downwind at about five tiles a second', () => {
    const dir = { x: 0.79, y: 0.61 };
    const speed = GUST_SPEED / GUST_ALONG;
    expect(speed).toBeGreaterThan(4);
    expect(speed).toBeLessThan(6);
    // Along the wind's own line (across 0), a crest seen at one point is seen 0.5 s later downwind.
    let worst = 0;
    for (let i = 0; i < 40; i++) {
      const s = i * 3.1;
      const a = gustAt(dir.x * s, dir.y * s, 4, dir, 1);
      const b = gustAt(dir.x * (s + speed * 0.5), dir.y * (s + speed * 0.5), 4.5, dir, 1);
      worst = Math.max(worst, Math.abs(a - b));
    }
    expect(worst).toBeLessThan(0.2);
  });

  it('is set by the weather: still at a clear dawn, a breeze by day, a gale in a storm', () => {
    for (let day = 0; day < 30; day++) {
      const dawn = windAt(CLEAR, day, 6).gust;
      const noon = windAt(CLEAR, day, 13).gust;
      const rain = windAt({ ...CLEAR, rain: 0.7, overcast: 0.75 }, day, 13).gust;
      const storm = windAt({ storm: 1, rain: 1, fog: 0, overcast: 1 }, day, 13).gust;
      const fog = windAt({ ...CLEAR, fog: 1, overcast: 0.4 }, day, 13).gust;
      expect(dawn).toBeLessThan(0.22);
      expect(noon).toBeGreaterThan(0.38);
      expect(noon).toBeLessThan(0.7);
      expect(rain).toBeGreaterThan(noon);
      expect(storm).toBe(1);
      expect(fog).toBeLessThan(0.2);
    }
    // The way it blows turns by the day, within the westerly's range, and is the same on both laptops.
    const a = windAt(CLEAR, 3, 12).angle;
    expect(windAt(CLEAR, 3, 20).angle).toBe(a);
    const angles = new Set(Array.from({ length: 10 }, (_, d) => windAt(CLEAR, d, 12).angle.toFixed(3)));
    expect(angles.size).toBeGreaterThan(5);
    for (let d = 0; d < 50; d++) expect(Math.abs(windAt(CLEAR, d, 12).angle - 0.66)).toBeLessThanOrEqual(0.7);
  });
  it("blows the way the sim's wind does, and keeps its own gusts", () => {
    // The eight compass steps, as the sim's plume steps (0 north is -z, 2 east is +x, clockwise).
    const steps = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ] as const;
    for (let dir = 0; dir < 8; dir++) {
      const a = compassAngle(dir);
      const [x, z] = steps[dir]!;
      const n = Math.hypot(x, z);
      expect(Math.cos(a)).toBeCloseTo(x / n, 6);
      expect(Math.sin(a)).toBeCloseTo(z / n, 6);
      for (const day of [0, 7, 31]) {
        const sim = windAt(CLEAR, day, 13, { dir, strength: 1 });
        expect(sim.angle).toBe(a);
        // The gusts are the hour's and the weather's, whatever the compass says.
        expect(sim.gust).toBe(windAt(CLEAR, day, 13).gust);
      }
    }
    expect(compassAngle(8)).toBe(compassAngle(0));
    expect(compassAngle(-1)).toBe(compassAngle(7));
    // With no view the old westerly stands.
    expect(windAt(CLEAR, 3, 12, null).angle).toBe(windAt(CLEAR, 3, 12).angle);
  });
});
