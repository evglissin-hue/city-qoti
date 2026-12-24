import type { BuildingView, Noticed, WalkRecord } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { MAP_HIGH, MAP_WIDE, wayMap, type MapReads } from './wayMap';

const S = 192;
const road = new Uint8Array(S * S);
for (let x = 30; x < 80; x++) road[50 * S + x] = 1;
for (let z = 40; z < 60; z++) road[z * S + 60] = 1;
const ground: MapReads = {
  layers: { road, tree: new Uint8Array(S * S) },
  buildings: new Map([
    [7, { id: 7, def: 'cottage', x: 52, z: 47, rot: 0 } as BuildingView],
    [8, { id: 8, def: 'cottage', x: 150, z: 150, rot: 0 } as BuildingView],
  ]),
  water: (x, z) => (x > 72 && z > 52 ? 1 : 0),
};
const walk = (way: number[], more: Partial<WalkRecord> = {}): WalkRecord => ({
  day: 4,
  points: [],
  way,
  got: way.length - 1,
  walkers: [0, 1],
  noticed: 0,
  why: 'nine',
  ...more,
});
const east = Array.from({ length: 30 }, (_, i) => 50 * S + 45 + i);
const seen = (id: number, tile: number, by: 0 | 1 | -1, day = 4): Noticed =>
  ({ id, tile, by, day, kind: 'dark' }) as Noticed;
/** Every number of a path that moves or draws to somewhere, as points. */
const points = (d: string): [number, number][] =>
  [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe('the map of a walk', () => {
  it('has the whole of the way in the picture, and both of you on it', () => {
    const map = wayMap(ground, walk(east), [])!;
    expect(map.steps.map((s) => s.by)).toEqual([0, 1]);
    for (const s of map.steps)
      for (const [x, y] of points(s.d)) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(MAP_WIDE);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(MAP_HIGH);
      }
    // Side by side and not on top of each other.
    const [a, b] = map.steps.map((s) => points(s.d)[20]!);
    expect(Math.hypot(a![0] - b![0], a![1] - b![1])).toBeGreaterThan(5);
    expect(map.start.x).toBeLessThan(map.end.x);
  });

  it('fits a way that goes up as well as one that goes across', () => {
    const north = Array.from({ length: 40 }, (_, i) => (90 - i) * S + 60);
    const map = wayMap(ground, walk(north), [])!;
    for (const [, y] of points(map.steps[0]!.d)) {
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(MAP_HIGH);
    }
  });

  it('draws the streets, the houses and the water near it, and nothing from across the valley', () => {
    const map = wayMap(ground, walk(east), [])!;
    expect(map.homes.match(/M/g)).toHaveLength(1);
    expect(map.roads.length).toBeGreaterThan(100);
    expect(map.water.length).toBeGreaterThan(10);
  });

  it('marks what was noticed that evening, where it was, and stops where they went home', () => {
    const map = wayMap(ground, walk(east, { got: 12, walkers: [1], companion: 'Wilf Moss' }), [
      seen(1, east[5]!, 1),
      seen(2, east[9]!, -1),
      seen(3, east[2]!, 0, 3),
    ])!;
    expect(map.marks.map((m) => m.id)).toEqual([1, 2]);
    // The line is rounded a little at its ends, as feet do.
    expect(Math.abs(map.marks[0]!.x - (map.start.x + 5 * map.unit))).toBeLessThan(map.unit / 2);
    expect(Math.abs(map.end.x - (map.start.x + 12 * map.unit))).toBeLessThan(map.unit / 2);
    expect(map.steps.map((s) => s.by)).toEqual([1, -1]);
    expect(wayMap(ground, walk(east, { got: 0 }), [])).toBeNull();
  });
});
