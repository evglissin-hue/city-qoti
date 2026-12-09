import { content } from '@qoti/content';
import { entranceTiles, MAP_SIZE, type BuildingView, type StreetView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { streetOf, type StreetReads } from './dressStreet';

const home = (id: number, x: number, z: number, def = 'cottage'): BuildingView =>
  ({ id, def, x, z, rot: 0, stage: 'built' }) as unknown as BuildingView;

function front(b: BuildingView): [number, number] {
  const { front: f } = entranceTiles(content.buildingById.get(b.def)!, b.x, b.z, 0);
  return [f[0], f[1]];
}

function reads(buildings: BuildingView[], roads: Set<number>, streets: StreetView[] = []): StreetReads {
  return {
    buildings: new Map(buildings.map((b) => [b.id, b])),
    streets: new Map(streets.map((s) => [s.id, s])),
    road: (x, z) => (roads.has(z * MAP_SIZE + x) ? 3 : 0),
  };
}

describe('streetOf (P9H, Dress the whole street)', () => {
  const a = home(1, 10, 10);
  const b = home(2, 13, 10);
  const c = home(3, 16, 10);
  const [, fz] = front(a);
  const road = new Set<number>();
  for (let x = 8; x <= 20; x++) road.add(fz * MAP_SIZE + x);

  it('takes every home whose door opens onto the same run of road, this one first', () => {
    const far = home(4, 30, 10);
    const shop = { ...home(5, 19, 10), def: 'workshop' } as BuildingView;
    const street: StreetView = {
      id: 9,
      name: 'Mill Lane',
      generated: 'Mill Lane',
      anchor: fz * MAP_SIZE + 8,
      tiles: [...road].sort((p, q) => p - q),
    };
    const g = streetOf(reads([a, b, c, far, shop], road, [street]), b);
    expect(g.homes).toEqual([2, 1, 3]);
    expect(g.name).toBe('Mill Lane');
  });

  it('a road broken in two is two streets', () => {
    const broken = new Set(road);
    broken.delete(fz * MAP_SIZE + front(b)[0] + 1);
    expect(streetOf(reads([a, b, c], broken), a).homes).toEqual([1, 2]);
    expect(streetOf(reads([a, b, c], broken), c).homes).toEqual([3]);
  });

  it('off the road, the row beside it facing the same way, short gaps only', () => {
    const d = home(4, 26, 10);
    const g = streetOf(reads([a, b, c, d], new Set()), a);
    expect(g.homes).toEqual([1, 2, 3]);
    expect(g.name).toBeNull();
    expect(streetOf(reads([a, b, c, d], new Set()), d).homes).toEqual([4]);
  });

  it('leaves sites under construction alone', () => {
    const site = { ...home(6, 13, 10), stage: 'construction' } as BuildingView;
    expect(streetOf(reads([a, site, c], road), a).homes).toEqual([1, 3]);
  });
});
