import { describe, expect, it } from 'vitest';
import { Ear, EAR_LAG } from './ear';

const at = (x: number, distance = 20) => ({ x, z: 0, yaw: 0.4, distance });

describe('the ear', () => {
  it('comes along after the camera and settles where it looks', () => {
    const ear = new Ear();
    expect(ear.step(at(10), 0)).toEqual(at(10));
    const first = ear.step(at(24), 0.5);
    expect(first.x).toBeGreaterThan(10);
    expect(first.x).toBeLessThan(16);
    let x = first.x;
    for (let t = 1; t <= EAR_LAG * 5; t += 0.5) {
      const now = ear.step(at(24), t).x;
      expect(now).toBeGreaterThan(x);
      x = now;
    }
    expect(x).toBeCloseTo(24, 0);
  });

  it('hears nothing of a glance away and back', () => {
    const ear = new Ear();
    ear.step(at(0), 0);
    ear.step(at(14), 0.5);
    const back = ear.step(at(0), 1);
    expect(back.x).toBeLessThan(3.5);
  });

  it('rises and comes down by the ratio, facing as the camera does', () => {
    const ear = new Ear();
    ear.step(at(0, 80), 0);
    const down = ear.step({ ...at(0, 5), yaw: 2 }, EAR_LAG * Math.LN2);
    expect(down.distance).toBeCloseTo(20, 5);
    expect(down.yaw).toBe(2);
  });

  it('is at once at the far side of the valley, and knows how far that is from high up', () => {
    const ear = new Ear();
    ear.step(at(0), 0);
    expect(ear.step(at(90), 0.5).x).toBe(90);
    const high = new Ear();
    high.step(at(0, 160), 0);
    expect(high.step(at(90, 160), 0.5).x).toBeLessThan(60);
  });
});
