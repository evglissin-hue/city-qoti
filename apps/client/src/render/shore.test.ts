// Which way a fishery builds its stage: out over the side of its footprint the water lies on, however it is
// turned, never the side its road is on; and how far under its boards the river runs.
import type { BuildingView } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { levelY } from './coords';
import { buildingParams, setWaterReader, shoreOf } from './kitGeometry';
import { WATER_Y } from './surface';

const hut = (x: number, z: number, rot: 0 | 1 | 2 | 3): BuildingView =>
  ({ id: 1, def: 'fishery', x, z, rot, stage: 'built' }) as unknown as BuildingView;

afterEach(() => setWaterReader(null));

describe('the shore', () => {
  it('is the side the water is on, in the hut’s own frame, for every turn', () => {
    // A river to the west of the hut: its left as it faces south, its right as it faces north.
    setWaterReader((x) => x < 10);
    expect(shoreOf(hut(10, 20, 0))).toMatch(/^x-\d$/);
    expect(shoreOf(hut(10, 20, 2))).toMatch(/^x\+\d$/);
    // Turned a quarter, the river is behind it or before it; before it is the road's.
    const quarter = [shoreOf(hut(10, 20, 1)), shoreOf(hut(10, 20, 3))];
    expect(quarter.filter((s) => s?.startsWith('z-'))).toHaveLength(1);
    expect(quarter.filter((s) => s === null)).toHaveLength(1);
  });

  it('takes the tile with the most water before it', () => {
    // Only the row the hut's second tile stands on has water at the wall.
    setWaterReader((x, z) => x < 10 && (z === 21 || x < 8));
    expect(shoreOf(hut(10, 20, 0))).toBe('x-1');
  });

  it('says nothing on dry land, and then nothing is said to the kit', () => {
    setWaterReader(() => false);
    expect(shoreOf(hut(10, 20, 0))).toBeNull();
    expect(buildingParams(hut(10, 20, 0))).not.toHaveProperty('shore');
  });

  it('comes with how far down the river runs', () => {
    setWaterReader(
      (x) => x < 10,
      () => 1,
    );
    const p = buildingParams(hut(10, 20, 0));
    expect(p.shore).toMatch(/^x-/);
    expect(p.drop).toBeCloseTo(levelY(1) - WATER_Y, 2);
  });
});
