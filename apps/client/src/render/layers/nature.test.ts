// @vitest-environment happy-dom
// The fields' hedges: where the nature layer puts them, from the map alone. (What grows at the water is
// waterside.test.ts's, what grows in the woods woods.test.ts's.)
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { CORNER_GAP, fieldHedgeGap } from './nature';

const at = (x: number, z: number): number => z * MAP_SIZE + x;

describe('a field hedge', () => {
  it('often stops short at a corner and has gaps along its run, but stands along most of it', () => {
    const L = new Mirror().layers;
    for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) L.terrain[i] = Terrain.grass;
    // Fields 6 x 4 in a grid, two tiles of grass between them.
    const fields: [number, number][] = [];
    for (let fz = 10; fz < 110; fz += 6)
      for (let fx = 10; fx < 110; fx += 8) {
        fields.push([fx, fz]);
        for (let z = fz; z < fz + 4; z++)
          for (let x = fx; x < fx + 6; x++) L.terrain[at(x, z)] = Terrain.field;
      }
    let corners = 0;
    let cornerGaps = 0;
    let runs = 0;
    let runGaps = 0;
    for (const [fx, fz] of fields)
      for (let x = fx; x < fx + 6; x++) {
        // The grass tile north of the field, facing south onto it.
        const gap = fieldHedgeGap(L.terrain, x, fz - 1, 0, 1);
        if (x === fx || x === fx + 5) {
          corners++;
          if (gap) cornerGaps++;
        } else {
          runs++;
          if (gap) runGaps++;
        }
      }
    console.log(`field hedges: ${cornerGaps}/${corners} corners open, ${runGaps}/${runs} along the run`);
    expect(cornerGaps / corners).toBeGreaterThan(CORNER_GAP - 0.15);
    expect(runGaps / runs).toBeGreaterThan(0.08);
    expect(runGaps / runs).toBeLessThan(0.5);
  });
});
