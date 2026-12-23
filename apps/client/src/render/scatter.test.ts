// A field's levels: near ones as meshes of their own, far ones and the farthest from pools, a draw each, and
// nothing that flickers between two of them while the camera breathes.
import { MAP_SIZE } from '@qoti/sim';
import {
  BoxGeometry,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  type InstancedMesh,
  type BufferGeometry,
} from 'three';
import { describe, expect, it } from 'vitest';
import { createWorldEnv } from './env';
import { addInstance, emptyScatterChunk, ScatterField } from './scatter';
import { ShapePool } from './shapePool';

const Z = MAP_SIZE / 2;
const [SWAP, FROM] = [30, 70];

/** A row of one kind along x, an instance a chunk, seen from its west end. */
function row(at: readonly number[]) {
  const scene = new Scene();
  const pool = (): ShapePool => new ShapePool(1, () => new BoxGeometry(1, 1, 1).toNonIndexed(), 64);
  const [low, afar] = [pool(), pool()];
  const material = new MeshBasicMaterial();
  const field = new ScatterField(
    scene,
    material,
    [{ id: 'tree', high: new BoxGeometry(1, 1, 1), lodDistance: SWAP, shadows: true }],
    createWorldEnv(new PerspectiveCamera()),
    undefined,
    { low: { shapes: low, material }, afar: { shapes: afar, material, from: FROM } },
  );
  const chunks = new Map<number, ReturnType<typeof emptyScatterChunk>>();
  for (const x of at) {
    const i = Math.floor(Z / 16) * (MAP_SIZE / 16) + Math.floor(x / 16);
    const chunk = chunks.get(i) ?? emptyScatterChunk(1);
    addInstance(chunk, 0, x, 0, Z, 0, 1, 0, 0, 1, 1, 1);
    chunks.set(i, chunk);
  }
  for (const [i, c] of chunks) field.setChunk(i, c);
  const look = (x: number): { high: number; low: number; afar: number } => {
    const camera = new PerspectiveCamera(70, 1, 0.1, 600);
    camera.position.set(x, 0.5, Z);
    camera.lookAt(x + 10, 0.5, Z);
    camera.updateMatrixWorld();
    field.invalidate();
    field.update(camera);
    const d = field.drawn.get('tree')!;
    return { high: d.high, low: d.low - d.afar, afar: d.afar };
  };
  const meshes = (): InstancedMesh<BufferGeometry>[] =>
    scene.children.filter(
      (o) => (o as InstancedMesh).isInstancedMesh && o.visible,
    ) as InstancedMesh<BufferGeometry>[];
  return { field, look, meshes };
}

describe('a field with three levels', () => {
  it('draws what is near as itself, what is far from one pool and what is farther from another', () => {
    const { look, meshes } = row([20, 60, 100, 140]);
    expect(look(2)).toEqual({ high: 1, low: 1, afar: 2 });
    expect(meshes().map((m) => m.count)).toEqual(expect.arrayContaining([1, 1, 2]));
    // Walked up to, each comes into its own.
    expect(look(118)).toMatchObject({ low: 0, afar: 0 });
  });

  it('keeps an instance at its level a little either side of where the farthest takes over', () => {
    const { look } = row([100]);
    expect(look(100 - FROM - 3).afar).toBe(1);
    expect(look(100 - FROM + 3).afar).toBe(1);
    expect(look(100 - FROM + 10).afar).toBe(0);
    expect(look(100 - FROM - 3).afar).toBe(0);
    expect(look(100 - FROM - 10).afar).toBe(1);
  });

  it('brings both swaps nearer on a preset that sees less far', () => {
    const { field, look } = row([20, 60]);
    expect(look(2)).toEqual({ high: 1, low: 1, afar: 0 });
    field.lodScale = 0.5;
    expect(look(2)).toEqual({ high: 0, low: 1, afar: 1 });
  });
});
