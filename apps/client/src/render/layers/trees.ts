import { GROWN_SHAPES, kitById, SHAPE, TREE_YEAR, type TreeShape } from '@qoti/art';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, treeSpecies, treeStage } from '@qoti/sim';
import {
  PerspectiveCamera,
  type BufferGeometry,
  type MeshDepthMaterial,
  type MeshLambertMaterial,
} from 'three';
import { ChunkDirt } from '../chunkDirt';
import { hash2 } from '../coords';
import { createWorldEnv, FIRST_FRAME_RADIUS, nearOf, type WorldEnv } from '../env';
import { patch } from '../ground';
import {
  addInstance,
  emptyScatterChunk,
  ScatterField,
  type ScatterChunk,
  type ScatterKind,
} from '../scatter';
import { ShapePool } from '../shapePool';
import { createCrownDepthMaterial, createCrownMaterial, markKind, WOOD_STEP } from '../treeMaterial';
import { treeDefOf, TREES } from '../treeTable';
import { SurfaceTiles, surfaceY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * Forest: trees from the map's tree layer, instanced with per-chunk culling and a far level in the
 * distance. What a tree looks like is a matter of where it stands (`standing`), as it is in life: alone
 * in a meadow it is wide and whole to the ground; at a wood's edge it leans out and keeps its low boughs
 * on the light's side; in the deep wood it is tall and clean, and the wood's roof is higher there than at
 * its rim. Groves of old trees and younger thickets, a tint and a size of its own for each, and one in
 * about thirty a veteran nobody would mistake for another. All of it from the map and a hash of the tile,
 * so both seats see one valley.
 */

/** Grown shapes a species is drawn in: its five, and its veteran. */
const SHAPES = GROWN_SHAPES + 1;
/** One grown tree in this many is a veteran. */
export const VETERAN_ONE_IN = 30;
/**
 * Camera distance (world units, at Medium) beyond which trees use their far level: a little past where
 * the near one has turned into the same drawing (`SPRAY_REACH`, treeMaterial.ts).
 */
export const TREE_LOD_DISTANCE = 30;
/** A crown this near a building (tiles) keeps to a size that stays off its roof. */
const HOUSE_REACH = 2;

const kindId = (species: number, stage: number, shape: number): string => `${species}:${stage}:${shape}`;

/**
 * Every tree the map can hold as a kind of its own (a species' three young stages and its grown shapes),
 * near, and the pool all of them are drawn from in one mesh when they are far. Each is built when the
 * first of its kind comes into view: a valley has no use for most of them at once.
 */
class TreeKinds {
  readonly kinds: ScatterKind[] = [];
  readonly far: ShapePool;
  private readonly near: (BufferGeometry | null)[] = [];
  private readonly makes: ((lod: 'high' | 'low') => BufferGeometry)[] = [];
  private year = 0;

  constructor(private readonly env: WorldEnv) {
    for (const def of TREES) {
      const kit = kitById.get(def.art.kit)!;
      for (let stage = 0; stage <= 3; stage++)
        for (let shape = 0; shape < (stage === 3 ? SHAPES : 1); shape++) {
          const seed = 17 + shape * 31 + def.species * 7;
          this.makes.push((lod) => {
            // (A near tree carries its whole year.)
            const g = kit.build({
              stage,
              seed,
              lod,
              params: { shape, ...(lod === 'low' ? { year: this.year } : {}) },
            });
            markKind(g, def.shade);
            return g;
          });
          const k = this.near.push(null) - 1;
          const near = (): BufferGeometry => (this.near[k] ??= this.makes[k]!('high'));
          this.kinds.push({
            id: kindId(def.species, stage, shape),
            get high() {
              return near();
            },
            lodDistance: TREE_LOD_DISTANCE,
            shadows: true,
          });
        }
    }
    this.year = this.today();
    this.far = new ShapePool(this.kinds.length, (k) => this.makes[k]!('low'));
  }

  /** What of their year the woods show today (`TREE_YEAR`): leaves, bare boughs, or both while it turns. */
  private today(): number {
    const { x: out, y: down } = this.env.leaf.value;
    return (
      (out > 0 && down < 1 ? TREE_YEAR.leaf : 0) |
      (out < 1 || down > 0 ? TREE_YEAR.bare : 0) |
      (this.env.blossom.value > 0 ? TREE_YEAR.petal : 0) |
      (this.env.berry.value > 0 ? TREE_YEAR.berry : 0)
    );
  }

  /** Builds the far trees again when the year has turned to something they do not have. */
  turn(): boolean {
    const year = this.today();
    if (year === this.year) return false;
    this.year = year;
    this.far.refresh();
    return true;
  }

  dispose(): void {
    for (const g of this.near) g?.dispose();
    this.far.dispose();
  }
}

/** The crown material's `tkind` (the tree table's `shade`; it lives in treeMaterial.ts). */
export { markKind };

/** Where a tree stands among the others. */
export interface Standing {
  /** How deep in a wood: 0 alone or at the very rim to 1 in the heart of one. */
  deep: number;
  /** How much at an edge it is (0 to 1), and the way out of the wood from there (unit, or zero). */
  edge: number;
  ox: number;
  oz: number;
}

/** How far a tree feels its neighbors, in tiles. */
const FEEL = 3;

/** Where a tile stands among the trees, from the tree layer alone. */
export function standing(tree: ArrayLike<number>, x: number, z: number): Standing {
  let n = 0;
  let sx = 0;
  let sz = 0;
  for (let dz = -FEEL; dz <= FEEL; dz++)
    for (let dx = -FEEL; dx <= FEEL; dx++) {
      if (!dx && !dz) continue;
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= MAP_SIZE || nz >= MAP_SIZE || !tree[nz * MAP_SIZE + nx]) continue;
      n++;
      sx += dx;
      sz += dz;
    }
  if (n < 4) return { deep: 0, edge: 0, ox: 0, oz: 0 };
  // Its neighbors' middle lies to one side of a tree at an edge, and round a tree in the wood.
  const off = Math.hypot(sx, sz) / n;
  const edge = Math.min(1, Math.max(0, (off - 0.35) / 0.9));
  const share = n / ((FEEL * 2 + 1) ** 2 - 1);
  return {
    deep: Math.min(1, Math.max(0, (share - 0.3) / 0.38)) * (1 - 0.7 * edge),
    edge,
    ox: off > 0.05 ? -sx / n / off : 0,
    oz: off > 0.05 ? -sz / n / off : 0,
  };
}

/** The shape a grown tree has for where it stands (`SHAPE`), and now and then a veteran's. */
export function shapeAt(at: Standing, x: number, z: number): TreeShape {
  if (hash2(x, z, 71) < 1 / VETERAN_ONE_IN) return SHAPE.veteran;
  const h = hash2(x, z, 7);
  if (at.edge > 0.45)
    return h < 0.62 ? SHAPE.edge : h < 0.78 ? SHAPE.round : h < 0.9 ? SHAPE.open : SHAPE.odd;
  if (at.deep < 0.12) return h < 0.58 ? SHAPE.open : h < 0.86 ? SHAPE.round : SHAPE.odd;
  const tall = 0.18 + 0.5 * at.deep;
  return h < tall ? SHAPE.tall : h < tall + 0.24 ? SHAPE.round : h < tall + 0.38 ? SHAPE.odd : SHAPE.open;
}

/** Tints: warm, cool and plain, a little brighter or darker; and in broad patches a mood they share. */
function tint(x: number, z: number): [number, number, number] {
  const warm = hash2(x, z, 51);
  const mood = patch(x, z, 9, 57) - 0.5;
  const v = 0.8 + hash2(x, z, 53) * 0.3 + mood * 0.16;
  const w = (warm - 0.58) * 0.24 + mood * 0.18;
  return [v * (1 + w), v, v * (1 - w * 1.2)];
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
  for (let z = z0; z < z0 + CHUNK_SIZE; z++) {
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      const v = tree[z * MAP_SIZE + x]!;
      if (!v) continue;
      const species = treeSpecies(v);
      const stage = Math.max(0, Math.min(3, Math.round(stageOf(x, z, v))));
      const at = standing(tree, x, z);
      const shape = stage === 3 ? shapeAt(at, x, z) : 0;
      const kind = field.kindIndex(kindId(species, stage, shape));
      if (kind < 0) continue;
      const [ox, oz] = [at.ox, at.oz];
      const px = x + 0.5 + (hash2(x, z, 1) - 0.5) * 0.56 - ox * at.edge * 0.1;
      const pz = z + 0.5 + (hash2(x, z, 2) - 0.5) * 0.56 - oz * at.edge * 0.1;
      // Groves of the old and thickets of the young, and the roof of a wood higher than its rim.
      const grove = 0.86 + patch(x, z, 7, 61) * 0.34;
      let scale = (0.8 + hash2(x, z, 3) * 0.26) * grove * (1 + at.deep * 0.22);
      // A great tree here and there, head and shoulders out of the roof.
      if (at.deep > 0.5 && stage === 3 && hash2(x, z, 73) < 0.07) scale *= 1.22;
      if (at.deep < 0.05 && at.edge < 0.2) scale *= 1.08;
      if (occupant && nearHouse(occupant, x, z)) scale = Math.min(scale, 1);
      // An edge tree turns its low boughs out of the wood and leans after them a little; the rest stand
      // any way round and all but straight.
      const outward = shape === SHAPE.edge && at.edge > 0;
      const yaw = outward ? Math.atan2(-oz, ox) + (hash2(x, z, 4) - 0.5) * 0.9 : hash2(x, z, 4) * Math.PI * 2;
      const lean = 0.02 + at.edge * 0.05;
      const leanX = at.edge > 0 ? oz * lean : (hash2(x, z, 5) - 0.5) * 0.06;
      const leanZ = at.edge > 0 ? -ox * lean : (hash2(x, z, 6) - 0.5) * 0.06;
      const [r, g, b] = tint(x, z);
      addInstance(
        chunk,
        kind,
        px,
        surfaceY(tiles, px, pz) - 0.02,
        pz,
        yaw,
        scale,
        leanX,
        leanZ,
        r + WOOD_STEP * Math.round(at.deep * 3),
        g,
        b,
        treeDefOf(species)?.glyph.shape === 'column' ? 2.9 : 2.1,
      );
    }
  }
  tiles.uncache();
  return chunk;
}

/** Any building within HOUSE_REACH tiles. */
function nearHouse(occupant: ArrayLike<number>, x: number, z: number): boolean {
  const z0 = Math.max(0, z - HOUSE_REACH);
  const z1 = Math.min(MAP_SIZE - 1, z + HOUSE_REACH);
  const x0 = Math.max(0, x - HOUSE_REACH);
  const x1 = Math.min(MAP_SIZE - 1, x + HOUSE_REACH);
  for (let nz = z0; nz <= z1; nz++)
    for (let nx = x0; nx <= x1; nx++) if (occupant[nz * MAP_SIZE + nx]) return true;
  return false;
}

export function treesLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let field: ScatterField | null = null;
  let trees: TreeKinds | null = null;
  let materials: (MeshLambertMaterial | MeshDepthMaterial)[] = [];
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  const dirt = new ChunkDirt();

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
      trees = new TreeKinds(env);
      const pool = trees.far.texture;
      const material = createCrownMaterial(env);
      const depthMaterial = createCrownDepthMaterial(env, { leafFall: true });
      const far = {
        shapes: trees.far,
        material: createCrownMaterial(env, { pool }),
        depthMaterial: createCrownDepthMaterial(env, { leafFall: true, pool }),
      };
      materials = [material, depthMaterial, far.material, far.depthMaterial];
      field = new ScatterField(c.scene, material, trees.kinds, env, depthMaterial, far);
      tiles = new SurfaceTiles(c.mirror);
      dirt.markAll();
      // Trees near the start are there for the first frame; the rest stream in nearest first.
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), FIRST_FRAME_RADIUS))
        rebuildChunk(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      for (const rect of change.rects.get('tree') ?? []) dirt.markRect(rect, FEEL);
      for (const layer of ['height', 'water', 'occupant'] as const)
        for (const rect of change.rects.get(layer) ?? []) dirt.markRect(rect, 2);
    },
    frame() {
      if (!field || !env) return false;
      if (ctx) for (const i of dirt.take(4, nearOf(env, ctx.mirror.meta.startArea))) rebuildChunk(i);
      field.lodScale = env.detailDistance / 80;
      const turned = trees?.turn() ?? false;
      return field.update(env.camera) || turned;
    },
    dispose() {
      field?.dispose();
      trees?.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
