// The old orchards: the same rows of trees however the map is cut up to ask for them.
import { MAP_SIZE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { ORCHARD_STEP, orchardTreesIn } from './orchards';

describe('the old orchards', () => {
  const all = orchardTreesIn(0, 0, MAP_SIZE, MAP_SIZE);
  const key = (t: { x: number; z: number }): string => `${t.x.toFixed(5)},${t.z.toFixed(5)}`;

  it('are a few dozen trees in a valley, asked for whole or a chunk at a time', () => {
    expect(all.length).toBeGreaterThan(40);
    expect(all.length).toBeLessThan(400);
    const parts: string[] = [];
    for (let z = 0; z < MAP_SIZE; z += 16)
      for (let x = 0; x < MAP_SIZE; x += 16) parts.push(...orchardTreesIn(x, z, x + 16, z + 16).map(key));
    expect(parts.sort()).toEqual(all.map(key).sort());
  });

  it('stand in rows a wide step apart, a tree missing here and there', () => {
    let company = 0;
    for (const t of all) {
      const near = all
        .filter((o) => o !== t)
        .map((o) => Math.hypot(o.x - t.x, o.z - t.z))
        .sort((a, b) => a - b);
      expect(near[0]!).toBeGreaterThan(ORCHARD_STEP * 0.6);
      if (near[0]! < ORCHARD_STEP * 1.4) company++;
    }
    expect(company / all.length).toBeGreaterThan(0.85);
  });
});
