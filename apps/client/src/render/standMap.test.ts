// The standing map the water mirrors: what is painted where, and the march's budget.
import { MAP_SIZE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  paintStandMap,
  STAND_GLSL,
  STAND_REACH,
  STAND_SIZE,
  STAND_TAPS,
  STAND_TEXELS,
  STAND_TOP,
  StandMap,
  type StandReader,
} from './standMap';

/** A texel: its color (sRGB hex) and how high it stands over the water (bytes). */
const at = (map: Uint8Array, x: number, z: number): { hex: number; up: number } => {
  const o = (Math.floor(z * STAND_TEXELS) * STAND_SIZE + Math.floor(x * STAND_TEXELS)) * 4;
  return { hex: (map[o]! << 16) | (map[o + 1]! << 8) | map[o + 2]!, up: map[o + 3]! };
};
const green = (hex: number): boolean => ((hex >> 8) & 255) > hex >> 16 && ((hex >> 8) & 255) > (hex & 255);

describe('the standing map', () => {
  // A river along x 90 to 96 (the ground under the water line there), a mature oak at (88, 40), a
  // sapling birch at (98, 40), a cottage at (97, 50), a street's bridge at (92, 60) and a path's at (92, 64);
  // an oak a field away at (60, 40).
  const reader: StandReader = {
    tree: (x, z) => (z === 40 ? (x === 88 || x === 60 ? 11 : x === 98 ? 16 : 0) : 0),
    buildings: new Map([[1, { id: 1, def: 'cottage', x: 97, z: 50, rot: 0, stage: 'built' }]]),
    road: (x, z) => (x !== 92 ? 0 : z === 60 ? 3 : z === 64 ? 1 : 0),
    water: (x) => (x >= 90 && x < 96 ? 1 : 0),
  };
  const ground = (x: number) => (x >= 90 && x <= 96 ? -0.3 : 0.4);
  const tint = () => ({ wall: 0xf0e0d0, roof: 0xb04030 });
  const map = paintStandMap(reader, ground, tint);

  it('is four texels a tile and holds the ground above the water, turf green, none over it', () => {
    expect(map.length).toBe(MAP_SIZE * STAND_TEXELS * MAP_SIZE * STAND_TEXELS * 4);
    const bank = at(map, 88.5, 70.5);
    expect(bank.up).toBe(Math.round((0.4 / STAND_TOP) * 255));
    expect(green(bank.hex)).toBe(true);
    expect(at(map, 93.5, 50.5).up).toBe(0);
  });

  it('is painted only where the water can see it', () => {
    expect(at(map, 60.5, 40.5)).toEqual({ hex: 0, up: 0 });
    expect(at(map, 90 - STAND_REACH + 0.5, 20.5).up).toBeGreaterThan(0);
    expect(at(map, 90 - STAND_REACH - 0.5, 20.5).up).toBe(0);
  });

  it('stands a tree in the color of its leaves, taller grown than as a sapling, and nothing beside it', () => {
    const grown = at(map, 88.5, 40.5);
    const sapling = at(map, 98.5, 40.5);
    expect(green(grown.hex)).toBe(true);
    expect(grown.hex).not.toBe(sapling.hex);
    expect(grown.up).toBeGreaterThan(sapling.up);
    expect(sapling.up).toBeGreaterThan(at(map, 98.5, 42.5).up);
    expect(at(map, 88.5, 42.5).up).toBe(Math.round((0.4 / STAND_TOP) * 255));
  });

  it('stands a building in its own colors: walls to the eaves, the roof over them', () => {
    const wall = at(map, 97.4, 50.5);
    const roof = at(map, 97.6, 50.6);
    expect(wall.hex).toBe(0xf0e0d0);
    expect(roof.hex).toBe(0xb04030);
    expect(roof.up).toBeGreaterThan(wall.up);
  });

  it('stands a stone bridge over the water as stone, not foliage, and lets the light under a timber one', () => {
    const b = at(map, 92.5, 60.5);
    expect(b.up).toBeGreaterThan(0);
    expect(green(b.hex)).toBe(false);
    expect(at(map, 92.5, 64.5).up).toBe(0);
  });

  it('paints the same map from the same valley', { tags: ['long'] }, () => {
    expect(paintStandMap(reader, ground, tint)).toEqual(map);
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
        if (before[o] === map.bytes[o] && before[o + 3] === map.bytes[o + 3]) continue;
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
