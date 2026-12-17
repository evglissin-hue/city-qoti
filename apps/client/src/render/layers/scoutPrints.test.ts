// P12C: the scout's footprints, two prints a step along his way, none in water.
import { MAP_SIZE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { scoutPrintTriangles } from './scoutPrints';

describe('scout prints', () => {
  it('two prints (four triangles) a step, just above the ground, skipping water', () => {
    const path = [10 * MAP_SIZE + 10, 11 * MAP_SIZE + 10, 12 * MAP_SIZE + 10, 12 * MAP_SIZE + 11];
    const pos = scoutPrintTriangles(path, () => 1);
    expect(pos.length).toBe(3 * 2 * 2 * 3 * 3);
    for (let i = 1; i < pos.length; i += 3) expect(pos[i]).toBeCloseTo(1.035);
    expect(
      scoutPrintTriangles(
        path,
        () => 1,
        () => true,
      ),
    ).toEqual([]);
    expect(scoutPrintTriangles([path[0]!], () => 1)).toEqual([]);
  });
});
