import { kitById } from '@qoti/art';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, treeStage } from '@qoti/sim';
import { treeDefAt } from '../treeTable';
import {
  PerspectiveCamera,
  type BufferGeometry,
  type MeshDepthMaterial,
  type MeshLambertMaterial,
} from 'three';
import { ChunkDirt } from '../chunkDirt';
import { hash2 } from '../coords';
import { createWorldEnv, nearOf, type WorldEnv } from '../env';
import {
  addInstance,
  emptyScatterChunk,
  ScatterField,
  type ScatterChunk,
  type ScatterKind,
} from '../scatter';
import { SurfaceTiles, surfaceY } from '../surface';
import { createCrownDepthMaterial, createCrownMaterial } from '../treeMaterial';
import { markKind } from './trees';
import type { LayerContext, RenderLayer } from './types';

/**
 * P5B: the forest floor. Under the canopy, where a grown tree stands among others (four neighbors or more), last year's leaves lie
 * in ragged patches and a few small sprays of understory stand in them (art kit `forest-floor`: leaf
 * cards, flat and upright, in the crown material). The litter turns with the trees' autumn, so a
 * wood in October stands in its own gold, and the snow covers it. It is a close-up pleasure: it
 * shrinks away past `FLOOR_REACH` (46 tiles at Medium, 23 on Low, where the opening camera draws
 * none of it), casts no shadow and never moves at rest. Seeded from the tile, the same on both
 * laptops.
 */

const VARIANTS = 3;
/** Camera distance (world units, at Medium) beyond which the floor is not drawn. */
export const FLOOR_REACH = 46;
/** The share of forest tiles that carry a patch. */
const FLOOR_SHARE = 0.7;

function floorKinds(): { kinds: ScatterKind[]; owned: BufferGeometry[] } {
  const kit = kitById.get('forest-floor')!;
  const kinds: ScatterKind[] = [];
  const owned: BufferGeometry[] = [];
  // Under evergreens the litter is needles: it keeps its brown through autumn (`tkind` 1). P9G:
  // which litter a species drops is the tree table's `litter`.
  for (const litter of ['leaf', 'needle'] as const)
    for (let v = 0; v < VARIANTS; v++) {
      const high = kit.build({ seed: 41 + v * 17 });
      markKind(high, litter === 'needle' ? 1 : 0);
      owned.push(high);
      kinds.push({ id: `${litter}:${v}`, high, maxDistance: FLOOR_REACH, shadows: false });
    }
  return { kinds, owned };
}

export function buildFloorChunk(
  field: ScatterField,
  tiles: SurfaceTiles,
  tree: ArrayLike<number>,
  stageOf: (x: number, z: number, v: number) => number,
  cx: number,
  cz: number,
): ScatterChunk {
  const chunk = emptyScatterChunk(field.kinds.length);
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  const has = (x: number, z: number) =>
    x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE && tree[z * MAP_SIZE + x]! > 0;
  for (let z = z0; z < z0 + CHUNK_SIZE; z++) {
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      const v = tree[z * MAP_SIZE + x]!;
      if (!v || stageOf(x, z, v) < 2 || hash2(x, z, 211) > FLOOR_SHARE) continue;
      let n = 0;
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && has(x + dx, z + dz)) n++;
      // A lone tree in a meadow keeps its grass; the floor belongs to the wood.
      if (n < 4) continue;
      const px = x + 0.5 + (hash2(x, z, 212) - 0.5) * 0.5;
      const pz = z + 0.5 + (hash2(x, z, 213) - 0.5) * 0.5;
      const variant = Math.floor(hash2(x, z, 214) * VARIANTS);
      const kind = field.kindIndex(`${treeDefAt(v)?.litter ?? 'leaf'}:${variant}`);
      if (kind < 0) continue;
      const value = 0.82 + hash2(x, z, 215) * 0.18;
      addInstance(
        chunk,
        kind,
        px,
        surfaceY(tiles, px, pz),
        pz,
        hash2(x, z, 216) * Math.PI * 2,
        0.95 + hash2(x, z, 217) * 0.5,
        0,
        0,
        value,
        value,
        value,
        0.3,
      );
    }
  }
  tiles.uncache();
  return chunk;
}

export function forestFloorLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let field: ScatterField | null = null;
  let material: MeshLambertMaterial | null = null;
  let depthMaterial: MeshDepthMaterial | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  let owned: BufferGeometry[] = [];
  const dirt = new ChunkDirt();

  function rebuildChunk(i: number): void {
    if (!ctx || !field || !tiles) return;
    const reader = ctx.mirror as { treeStage?(x: number, z: number): number };
    const stageOf = (x: number, z: number, v: number) => reader.treeStage?.(x, z) ?? treeStage(v);
    field.setChunk(
      i,
      buildFloorChunk(
        field,
        tiles,
        ctx.mirror.layers.tree,
        stageOf,
        i % CHUNKS_PER_SIDE,
        Math.floor(i / CHUNKS_PER_SIDE),
      ),
    );
  }

  return {
    id: 'forest-floor',
    shadowless: true,
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      material = createCrownMaterial(env, { skirt: false });
      depthMaterial = createCrownDepthMaterial();
      const made = floorKinds();
      owned = made.owned;
      field = new ScatterField(c.scene, material, made.kinds, env, depthMaterial);
      tiles = new SurfaceTiles(c.mirror);
      dirt.markAll();
      // Only seen close: the start's neighborhood up front, the rest as the camera comes near.
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), 40)) rebuildChunk(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      for (const layer of ['tree', 'height', 'water'] as const)
        for (const rect of change.rects.get(layer) ?? []) dirt.markRect(rect, 2);
    },
    frame() {
      if (!field || !env) return false;
      if (ctx) for (const i of dirt.take(4, nearOf(env, ctx.mirror.meta.startArea))) rebuildChunk(i);
      field.lodScale = env.detailDistance / 80;
      return field.update(env.camera);
    },
    dispose() {
      for (const g of owned) g.dispose();
      field?.dispose();
      material?.dispose();
      depthMaterial?.dispose();
    },
  };
}
