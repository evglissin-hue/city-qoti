// P5: the one wind (render/wind.ts): its GLSL reads the uniforms `windUniforms` binds, a gust stays
// in 0 to 1, travels downwind, and a still day (no gustiness) is an even half everywhere.
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { createWorldEnv } from './env';
import { GUST_ALONG, GUST_SPEED, gustAt, WIND_GLSL, windUniforms } from './wind';

describe('the wind', () => {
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

  it('stays in 0 to 1, is even on a still day, and travels downwind', () => {
    const dir = { x: 0.79, y: 0.61 };
    for (let i = 0; i < 200; i++) {
      const g = gustAt(i * 1.7, i * 0.9, i * 0.37, dir, 1);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      expect(gustAt(i * 1.7, i * 0.9, i * 0.37, dir, 0)).toBeCloseTo(0.5, 9);
    }
    // A crest seen at one point is seen a second later further downwind (speed / wave number tiles).
    const step = GUST_SPEED / GUST_ALONG;
    const a = gustAt(10, 10, 2, dir, 1);
    const b = gustAt(10 + dir.x * step, 10 + dir.y * step, 3, dir, 1);
    expect(Math.abs(a - b)).toBeLessThan(0.15);
  });
});
