// The woodland layer's fields: a kind for everything the rules can ask for, room in the pools for each, and
// a chunk's things on the ground where the rules put them.
// @vitest-environment happy-dom
import { CHUNK_SIZE, MAP_SIZE, Terrain, treeValue } from '@qoti/sim';
import { BufferGeometry, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import type { Plant } from '../plants';
import { ScatterField, type ScatterChunk } from '../scatter';
import { SurfaceTiles, surfaceY } from '../surface';
import { TREES } from '../treeTable';
import { woodlandAt } from '../woods';
import { buildWoodlandChunk, floorPlants, thicketPlants, WOODLAND_ROOM } from './woodland';

const field = (plants: readonly Plant[]): ScatterField =>
  new ScatterField(
    new Scene(),
    new MeshBasicMaterial(),
    plants.map((p) => ({ id: p.id, high: new BufferGeometry(), shadows: false })),
    createWorldEnv(new PerspectiveCamera()),
  );

/** A wood of every species mixed, with bare tiles in it, on rolling ground. */
function valley(): Mirror {
  const m = new Mirror();
  const L = m.layers;
  L.terrain.fill(Terrain.grass);
  for (let z = 0; z < MAP_SIZE; z++)
    for (let x = 0; x < MAP_SIZE; x++) {
      const i = z * MAP_SIZE + x;
      L.height[i] = 3 + ((x >> 4) % 2);
      if (x > 20 && x < 100 && z > 20 && z < 100 && (x * 5 + z * 3) % 4)
        L.tree[i] = treeValue(TREES[(x * 3 + z) % TREES.length]!.species, 3);
    }
  return m;
}

const positions = (f: ScatterField, c: ScatterChunk): string[] =>
  f.kinds.flatMap((k, i) => {
    const m = c.matrices[i]!;
    return Array.from({ length: m.length / 16 }, (_, n) =>
      [k.id.split(':')[0], m[n * 16 + 12]!.toFixed(3), m[n * 16 + 14]!.toFixed(3)].join(' '),
    );
  });

describe('the woodland layer', () => {
  it('has room in its pools for every plant', () => {
    for (const p of floorPlants())
      expect(p.make('high').getAttribute('position').count, p.id).toBeLessThanOrEqual(
        WOODLAND_ROOM.floor.high,
      );
    for (const p of thicketPlants()) {
      expect(p.make('high').getAttribute('position').count, p.id).toBeLessThanOrEqual(
        WOODLAND_ROOM.thicket.high,
      );
      if (p.lod !== undefined)
        expect(p.make('low').getAttribute('position').count, `${p.id} far`).toBeLessThanOrEqual(
          WOODLAND_ROOM.thicket.low,
        );
    }
  });

  it('draws everything the rules put on a chunk, where they put it, once', () => {
    const m = valley();
    const [floor, thicket] = [field(floorPlants()), field(thicketPlants())];
    const tiles = new SurfaceTiles(m);
    for (const [cx, cz] of [
      [1, 1],
      [3, 4],
      [6, 5],
    ] as const) {
      const c = buildWoodlandChunk(floor, thicket, tiles, m.layers, cx, cz, new Set());
      const want: string[] = [];
      for (let z = cz * CHUNK_SIZE; z < (cz + 1) * CHUNK_SIZE; z++)
        for (let x = cx * CHUNK_SIZE; x < (cx + 1) * CHUNK_SIZE; x++)
          for (const t of woodlandAt(m.layers, x, z))
            want.push([t.kit, t.x.toFixed(3), t.z.toFixed(3)].join(' '));
      expect(want.length).toBeGreaterThan(10);
      expect([...positions(floor, c.floor), ...positions(thicket, c.thicket)].sort()).toEqual(want.sort());
      // On the ground, not over it or under it.
      for (const [f, chunk] of [
        [floor, c.floor],
        [thicket, c.thicket],
      ] as const)
        f.kinds.forEach((_, i) => {
          const a = chunk.matrices[i]!;
          for (let o = 0; o < a.length; o += 16)
            expect(a[o + 13]).toBeCloseTo(surfaceY(tiles, a[o + 12]!, a[o + 14]!), 5);
        });
    }
  });

  it('keeps clear of decor', () => {
    const m = valley();
    const [floor, thicket] = [field(floorPlants()), field(thicketPlants())];
    const clear = new Set<number>();
    for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) clear.add(i);
    const c = buildWoodlandChunk(floor, thicket, new SurfaceTiles(m), m.layers, 3, 4, clear);
    expect([...positions(floor, c.floor), ...positions(thicket, c.thicket)]).toEqual([]);
  });
});
