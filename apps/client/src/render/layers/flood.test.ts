// The flood: how it rises and falls with the event, and how far it reaches.
import { Flags, MAP_SIZE, Water } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { floodLevel, floodReach } from './flood';

const N = MAP_SIZE;

describe('the flood', () => {
  it('rises, stands and falls away with its event, and is nothing before and after', () => {
    expect(floodLevel(0)).toBe(0);
    expect(floodLevel(1)).toBe(0);
    expect(floodLevel(0.5)).toBe(1);
    let last = 0;
    for (let t = 0.01; t < 0.25; t += 0.02) {
      expect(floodLevel(t)).toBeGreaterThan(last);
      last = floodLevel(t);
    }
    expect(floodLevel(0.9)).toBeLessThan(floodLevel(0.7));
  });

  it('stands whole on the floodplain and the river beside it, and runs out within a few tiles', () => {
    const flags = new Uint8Array(N * N);
    // A river at x 60 to 62, and a plain on its east bank from z 40 to 50.
    const water = (x: number, _z: number): number => (x >= 60 && x <= 62 ? Water.river : 0);
    for (let z = 40; z <= 50; z++) for (let x = 63; x <= 66; x++) flags[z * N + x] = Flags.floodplain;
    const { reach, any } = floodReach(flags, water);
    const at = (x: number, z: number): number => reach[z * N + x]!;
    expect(any).toBe(true);
    for (let z = 40; z <= 50; z++) for (let x = 63; x <= 66; x++) expect(at(x, z)).toBe(1);
    expect(at(62, 45)).toBe(1);
    expect(at(61, 45)).toBe(1);
    // Up and down the river it eases to the river's own level, and on the dry side to nothing.
    for (const [x, z, dx, dz] of [
      [61, 52, 0, 1],
      [66, 45, 1, 0],
    ] as const) {
      expect(at(x, z)).toBe(1);
      expect(at(x + dx, z + dz)).toBeLessThan(1);
      expect(at(x + dx, z + dz)).toBeGreaterThan(at(x + dx * 2, z + dz * 2));
      expect(at(x + dx * 4, z + dz * 4)).toBe(0);
    }
  });

  it('is nowhere on a map with no floodplain', () => {
    expect(floodReach(new Uint8Array(N * N), () => 0).any).toBe(false);
  });
});
