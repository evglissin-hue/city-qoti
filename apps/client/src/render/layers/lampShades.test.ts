import { describe, expect, it } from 'vitest';
import { STANDS } from '../groundPlan';
import type { LightDisc } from '../lightMap';
import { castShades, lampsByCell, litBy } from './lampShades';

const lamp = (x: number, z: number, more: Partial<LightDisc> = {}): LightDisc => ({
  x,
  z,
  radius: 4.4,
  color: 0xffc878,
  intensity: 1.25,
  heart: 0.58,
  ...more,
});
const open = { at: (): number => 0 };
/** A wall along x = 11, taller than any lamp. */
const walled = { at: (x: number): number => (x > 10.94 && x < 11.06 ? 255 : 0) };
const figure = (x: number, z: number): Float32Array => new Float32Array([x, 0, z, 0.28, 0.05]);
/** The shadows of one figure: how long each is, which way it falls, and how dark. */
function shades(
  at: readonly [number, number],
  lamps: LightDisc[],
  plan: { at(x: number, z: number): number } = open,
): { long: number; way: [number, number]; dark: number }[] {
  const out = new Float32Array(8 * 8);
  const n = castShades(figure(...at), 1, lampsByCell(lamps), plan, () => 0, out);
  return Array.from({ length: n }, (_, i) => {
    const s = out.subarray(i * 8, i * 8 + 8);
    const [dx, dz] = [s[3]! - s[0]!, s[5]! - s[2]!];
    const long = Math.hypot(dx, dz);
    return { long, way: [dx / long, dz / long], dark: s[7]! };
  });
}

describe('shadows by lamplight', () => {
  it('fall away from the lamp, longer the farther off it is, and fade with its light', () => {
    const [near, far] = [shades([11, 10], [lamp(10, 10)])[0]!, shades([12, 10], [lamp(10, 10)])[0]!];
    expect(near.way[0]).toBeCloseTo(1, 5);
    expect(near.way[1]).toBeCloseTo(0, 5);
    expect(far.long).toBeGreaterThan(near.long * 1.8);
    expect(far.dark).toBeLessThan(near.dark);
    expect(shades([16, 10], [lamp(10, 10)])).toHaveLength(0);
  });

  it('are two between two lamps, each half as dark, and never more', () => {
    const two = shades([12, 10], [lamp(10.5, 10), lamp(13.5, 10)]);
    expect(two).toHaveLength(2);
    expect(two[0]!.way[0] * two[1]!.way[0]).toBeLessThan(0);
    expect(two[0]!.dark).toBeCloseTo(shades([12, 10], [lamp(10.5, 10)])[0]!.dark / 2, 5);
    expect(shades([12, 10], [lamp(11, 10), lamp(13, 10), lamp(12, 11), lamp(12, 9)])).toHaveLength(2);
  });

  it('are none where a wall keeps the lamp off, and a window throws none', () => {
    expect(litBy(open, lamp(10, 10), 12, 10)).toBe(true);
    expect(litBy(walled, lamp(10, 10), 12, 10)).toBe(false);
    expect(shades([12, 10], [lamp(10, 10)], walled)).toHaveLength(0);
    expect(shades([11, 10], [lamp(10, 10, { toward: [1, 0] })])).toHaveLength(0);
  });

  it('do not mind the post the lamp stands on, nor a kerb the light goes over', () => {
    const post = { at: (x: number): number => (Math.abs(x - 10) < 0.1 ? 255 : 0) };
    expect(litBy(post, lamp(10, 10), 12, 10)).toBe(true);
    const kerb = { at: (x: number): number => (Math.abs(x - 10.6) < 0.1 ? STANDS + 10 : 0) };
    expect(litBy(kerb, lamp(10, 10), 12, 10)).toBe(true);
  });
});
