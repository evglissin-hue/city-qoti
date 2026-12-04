import { kitById } from '@qoti/art';
import { calendar, CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, treeSpecies, treeStage } from '@qoti/sim';
import {
  Float32BufferAttribute,
  PerspectiveCamera,
  type BufferGeometry,
  type MeshDepthMaterial,
  type MeshStandardMaterial,
} from 'three';
import { ChunkDirt } from '../chunkDirt';
import { hash2 } from '../coords';
import { createWorldEnv, FIRST_FRAME_RADIUS, nearOf, type WorldEnv } from '../env';
import {
  addInstance,
  emptyScatterChunk,
  ScatterField,
  type ScatterChunk,
  type ScatterKind,
} from '../scatter';
import { createCrownDepthMaterial, createCrownMaterial } from '../treeMaterial';
import { SurfaceTiles, surfaceY } from '../surface';
import { StepCache, thinStep } from '../thin';
import type { LayerContext, RenderLayer } from './types';

/**
 * C3D-1 forest: trees from the map's tree layer, instanced with per-chunk culling and a low
 * detail version in the distance. Each tree gets a seeded variant, size, turn, tint and lean:
 * groves of big old trees and younger thickets, smaller trees and an outward lean at the forest's
 * edge, and neighbors huddling into clumps.
 */

const SPECIES_KIT = ['', 'oak', 'birch', 'pine'];
/** Mature trees come in this many shapes per species; young stages in one. */
const VARIANTS = 3;
/** Camera distance (world units, at Medium) beyond which trees use their low detail mesh. */
export const TREE_LOD_DISTANCE = 72;
/** V1C: a tree with no building within this many tiles is forest (far level sooner on Low and Medium). */
export const TOWN_REACH = 6;
/** Decor detail distances below this are Low and Medium (quality.ts: 40 and 80; High 140). */
const FOREST_LOW_BELOW = 100;

function kindId(species: number, stage: number, variant: number): string {
  return `${species}:${stage}:${variant}`;
}

/** V2B: a dev or ?debug session logs each thinning swap. */
const logSwaps =
  typeof location !== 'undefined' && (import.meta.env?.DEV === true || location.search.includes('debug'));

/** V2B: the deciduous kinds' near geometry by thinning step, per kind index (`null` for pines). */
export type TreeStepCaches = (StepCache<BufferGeometry> | null)[];
/** P4E: the far level by thinning step too (a far oak in winter is boughs, not a crown). */
export type TreeLowCaches = (StepCache<BufferGeometry> | null)[];

function treeKinds(thin: number): {
  kinds: ScatterKind[];
  caches: TreeStepCaches;
  lowCaches: TreeLowCaches;
  owned: BufferGeometry[];
} {
  const kinds: ScatterKind[] = [];
  const caches: TreeStepCaches = [];
  const lowCaches: TreeLowCaches = [];
  const owned: BufferGeometry[] = [];
  for (let species = 1; species <= 3; species++) {
    const kit = kitById.get(SPECIES_KIT[species]!)!;
    const pine = species === 3;
    for (let stage = 0; stage <= 3; stage++) {
      const variants = stage === 3 ? VARIANTS : 1;
      for (let v = 0; v < variants; v++) {
        const seed = 17 + v * 31 + species * 7;
        // Pines are evergreen: one geometry. Oak and birch thin; each step is built once.
        const cache = pine
          ? null
          : new StepCache<BufferGeometry>((t) => {
              const g = kit.build({ stage, seed, params: { thin: t } });
              markKind(g, species === 2 ? 2 : 0);
              return g;
            });
        let high: BufferGeometry;
        if (cache) high = cache.get(thin);
        else {
          high = kit.build({ stage, seed });
          markPine(high, true);
          owned.push(high);
        }
        const lowCache = pine
          ? null
          : new StepCache<BufferGeometry>((t) => {
              const g = kit.build({ stage, seed, lod: 'low', params: { thin: t } });
              markKind(g, species === 2 ? 2 : 0);
              return g;
            });
        let low: BufferGeometry;
        if (lowCache) low = lowCache.get(thin);
        else {
          low = kit.build({ stage, seed, lod: 'low' });
          // C5E: pines keep their needles (and their snow) in winter; the shader reads it.
          markPine(low, true);
          owned.push(low);
        }
        caches.push(cache);
        lowCaches.push(lowCache);
        kinds.push({
          id: kindId(species, stage, v),
          high,
          low,
          lodDistance: TREE_LOD_DISTANCE,
          shadows: true,
        });
      }
    }
  }
  return { kinds, caches, lowCaches, owned };
}

/** C5E: the foliage shader's `tkind` attribute (1 for an evergreen, 0 for a deciduous tree). */
export function markPine(g: BufferGeometry, pine: boolean): void {
  markKind(g, pine ? 1 : 0);
}

/** P4E: the crown material's `tkind`: 0 an oak (deciduous), 1 an evergreen, 2 a birch (pale autumn, wild blossom). */
export function markKind(g: BufferGeometry, kind: number): void {
  const n = g.getAttribute('position').count;
  g.setAttribute('tkind', new Float32BufferAttribute(new Float32Array(n).fill(kind), 1));
}

/** Tints: warm, cool and plain, a little brighter or darker. */
function tint(species: number, x: number, z: number): [number, number, number] {
  const warm = hash2(x, z, 51);
  const value = 0.77 + hash2(x, z, 53) * 0.23;
  // Broad patches share a mood, so the forest varies in swathes as well as tree by tree.
  const mood = hash2(x >> 3, z >> 3, 57);
  let r = 1;
  const g = 1;
  let b = 1;
  if (warm < 0.25 || mood < 0.2) {
    r = 1.05;
    b = 0.9;
  } else if (warm > 0.7) {
    r = 0.9;
    b = 1.03;
  }
  const v = species === 3 ? value * 0.94 : value;
  return [r * v, g * v, b * v];
}

export function buildTreeChunk(
  field: ScatterField,
  tiles: SurfaceTiles,
  tree: ArrayLike<number>,
  stageOf: (x: number, z: number, v: number) => number,
  cx: number,
  cz: number,
  occupant?: ArrayLike<number>,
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
      if (!v) continue;
      const species = treeSpecies(v);
      const stage = Math.max(0, Math.min(3, Math.round(stageOf(x, z, v))));
      // Neighbors: how deep in the forest this tree stands, and which way is open.
      let n = 0;
      let ox = 0;
      let oz = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx || dz) && has(x + dx, z + dz)) {
            n++;
            ox += dx;
            oz += dz;
          }
        }
      }
      const edge = 1 - n / 8;
      const jx = (hash2(x, z, 1) - 0.5) * 0.5 + (n ? (ox / n) * 0.14 : 0);
      const jz = (hash2(x, z, 2) - 0.5) * 0.5 + (n ? (oz / n) * 0.14 : 0);
      const px = x + 0.5 + jx;
      const pz = z + 0.5 + jz;
      const grove = 0.86 + hash2(x >> 2, z >> 2, 61) * 0.3;
      const scale = (0.84 + hash2(x, z, 3) * 0.3) * grove * (1 - edge * 0.16);
      // Edge trees lean out towards the light; inner ones only a touch, any way.
      const len = Math.hypot(ox, oz) || 1;
      const leanAmount = 0.02 + edge * 0.07;
      const leanX = n ? (oz / len) * leanAmount : (hash2(x, z, 5) - 0.5) * 0.05;
      const leanZ = n ? (-ox / len) * leanAmount : (hash2(x, z, 6) - 0.5) * 0.05;
      const variant = stage === 3 ? Math.floor(hash2(x, z, 7) * VARIANTS) : 0;
      const kind = field.kindIndex(kindId(species, stage, variant));
      if (kind < 0) continue;
      const [r, g, b] = tint(species, x, z);
      const forest = occupant ? !nearTown(occupant, x, z) : false;
      addInstance(
        chunk,
        kind,
        px,
        surfaceY(tiles, px, pz) - 0.02,
        pz,
        hash2(x, z, 4) * Math.PI * 2,
        scale,
        leanX,
        leanZ,
        r,
        g,
        b,
        1.6,
        forest,
      );
    }
  }
  tiles.uncache();
  return chunk;
}

/** Any building within TOWN_REACH tiles. */
function nearTown(occupant: ArrayLike<number>, x: number, z: number): boolean {
  const z0 = Math.max(0, z - TOWN_REACH);
  const z1 = Math.min(MAP_SIZE - 1, z + TOWN_REACH);
  const x0 = Math.max(0, x - TOWN_REACH);
  const x1 = Math.min(MAP_SIZE - 1, x + TOWN_REACH);
  for (let nz = z0; nz <= z1; nz++)
    for (let nx = x0; nx <= x1; nx++) if (occupant[nz * MAP_SIZE + nx]) return true;
  return false;
}

export function treesLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let field: ScatterField | null = null;
  let material: MeshStandardMaterial | null = null;
  let depthMaterial: MeshDepthMaterial | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  const dirt = new ChunkDirt();
  let caches: TreeStepCaches = [];
  let lowCaches: TreeLowCaches = [];
  let owned: BufferGeometry[] = [];
  let onScreen = 1;

  function rebuildChunk(i: number): void {
    if (!ctx || !field || !tiles) return;
    const reader = ctx.mirror as { treeStage?(x: number, z: number): number };
    const stageOf = (x: number, z: number, v: number) => reader.treeStage?.(x, z) ?? treeStage(v);
    field.setChunk(
      i,
      buildTreeChunk(
        field,
        tiles,
        ctx.mirror.layers.tree,
        stageOf,
        i % CHUNKS_PER_SIDE,
        Math.floor(i / CHUNKS_PER_SIDE),
        ctx.mirror.layers.occupant,
      ),
    );
  }

  return {
    id: 'trees',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      material = createCrownMaterial(env);
      depthMaterial = createCrownDepthMaterial();
      // The renderer sets `env.shown` on its first frame; until then the Mirror's calendar is the
      // best guess (a debug season pin swaps once on that frame).
      const cal = calendar(c.mirror.tick.value);
      onScreen = thinStep(cal.season, cal.day);
      const made = treeKinds(onScreen);
      caches = made.caches;
      lowCaches = made.lowCaches;
      owned = made.owned;
      field = new ScatterField(c.scene, material, made.kinds, env, depthMaterial);
      tiles = new SurfaceTiles(c.mirror);
      dirt.markAll();
      // Trees near the start are there for the first frame; the rest stream in nearest first.
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), FIRST_FRAME_RADIUS))
        rebuildChunk(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      for (const layer of ['tree', 'height', 'water', 'occupant'] as const) {
        // A building changes which trees count as forest for TOWN_REACH tiles around it.
        for (const rect of change.rects.get(layer) ?? [])
          dirt.markRect(rect, layer === 'occupant' ? TOWN_REACH : 2);
      }
    },
    frame() {
      if (!field || !env) return false;
      if (ctx) for (const i of dirt.take(4, nearOf(env, ctx.mirror.meta.startArea))) rebuildChunk(i);
      field.lodScale = env.detailDistance / 80;
      field.forestLow = env.detailDistance < FOREST_LOW_BELOW;
      // V2B: the season's thinning, a static-layer event that can only happen when the day changes.
      const step = thinStep(env.shown.season, env.shown.day);
      let swapped = false;
      if (step !== onScreen) {
        let built = 0;
        let reused = 0;
        caches.forEach((cache, i) => {
          if (!cache) return;
          const before = cache.builds;
          const g = cache.get(step);
          if (cache.builds > before) built++;
          else reused++;
          field!.setGeometry(i, g, lowCaches[i]!.get(step));
        });
        onScreen = step;
        swapped = true;
        if (logSwaps) console.info(`[v2b] trees thinning ${step}: ${built} built, ${reused} reused`);
      }
      const redrew = field.update(env.camera);
      return swapped || redrew;
    },
    dispose() {
      for (const cache of [...caches, ...lowCaches]) if (cache) for (const g of cache.values()) g.dispose();
      for (const g of owned) g.dispose();
      field?.dispose();
      material?.dispose();
      depthMaterial?.dispose();
    },
  };
}
