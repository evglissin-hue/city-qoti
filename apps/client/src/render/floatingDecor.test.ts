// A floating piece rides the water's surface; everything else stands on the ground or the bed.
import { ROWING_BOAT_DRAFT } from '@qoti/art';
import { content } from '@qoti/content';
import { TILE_FP } from '@qoti/sim';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { decorMatrix, FLOATING_DECOR } from './kitGeometry';
import { groundY, WATER_Y, type SurfaceReader } from './surface';

/** A flat valley at level 2 with a pool five tiles wide in the middle of it. */
const pool: SurfaceReader = {
  height: () => 2,
  water: (x, z) => (x >= 10 && x <= 14 && z >= 10 && z <= 14 ? 2 : 0),
  occupant: () => 0,
};
const yOf = (x: number, z: number, def?: string): number =>
  new Vector3().setFromMatrixPosition(
    decorMatrix(
      pool as unknown as Parameters<typeof decorMatrix>[0],
      x * TILE_FP,
      z * TILE_FP,
      0,
      undefined,
      def,
    ),
  ).y;

describe('floating decor', () => {
  it('floats the rowing boat at its draft on water, and stands it on the ground ashore', () => {
    expect(groundY(pool, 12.5, 12.5)).toBeLessThan(WATER_Y - 0.2);
    expect(yOf(12.5, 12.5, 'rowing-boat')).toBeCloseTo(WATER_Y - ROWING_BOAT_DRAFT);
    expect(yOf(30.5, 30.5, 'rowing-boat')).toBe(groundY(pool, 30.5, 30.5));
    expect(yOf(30.5, 30.5, 'rowing-boat')).toBeGreaterThan(WATER_Y);
  });

  it('leaves a mooring post and the reeds standing on the bed', () => {
    for (const def of ['mooring-post', 'reed-bed', undefined])
      expect(yOf(12.5, 12.5, def)).toBe(groundY(pool, 12.5, 12.5));
  });

  it('names only pieces that may be set on water', () => {
    for (const id of FLOATING_DECOR.keys()) expect(content.decorById.get(id)?.onWater, id).toBe(true);
  });
});
