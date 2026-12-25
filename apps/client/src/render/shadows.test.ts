import { DirectionalLight, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  discDirection,
  halfFor,
  MAX_HALF,
  MIN_HALF,
  normalBiasFor,
  SampleSun,
  ShadowCache,
  snapToTexels,
  SUN_EPSILON,
  type ShadowView,
} from './shadows';

const SUN = new Vector3(0.4, 0.8, 0.45).normalize();

function view(x: number, z: number, distance = 60, sunDir = SUN, size = 2048): ShadowView {
  return { target: new Vector3(x, 0, z), distance, sunDir, size };
}

/** Renders whenever the cache says so, as the renderer does; returns the reasons, in order. */
function step(cache: ShadowCache, light: DirectionalLight, v: ShadowView, content = false): string | null {
  const reason = cache.due(v, content);
  if (reason) cache.apply(light, v, reason);
  return reason;
}

describe('cached sun shadows (V1D)', () => {
  it('lifts what a low sun grazes clear of its own shadow, and leaves a noon shadow at the foot of its wall', () => {
    const half = halfFor(48) * 1.2;
    const texel = (2 * half) / 2048;
    const low = normalBiasFor(half, 2048, Math.sin((6 * Math.PI) / 180), 3);
    const noon = normalBiasFor(half, 2048, Math.sin((46 * Math.PI) / 180), 3);
    // As far as the filter reaches, or it stripes; under a texel and a half at noon.
    expect(low).toBeGreaterThan(texel * 3);
    expect(noon).toBeLessThan(texel * 1.5);
    expect(normalBiasFor(20, 4096, 0.7, 3)).toBe(0.03);
    const light = new DirectionalLight();
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.radius = 3;
    step(new ShadowCache(), light, view(96, 96, 48, new Vector3(-0.98, 0.12, -0.15).normalize()));
    expect(light.shadow.normalBias).toBeGreaterThan(0.1);
  });

  it('fits the frustum to the view distance within its bounds', () => {
    expect(halfFor(5)).toBe(MIN_HALF);
    expect(halfFor(60)).toBeCloseTo(57);
    expect(halfFor(1000)).toBe(MAX_HALF);
  });

  it('snaps the center to whole shadow texels in the light’s view plane', () => {
    const size = 2048;
    const half = 60;
    const texel = (2 * half) / size;
    const a = snapToTexels(new Vector3(96.3, 2, 101.7), SUN, half, size);
    const b = snapToTexels(new Vector3(96.3 + texel * 0.3, 2, 101.7), SUN, half, size);
    // Moving the view a fraction of a texel either lands on the same texel or a whole one away.
    const x = new Vector3().crossVectors(new Vector3(0, 1, 0), SUN).normalize();
    const y = new Vector3().crossVectors(SUN, x).normalize();
    for (const p of [a, b]) {
      expect(Math.abs(p.dot(x) / texel - Math.round(p.dot(x) / texel))).toBeLessThan(1e-6);
      expect(Math.abs(p.dot(y) / texel - Math.round(p.dot(y) / texel))).toBeLessThan(1e-6);
    }
    // Depth along the light is kept.
    expect(a.dot(SUN)).toBeCloseTo(new Vector3(96.3, 2, 101.7).dot(SUN));
  });

  it('renders once, then holds while nothing changes', () => {
    const cache = new ShadowCache();
    const light = new DirectionalLight();
    expect(step(cache, light, view(96, 96))).toBe('forced');
    for (let i = 0; i < 50; i++) expect(step(cache, light, view(96, 96))).toBeNull();
    expect(cache.renders).toBe(1);
  });

  it('follows the view with hysteresis: a small pan holds, leaving the inner half refits', () => {
    const cache = new ShadowCache();
    const light = new DirectionalLight();
    step(cache, light, view(96, 96));
    const half = cache.halfWidth;
    expect(step(cache, light, view(96 + half * 0.3, 96))).toBeNull();
    expect(step(cache, light, view(96 + half * 0.7, 96))).toBe('view');
    expect(cache.renders).toBe(2);
    // Panning along the light's direction moves nothing it can see.
    const along = SUN.clone().multiplyScalar(half * 3);
    expect(
      step(cache, light, { ...view(0, 0), target: new Vector3(96 + half * 0.7, 0, 96).add(along) }),
    ).toBeNull();
  });

  it('refits when the view no longer fits, or the frustum is far too big', () => {
    const cache = new ShadowCache();
    const light = new DirectionalLight();
    step(cache, light, view(96, 96, 60));
    expect(step(cache, light, view(96, 96, 66))).toBeNull();
    expect(step(cache, light, view(96, 96, 120))).toBe('view');
    expect(step(cache, light, view(96, 96, 30))).toBe('view');
    expect(light.shadow.camera.right).toBeGreaterThanOrEqual(halfFor(30));
  });

  it('renders again when the sun moves more than about half a degree', () => {
    const cache = new ShadowCache();
    const light = new DirectionalLight();
    step(cache, light, view(96, 96));
    const tilt = (a: number) => SUN.clone().applyAxisAngle(new Vector3(0, 1, 0), a);
    expect(step(cache, light, view(96, 96, 60, tilt(SUN_EPSILON * 0.5)))).toBeNull();
    expect(step(cache, light, view(96, 96, 60, tilt(SUN_EPSILON * 3)))).toBe('sun');
  });

  it('renders for a content change, a new map size and a forced render', () => {
    const cache = new ShadowCache();
    const light = new DirectionalLight();
    step(cache, light, view(96, 96));
    expect(step(cache, light, view(96, 96), true)).toBe('content');
    expect(step(cache, light, view(96, 96, 60, SUN, 4096))).toBe('size');
    cache.force();
    expect(step(cache, light, view(96, 96))).toBe('forced');
    expect(cache.renders).toBe(4);
  });

  it('places the light along the sun from the snapped center', () => {
    const cache = new ShadowCache();
    const light = new DirectionalLight();
    step(cache, light, view(100, 80));
    const dir = light.position.clone().sub(light.target.position).normalize();
    expect(dir.distanceTo(SUN)).toBeLessThan(1e-6);
    expect(light.target.position.distanceTo(new Vector3(100, 0, 80))).toBeLessThan(0.2);
  });
});

describe('V4A: the sun inside its disc, with a shadow map of its own', () => {
  it('turns the sun by the disc point, up to the radius at its rim', () => {
    const r = 2 * (Math.PI / 180);
    expect(discDirection(SUN, [0, 0], r).angleTo(SUN)).toBeCloseTo(0, 9);
    for (const p of [
      [1, 0],
      [0, -1],
      [0.6, 0.8],
    ] as const) {
      const d = discDirection(SUN, p, r);
      expect(d.length()).toBeCloseTo(1, 9);
      expect(d.angleTo(SUN)).toBeCloseTo(r, 6);
    }
    expect(discDirection(SUN, [0.5, 0], r).angleTo(SUN)).toBeCloseTo(Math.atan(0.5 * Math.tan(r)), 6);
    // Straight overhead still has a disc.
    expect(discDirection(new Vector3(0, 1, 0), [1, 0], r).angleTo(new Vector3(0, 1, 0))).toBeCloseTo(r, 6);
  });

  it('swaps in a map of its own for the sample and puts the cached one and the light back', () => {
    const cache = new ShadowCache();
    const light = new DirectionalLight();
    light.shadow.mapSize.set(2048, 2048);
    const sun = new SampleSun();
    // Nothing to follow before the first render.
    expect(sun.begin(light, cache, SUN)).toBe(false);
    step(cache, light, view(40, 40, 60, SUN, 2048));
    const plain = light.shadow;
    const pos = light.position.clone();
    const target = light.target.position.clone();
    const renders = cache.renders;
    const dir = discDirection(SUN, [1, 0], 0.05);
    expect(sun.begin(light, cache, dir)).toBe(true);
    expect(light.shadow).not.toBe(plain);
    expect(light.shadow.mapSize.x).toBe(2048);
    expect(light.shadow.bias).toBe(plain.bias);
    // The light shines from the sample's direction, about the same frustum.
    const shining = light.position.clone().sub(light.target.position).normalize();
    expect(shining.angleTo(dir)).toBeCloseTo(0, 6);
    expect(light.shadow.camera.right).toBe(cache.halfWidth);
    expect(cache.renders).toBe(renders);
    sun.end(light);
    expect(light.shadow).toBe(plain);
    expect(light.position.equals(pos)).toBe(true);
    expect(light.target.position.equals(target)).toBe(true);
    sun.dispose();
  });
});
