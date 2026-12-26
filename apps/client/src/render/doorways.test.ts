import { content } from '@qoti/content';
import { entranceTiles, facing, type BuildingView, type ResidentView, type Rot4 } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import type { Mirror } from '../state/mirror';
import { doorwayAt } from './doorways';

const cottage = content.buildingById.get('cottage')!;

/** A town of these buildings, its gate in the west. */
function town(
  buildings: readonly Partial<BuildingView>[],
  residents: readonly Partial<ResidentView>[] = [],
): Mirror {
  return {
    revision: { value: 1 },
    buildings: new Map(buildings.map((b) => [b.id!, b])),
    residents: new Map(residents.map((r) => [r.id!, r])),
    meta: { startArea: [0, 0, 0, 0], valleyGate: [0, 90], flow: 'ns' },
  } as unknown as Mirror;
}

/** The middle of the tile before a building's door. */
function step(x: number, z: number, rot: Rot4): [number, number] {
  const [ex, ez] = entranceTiles(cottage, x, z, rot).entrance;
  const [fx, fz] = facing(rot);
  return [ex + fx + 0.5, ez + fz + 0.5];
}

describe('a doorway', () => {
  it('is found from the tile before it, whichever way the house faces, half a tile on', () => {
    for (const rot of [0, 1, 2, 3] as const) {
      const m = town([{ id: 4, def: 'cottage', x: 50, z: 60, rot }]);
      const [x, z] = step(50, 60, rot);
      const d = doorwayAt(m, 9, x + 0.1, z - 0.1)!;
      const [fx, fz] = facing(rot);
      expect([d.fx, d.fz]).toEqual([fx, fz]);
      expect(d.x).toBeCloseTo(x - fx * 0.5, 6);
      expect(d.z).toBeCloseTo(z - fz * 0.5, 6);
      // Past it is the house.
      const [ex, ez] = entranceTiles(cottage, 50, 60, rot).entrance;
      expect([Math.floor(d.x - fx * 0.4), Math.floor(d.z - fz * 0.4)]).toEqual([ex, ez]);
    }
  });

  it('is not there from out in the road, nor where the town has none', () => {
    const m = town([{ id: 4, def: 'cottage', x: 50, z: 60, rot: 0 }]);
    const [x, z] = step(50, 60, 0);
    expect(doorwayAt(m, 9, x, z + 2)).toBeNull();
    expect(doorwayAt(m, 9, 120, 30)).toBeNull();
    expect(doorwayAt(town([]), 9, x, z)).toBeNull();
  });

  it('is their own where two houses share a step', () => {
    // One faces south and one north, with a tile between their doors.
    const south = entranceTiles(cottage, 50, 60, 0).entrance;
    const across = [0, 1, 2, 3, 4, 5].map((dz) => ({
      id: 5,
      def: 'cottage',
      x: 50,
      z: 62 + dz,
      rot: 2 as Rot4,
    }));
    const other = across.find((b) => {
      const [, ez] = entranceTiles(cottage, b.x, b.z, 2).entrance;
      return ez === south[1] + 2;
    })!;
    const [ox] = entranceTiles(cottage, other.x, other.z, 2).entrance;
    other.x += south[0] - ox;
    const m = town(
      [{ id: 4, def: 'cottage', x: 50, z: 60, rot: 0 }, other],
      [
        { id: 9, homeId: 5, jobId: 0 },
        { id: 11, homeId: 4, jobId: 0 },
      ],
    );
    const [x, z] = step(50, 60, 0);
    expect(doorwayAt(m, 9, x, z)!.fz).toBe(facing(2)[1]);
    expect(doorwayAt(m, 11, x, z)!.fz).toBe(facing(0)[1]);
  });

  it('is the way out of the valley at its gate: over the edge of the map', () => {
    const d = doorwayAt(town([]), 9, 0.5, 90.5)!;
    expect([d.x, d.z, d.fx, d.fz]).toEqual([0, 90.5, 1, -0]);
  });
});
