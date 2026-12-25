import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import {
  buildView,
  canPaintRoad,
  createValley,
  defaultSettings,
  entranceTiles,
  type RoadKind,
} from '@qoti/sim';
import { Mirror } from '../state/mirror';
import { atTheDoor, proposeRoute, roadBetween, wayRoundThings } from './route';

describe('road route proposals', () => {
  it('is a single tile when start and end match', () => {
    expect(proposeRoute([4, 4], [4, 4])).toEqual([[4, 4]]);
  });

  it('runs straight along a row or column, in either direction', () => {
    expect(proposeRoute([2, 5], [5, 5])).toEqual([
      [2, 5],
      [3, 5],
      [4, 5],
      [5, 5],
    ]);
    expect(proposeRoute([7, 9], [7, 6])).toEqual([
      [7, 9],
      [7, 8],
      [7, 7],
      [7, 6],
    ]);
  });

  it('bends once, along the longer leg first, with no gaps or repeats', () => {
    const route = proposeRoute([0, 0], [4, -2]);
    expect(route[0]).toEqual([0, 0]);
    expect(route[route.length - 1]).toEqual([4, -2]);
    expect(route[4]).toEqual([4, 0]);
    expect(route).toHaveLength(7);
    for (let i = 1; i < route.length; i++) {
      const [ax, az] = route[i - 1]!;
      const [bx, bz] = route[i]!;
      expect(Math.abs(ax - bx) + Math.abs(az - bz)).toBe(1);
    }
    expect(proposeRoute([0, 0], [1, 5])[1]).toEqual([0, 1]);
  });

  it('stops at the sim limit of 256 tiles', () => {
    expect(proposeRoute([0, 0], [300, 300])).toHaveLength(256);
  });
});

type Tile = [number, number];

/** A piece of open ground in a real valley, with whatever a test builds on it. */
function ground(): { m: Mirror; at: Tile; wall: (tiles: Tile[], layer?: 'occupant' | 'water') => void } {
  const m = new Mirror();
  m.load(buildView(createValley('willow', { ...defaultSettings(), mode: 'standard' })));
  const at: Tile = [60, 60];
  for (const layer of ['height', 'water', 'road', 'occupant', 'tree'] as const)
    for (let z = at[1] - 12; z <= at[1] + 24; z++)
      for (let x = at[0] - 12; x <= at[0] + 24; x++)
        m.layers[layer][z * m.size + x] = layer === 'height' ? 2 : 0;
  for (const [id, d] of m.decor)
    if (Math.abs(d.fx / 256 - at[0]) < 26 && Math.abs(d.fz / 256 - at[1]) < 26) m.decor.delete(id);
  return {
    m,
    at,
    wall: (tiles, layer = 'occupant') => {
      for (const [x, z] of tiles)
        m.layers[layer][(at[1] + z) * m.size + at[0] + x] = layer === 'water' ? 1 : 77;
    },
  };
}
const KIND: RoadKind = 'lane';
const from = ([x, z]: Tile, dx: number, dz: number): Tile => [x + dx, z + dz];

describe('a road that finds its way', () => {
  it('is the run it always was where that can be laid, and as it is bent by hand whatever stands there', () => {
    const { m, at, wall } = ground();
    const b = from(at, 9, 5);
    expect(roadBetween(m, KIND, at, b)).toEqual(proposeRoute(at, b));
    expect(roadBetween(m, KIND, at, b, true)).toEqual(proposeRoute(at, b, true));
    wall([[4, 0]]);
    expect(roadBetween(m, KIND, at, b, false, true)).toEqual(proposeRoute(at, b));
  });

  it('bends the other way before it goes round, and goes round before it gives up', () => {
    const { m, at, wall } = ground();
    const b = from(at, 9, 5);
    wall([[4, 0]]);
    expect(roadBetween(m, KIND, at, b)).toEqual(proposeRoute(at, b, true));
    wall([[0, 3]]);
    const round = roadBetween(m, KIND, at, b);
    expect(canPaintRoad(m, KIND, round).ok).toBe(true);
    expect(round[0]).toEqual(at);
    expect(round.at(-1)).toEqual(b);
    for (const [k, [x, z]] of round.entries())
      if (k) expect(Math.abs(x - round[k - 1]![0]) + Math.abs(z - round[k - 1]![1])).toBe(1);
    // No further than it has to, and with no more bends than that takes: two tiles in the way cost one more bend.
    expect(round).toHaveLength(15);
    const bends = round.filter(
      ([x, z], k) => k > 1 && !(round[k - 2]![0] === x || round[k - 2]![1] === z),
    ).length;
    expect(bends).toBeLessThanOrEqual(2);
    // Walled in on every side, it is the run it was, and red.
    wall([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]);
    expect(wayRoundThings(m, KIND, at, b)).toBeNull();
    expect(roadBetween(m, KIND, at, b)).toEqual(proposeRoute(at, b));
  });

  it('does not wander: a way more than twice as far is not the road that was drawn', () => {
    const { m, at, wall } = ground();
    // A wall of fifteen tiles with four to go: round the end of it is six times as far.
    wall(Array.from({ length: 15 }, (_, k): Tile => [2, k - 7]));
    const b = from(at, 4, 0);
    expect(wayRoundThings(m, KIND, at, b)).toBeNull();
    expect(roadBetween(m, KIND, at, b)).toEqual(proposeRoute(at, b));
  });

  it('never decides on a bridge by itself, and keeps off a cliff', () => {
    const { m, at, wall } = ground();
    const b = from(at, 6, 0);
    // A brook too wide to bridge, with its end within reach.
    wall(
      Array.from({ length: 10 }, (_, k): Tile => [3, k - 4]),
      'water',
    );
    m.layers.height[at[1] * m.size + at[0] + 2] = 6;
    const round = roadBetween(m, KIND, at, b);
    expect(canPaintRoad(m, KIND, round).ok).toBe(true);
    expect(round.some(([x, z]) => m.water(x, z) > 0)).toBe(false);
  });

  it('starts at the door of a building it is dragged from, and ends at the door of one it is dragged to', () => {
    const { m } = ground();
    const hall = [...m.buildings.values()].find((b) => b.def === 'town-hall')!;
    const { front } = entranceTiles(content.buildingById.get('town-hall')!, hall.x, hall.z, hall.rot);
    for (const [dx, dz] of [
      [0, 0],
      [3, 3],
      [1, 2],
    ] as const)
      expect(atTheDoor(m, [hall.x + dx, hall.z + dz])).toEqual(front);
    expect(atTheDoor(m, [60, 60])).toEqual([60, 60]);
  });
});
