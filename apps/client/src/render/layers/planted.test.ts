// @vitest-environment happy-dom
// The planted layer: what grows in the pieces and on the lots of a chunk, where its kit puts it, once, whichever
// chunk the kit itself stands in.
import { CLIMB, HEDGE_PART, type Planted } from '@qoti/art';
import { BufferGeometry, MeshBasicMaterial, Matrix4, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { createWorldEnv } from '../env';
import { PLANT_POOLS, poolPlants } from '../planting';
import { chunkOf, PlantingBoard } from '../plantingBoard';
import { ScatterField, type ScatterChunk } from '../scatter';
import { buildPlantedChunk } from './planted';

const field = (): ScatterField =>
  new ScatterField(
    new Scene(),
    new MeshBasicMaterial(),
    PLANT_POOLS.flatMap(poolPlants).map((p) => ({ id: p.id, high: new BufferGeometry(), shadows: false })),
    createWorldEnv(new PerspectiveCamera()),
  );
const plant = (id: string, x: number, more: Partial<Planted> = {}): Planted => ({
  id,
  at: [x, 0, 0],
  yaw: 0,
  size: 1,
  seed: 5,
  ...more,
});

/** The plants of a chunk as [kind and shape, the matrix]. */
const drawn = (f: ScatterField, c: ScatterChunk): [string, Matrix4][] =>
  f.kinds.flatMap((k, i) => {
    const m = c.matrices[i]!;
    return Array.from({ length: m.length / 16 }, (_, n): [string, Matrix4] => [
      k.id,
      new Matrix4().fromArray(m, n * 16),
    ]);
  });

describe('the planted layer', () => {
  it('draws every plant once, in the chunk it stands in', () => {
    const f = field();
    const board = new PlantingBoard();
    const at = new Matrix4().makeTranslation(47.5, 2, 40);
    board.set('lot:1', { woody: [plant('apple', 0), plant('pear', 2)], sown: [] }, at, 3);
    const here = drawn(f, buildPlantedChunk(f, board, chunkOf(47.5, 40)));
    const there = drawn(f, buildPlantedChunk(f, board, chunkOf(49.5, 40)));
    expect(here.map(([id]) => id.split(':')[0])).toEqual(['apple']);
    expect(there.map(([id]) => id.split(':')[0])).toEqual(['pear']);
    expect(there[0]![1].elements[12]).toBeCloseTo(49.5, 5);
    expect(there[0]![1].elements[13]).toBeCloseTo(2, 1);
  });

  it('turns with its kit, takes the shape it is asked for and draws a hedge out along its run', () => {
    const f = field();
    const board = new PlantingBoard();
    const at = new Matrix4().makeRotationY(Math.PI / 2).setPosition(40, 0, 40);
    board.set(
      'decor:1',
      {
        woody: [
          plant('hedge-box', 1, { shape: HEDGE_PART.length, stretch: 1.4 }),
          plant('climbing-rose', 0, { shape: CLIMB.fan, size: 0.5 }),
        ],
        sown: [],
      },
      at,
    );
    const out = new Map(drawn(f, buildPlantedChunk(f, board, chunkOf(40, 40))));
    const hedge = out.get(`hedge-box:${HEDGE_PART.length}`)!;
    // (A quarter turn about +y takes the kit's x to the valley's -z.)
    expect(hedge.elements[12]).toBeCloseTo(40, 4);
    expect(hedge.elements[14]).toBeCloseTo(39, 4);
    const size = (m: Matrix4, column: number): number =>
      Math.hypot(...[0, 1, 2].map((k) => m.elements[column * 4 + k]!));
    expect(size(hedge, 0)).toBeCloseTo(1.4, 3);
    expect(size(hedge, 1)).toBeCloseTo(1, 3);
    expect(size(out.get(`climbing-rose:${CLIMB.fan}`)!, 1)).toBeCloseTo(0.5, 3);
  });

  it('knows nothing of a plant it has no pool for', () => {
    const f = field();
    const board = new PlantingBoard();
    board.set('a', { woody: [plant('triffid', 0)], sown: [] }, new Matrix4());
    expect(drawn(f, buildPlantedChunk(f, board, chunkOf(0, 0)))).toHaveLength(0);
  });
});
