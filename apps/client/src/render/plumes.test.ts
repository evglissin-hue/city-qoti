import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  MAX_PLUME_PUFFS,
  PLUME_CLIMB,
  PLUME_REACH,
  plumeLean,
  plumePuffs,
  plumesOf,
  plumeThickness,
  plumeTops,
  puffAt,
  PUFFS_PER_PLUME,
  type PlumeStack,
} from './plumes';

describe("a works' plume", () => {
  it('rises from the tall stacks, else the highest chimney, else above the middle of the plot', () => {
    expect(
      plumeTops(
        {
          stacks: [
            [0.4, 2.1, 0],
            [-0.4, 2.1, 0],
          ],
          smoke: [[0, 1, 0]],
        },
        [2, 3],
      ),
    ).toHaveLength(2);
    expect(
      plumeTops(
        {
          smoke: [
            [0.2, 0.9, 0],
            [0.5, 1.4, 0.1],
          ],
        },
        [2, 3],
      ),
    ).toEqual([[0.5, 1.4, 0.1]]);
    const [top] = plumeTops({}, [2, 3]);
    expect(top![0]).toBe(0);
    expect(top![1]).toBeGreaterThan(1);
  });

  it('stands only over a works that smokes today, thicker the more it burned', () => {
    const place = new Matrix4().makeTranslation(30, 2, 40);
    const tops: [number, number, number][] = [[0.5, 2, -0.5]];
    expect(plumesOf(undefined, tops, place)).toEqual([]);
    expect(plumesOf(0, tops, place)).toEqual([]);
    const [thin] = plumesOf(10, tops, place);
    const [full] = plumesOf(100, tops, place);
    expect(thin).toMatchObject({ x: 30.5, y: 4, z: 39.5 });
    expect(full!.thick).toBe(1);
    expect(thin!.thick).toBeGreaterThan(0.3);
    expect(thin!.thick).toBeLessThan(full!.thick);
    expect(plumeThickness(250)).toBe(1);
  });

  it('gives every stack its puffs, spread through the cycle, and keeps the thickest past the cap', () => {
    const one: PlumeStack = { x: 10.5, y: 3, z: 20.5, thick: 0.8 };
    const p = plumePuffs([one]);
    expect(p.count).toBe(PUFFS_PER_PLUME);
    const phases = [...p.puff].filter((_, i) => i % 2 === 0).sort((a, b) => a - b);
    for (let i = 1; i < phases.length; i++)
      expect(phases[i]! - phases[i - 1]!).toBeCloseTo(1 / PUFFS_PER_PLUME, 4);
    expect([...p.stack.slice(0, 4)].map((v) => Math.round(v * 10) / 10)).toEqual([10.5, 3, 20.5, 0.8]);
    const many = Array.from({ length: 40 }, (_, i) => ({ x: i * 3, y: 2, z: 5, thick: i < 20 ? 0.4 : 0.9 }));
    const capped = plumePuffs(many);
    expect(capped.count).toBe(MAX_PLUME_PUFFS);
    const thinKept = [...capped.stack].filter((v, i) => i % 4 === 3 && v < 0.5).length / PUFFS_PER_PLUME;
    expect(thinKept).toBe(MAX_PLUME_PUFFS / PUFFS_PER_PLUME - 20);
    expect(plumePuffs([]).count).toBe(0);
  });

  it('leans the way the wind blows, further in a gale and further the higher it climbs', () => {
    expect(plumeLean(0)).toBeLessThan(plumeLean(1));
    expect(plumeLean(3)).toBe(1);
    expect(plumeLean(undefined)).toBe(plumeLean(1));
    const east = { x: 1, y: 0 };
    const [x0, y0, z0] = puffAt(0, 1, east);
    expect([x0, y0, z0]).toEqual([0, 0, 0]);
    const low = puffAt(0.3, 1, east);
    const high = puffAt(0.9, 1, east);
    expect(high[1]).toBeGreaterThan(low[1]);
    expect(high[0] / high[1]).toBeGreaterThan(low[0] / low[1]);
    expect(high[2]).toBe(0);
    expect(puffAt(1, 1, east)[0]).toBeCloseTo(PLUME_REACH);
    // A still day's plume stands nearly straight and climbs higher.
    const still = puffAt(1, plumeLean(0), east);
    expect(still[1]).toBeGreaterThan(puffAt(1, 1, east)[1]);
    expect(still[1]).toBeLessThanOrEqual(PLUME_CLIMB);
    expect(still[0]).toBeLessThan(still[1] * 0.4);
    // North is -z: a north wind carries it up the map.
    expect(puffAt(1, 1, { x: 0, y: -1 })[2]).toBeLessThan(0);
  });
});
