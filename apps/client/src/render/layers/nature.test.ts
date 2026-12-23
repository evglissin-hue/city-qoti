// @vitest-environment happy-dom
// Field hedges and the lawn's ferns: where the nature layer puts them, from the map alone. (What grows at
// the water is waterside.test.ts's.)
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { ScatterField, type ScatterChunk } from '../scatter';
import { SurfaceTiles } from '../surface';
import { buildNatureChunk, CORNER_GAP, fieldHedgeGap, propKinds } from './nature';

const at = (x: number, z: number): number => z * MAP_SIZE + x;

function field(): ScatterField {
  const env = createWorldEnv(new PerspectiveCamera());
  return new ScatterField(new Scene(), new MeshBasicMaterial(), propKinds(1).kinds, env);
}

/** Positions (x, y, z) of a kit's instances in a chunk, every variant. */
function placed(f: ScatterField, chunk: ScatterChunk, kit: string): [number, number, number][] {
  const out: [number, number, number][] = [];
  f.kinds.forEach((k, i) => {
    if (!k.id.startsWith(`${kit}:`)) return;
    const m = chunk.matrices[i]!;
    for (let o = 0; o < m.length; o += 16) out.push([m[o + 12]!, m[o + 13]!, m[o + 14]!]);
  });
  return out;
}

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

describe('ferns', () => {
  it('grow at a wood edge in the country and not on a mown lawn by a home', () => {
    const count = (homes: boolean): number => {
      const m = new Mirror();
      const L = m.layers;
      for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) L.terrain[i] = Terrain.grass;
      // Rows of trees with open grass between them: every open tile has tree neighbors.
      for (let z = 16; z < 32; z += 2) for (let x = 16; x < 32; x++) L.tree[at(x, z)] = 1;
      if (homes) for (let z = 17; z < 32; z += 2) for (let x = 16; x < 32; x += 4) L.occupant[at(x, z)] = 3;
      const f = field();
      const chunk = buildNatureChunk(f, new SurfaceTiles(m), m, 1, 1, new Set(), 30);
      // Under the trees themselves ferns stay (the forest floor); count the open tiles only.
      return placed(f, chunk, 'fern').filter(([x, , z]) => !L.tree[at(Math.floor(x), Math.floor(z))]).length;
    };
    expect(count(false)).toBeGreaterThan(10);
    expect(count(true)).toBe(0);
  });
});
