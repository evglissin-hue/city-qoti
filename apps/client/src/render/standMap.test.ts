// P6D: the standing map the water mirrors: what is painted where, and the march's budget.
import { MAP_SIZE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  paintStandMap,
  STAND_GLSL,
  STAND_SIZE,
  STAND_TAPS,
  STAND_TEXELS,
  STAND_TOP,
  StandMap,
  type StandReader,
} from './standMap';

const at = (map: Uint8Array, x: number, z: number): [number, number, number] => {
  const o = (Math.floor(z * STAND_TEXELS) * STAND_SIZE + Math.floor(x * STAND_TEXELS)) * 4;
  return [map[o]!, map[o + 1]!, map[o + 2]!];
};

describe('the standing map', () => {
  // A river along x 90 to 96 (the ground under the water line there), a mature tree at (80, 40), a
  // sapling at (82, 40), a bridge at (92, 60).
  const reader: StandReader = {
    tree: (x, z) => (z === 40 ? (x === 80 ? 3 : x === 82 ? 8 : 0) : 0),
    buildings: new Map(),
    road: (x, z) => (x === 92 && z === 60 ? 1 : 0),
    water: (x) => (x >= 90 && x < 96 ? 1 : 0),
  };
  const ground = (x: number) => (x >= 90 && x <= 96 ? -0.3 : 0.4);
  const map = paintStandMap(reader, ground);

  it('is four texels a tile and holds the ground above the water, none over it', () => {
    expect(map.length).toBe(MAP_SIZE * STAND_TEXELS * MAP_SIZE * STAND_TEXELS * 4);
    expect(at(map, 50.5, 50.5)[2]).toBe(Math.round((0.4 / STAND_TOP) * 255));
    expect(at(map, 93.5, 50.5)).toEqual([0, 0, 0]);
  });

  it('stands a tree as foliage, taller grown than as a sapling, and nothing beside it', () => {
    const grown = at(map, 80.5, 40.5);
    const sapling = at(map, 82.5, 40.5);
    expect(grown[1]).toBe(255);
    expect(grown[0]).toBeGreaterThan(sapling[0]);
    expect(sapling[0]).toBeGreaterThan(0);
    expect(at(map, 78.5, 40.5)[0]).toBe(0);
  });

  it('stands a bridge over the water as built, not foliage', () => {
    const b = at(map, 92.5, 60.5);
    expect(b[0]).toBeGreaterThan(0);
    expect(b[1]).toBe(0);
  });

  it('paints the same map from the same valley', { tags: ['long'] }, () => {
    expect(paintStandMap(reader, ground)).toEqual(map);
  });

  it('keeps to its budget: one small texture and at most eight taps a pixel, in one loop', () => {
    expect(STAND_SIZE).toBeLessThanOrEqual(1024);
    expect(STAND_TAPS).toBeLessThanOrEqual(8);
    expect(STAND_GLSL.match(/texture\(/g)?.length).toBe(1);
  });

  it(
    'repaints only round a tree that changed, and ends with the map a whole paint would give',
    { tags: ['long'] },
    () => {
      const trees = new Map<number, number>([[40 * MAP_SIZE + 80, 3]]);
      const live: StandReader = { tree: (x, z) => trees.get(z * MAP_SIZE + x) ?? 0, buildings: new Map() };
      const map = new StandMap();
      map.paint(live, ground);
      // Nothing differs: nothing is repainted, whatever the rect says.
      expect(map.repaint(live, [[64, 32, 95, 47]], true)).toBe(0);
      expect(map.repaints).toBe(0);
      const before = map.bytes.slice();
      trees.set(40 * MAP_SIZE + 84, 2);
      // One tree in a whole chunk's rect: its tile and the ring round it, nine tiles of texels.
      expect(map.repaint(live, [[64, 32, 95, 47]], false)).toBe(9 * STAND_TEXELS * STAND_TEXELS);
      expect(map.repaints).toBe(1);
      expect(map.paints).toBe(1);
      let changed = 0;
      for (let o = 0; o < before.length; o += 4) {
        if (before[o] === map.bytes[o] && before[o + 1] === map.bytes[o + 1]) continue;
        changed++;
        const px = (o / 4) % STAND_SIZE;
        const pz = Math.floor(o / 4 / STAND_SIZE);
        expect(Math.abs(px / STAND_TEXELS - 84.5)).toBeLessThan(1.5);
        expect(Math.abs(pz / STAND_TEXELS - 40.5)).toBeLessThan(1.5);
      }
      expect(changed).toBeGreaterThan(0);
      expect(map.bytes).toEqual(paintStandMap(live, ground));
    },
  );
});
