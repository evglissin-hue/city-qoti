// The green's oak through its years: drawn as itself while it is young, and then by the tree layer with the rest
// of the valley's trees, in the middle of its rail and as wide as the ring they chalked for it.
import { OAK } from '@qoti/content';
import { CHUNK_SIZE, MAP_SIZE, TREE_SPECIES, treeStage, treeValue } from '@qoti/sim';
import { InstancedMesh, Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { Mirror } from '../../../state/mirror';
import { buildTreeChunk } from '../../layers/trees';
import type { LayerContext } from '../../layers/types';
import type { ScatterField } from '../../scatter';
import { SurfaceTiles } from '../../surface';
import { createCrownMaterial } from '../../treeMaterial';
import { createWorldEnv } from '../../env';
import { mindOak, oakOf, standingOak, youngOak } from './hold';
import { YoungOak } from './young';

const [X, Z] = [40, 50];
const TILE = Z * MAP_SIZE + X;
let m: Mirror;

beforeEach(() => {
  m = new Mirror();
  const layer = (fill = 0) => new Uint8Array(MAP_SIZE * MAP_SIZE).fill(fill);
  Object.assign(m.layers, {
    tree: layer(),
    terrain: layer(),
    water: layer(),
    road: layer(),
    height: layer(1),
    lot: layer(),
    occupant: new Uint32Array(MAP_SIZE * MAP_SIZE),
  });
  m.duets.value = {
    now: null,
    over: null,
    ready: [],
    done: [{ act: 'oak', tile: TILE, seats: [0, 1], day: 3 } as never],
  } as never;
});

/** What the tree layer draws of the green, with the oak at a stage: which kinds, and where each stands. */
function drawn(stage: number): { kind: string; at: Matrix4 }[] {
  m.layers.tree[TILE] = treeValue(TREE_SPECIES.oak, stage);
  mindOak(m);
  const kinds: string[] = [];
  const field = {
    kinds: { length: 400 },
    kindIndex: (id: string) => (kinds.includes(id) ? kinds.indexOf(id) : kinds.push(id) - 1),
  } as unknown as ScatterField;
  const chunk = buildTreeChunk(
    field,
    new SurfaceTiles(m),
    m.layers,
    (_x, _z, v) => treeStage(v),
    Math.floor(X / CHUNK_SIZE),
    Math.floor(Z / CHUNK_SIZE),
  );
  return chunk.matrices.flatMap((list, k) =>
    Array.from({ length: list.length / 16 }, (_, i) => ({
      kind: kinds[k]!,
      at: new Matrix4().fromArray(list, i * 16),
    })),
  );
}

describe("the green's oak", () => {
  it.each([0, 1, 2])('is drawn as itself in its season %i, and the woods leave it alone', (stage) => {
    expect(drawn(stage)).toEqual([]);
    expect(youngOak()).toBe(TILE);
    expect(oakOf(m)).toMatchObject({ x: X, z: Z, stage });
  });

  it('is the oak of an open field once it is grown, in its rail, and fills the ring', () => {
    const trees = drawn(3);
    expect(youngOak()).toBe(-1);
    expect(standingOak()).toBe(TILE);
    expect(trees.map((t) => t.kind)).toEqual([`${TREE_SPECIES.oak}:3:0`]);
    const at = new Vector3().setFromMatrixPosition(trees[0]!.at);
    const size = new Vector3().setFromMatrixScale(trees[0]!.at);
    expect([at.x, at.z]).toEqual([X + 0.5, Z + 0.5]);
    // An oak in the open reaches a tile and a bit at the size it is grown.
    expect(size.x * 1.03).toBeCloseTo(OAK.ring, 5);
  });

  it('is nowhere when somebody has felled it', () => {
    m.layers.tree[TILE] = 0;
    mindOak(m);
    expect([youngOak(), standingOak()]).toEqual([-1, -1]);
    expect(oakOf(m)).toBeNull();
  });

  it("is one draw of the woods' own program while it is young, wherever it is stood, and leaves nothing behind", () => {
    const scene = new Scene();
    const env = createWorldEnv(new PerspectiveCamera());
    const oak = new YoungOak({ scene, env } as unknown as LayerContext, 0, true);
    expect(scene.children).toEqual([oak.mesh]);
    expect(oak.mesh).toBeInstanceOf(InstancedMesh);
    expect([oak.mesh.count, oak.mesh.castShadow]).toEqual([1, true]);
    // The woods draw with an instance's tint too: the same program, so an act that begins compiles nothing.
    expect(oak.mesh.instanceColor).not.toBeNull();
    const key = (mat: unknown) => (mat as { customProgramCacheKey(): string }).customProgramCacheKey();
    expect(key(oak.mesh.material)).toBe(key(createCrownMaterial(env)));
    // It is looked for where it stands, with room for its leaves.
    oak.stand(new Matrix4().makeRotationZ(0.3).setPosition(40.5, 1, 50.5));
    const { center, radius } = oak.mesh.boundingSphere!;
    expect(center.distanceTo(new Vector3(40.5, 1.5, 50.5))).toBeLessThan(0.5);
    expect(radius).toBeGreaterThan(0.6);
    oak.dispose();
    expect(scene.children).toEqual([]);
  });
});
