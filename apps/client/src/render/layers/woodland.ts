import { kitById } from '@qoti/art';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE } from '@qoti/sim';
import { BufferGeometry, PerspectiveCamera, type Material } from 'three';
import { ChunkDirt } from '../chunkDirt';
import { createWorldEnv, nearOf, type WorldEnv } from '../env';
import {
  addInstance,
  emptyScatterChunk,
  ScatterField,
  type PoolLevel,
  type ScatterChunk,
  type ScatterKind,
} from '../scatter';
import { ShapePool } from '../shapePool';
import { SurfaceTiles, surfaceY } from '../surface';
import {
  createCrownDepthMaterial,
  createCrownMaterial,
  FERN_KIND,
  markKind,
  WOOD_STEP,
} from '../treeMaterial';
import { TREES } from '../treeTable';
import { FEEL, standing, woodlandAt, type WoodLayers } from '../woods';
import { decorClear } from './nearGround';
import type { LayerContext, RenderLayer } from './types';

/**
 * The wood's edge and floor: everything in a wood that is not a tree. Where each thing goes is
 * `woodlandAt` (render/woods.ts), from the map and a hash of the tile; what each is, `kits/woodland.ts`.
 *
 * Two fields. The floor is what lies flat or is a card or three (litter, moss, ferns, bluebells): it
 * casts no shadow and is gone a little past the default view's near half. The thicket is the shrubs of
 * the edge, the foxgloves, the fungi, the logs and stumps: it casts shadows, and its shrubs have a far
 * level, for a wood's edge is seen from the default view. Each level of each field is one draw, however
 * many kinds are in it (`shapePool.ts`). Static, like the trees; what comes and goes with the season is
 * the crown material's business.
 */

interface PlantSpec {
  kit: string;
  /** Shapes it is drawn in, and the first one's seed. */
  variants: number;
  seed: number;
  /** Its kind for the crown material: its leaf, its day to turn and its color when it does. */
  shade: number;
  /** Camera distance (at Medium) where it has shrunk away, and where its far level starts. */
  max: number;
  lod?: number;
}

/** What is a card or three. */
const FLOOR: readonly PlantSpec[] = [
  { kit: 'bluebells', variants: 4, seed: 57, shade: 0, max: 74 },
  { kit: 'bracken', variants: 4, seed: 52, shade: FERN_KIND, max: 86 },
  { kit: 'wood-fern', variants: 4, seed: 53, shade: FERN_KIND, max: 58 },
  { kit: 'wood-moss', variants: 3, seed: 58, shade: 0, max: 44 },
];
/** Litter is a kind for each kind of tree, for its color. */
const LITTER = { variants: 2, seed: 59, max: 48 };

/** What stands up. */
const THICKET: readonly PlantSpec[] = [
  { kit: 'bramble', variants: 3, seed: 51, shade: 0, max: 100, lod: 24 },
  { kit: 'foxglove', variants: 4, seed: 56, shade: 0, max: 78, lod: 24 },
  { kit: 'hawthorn', variants: 3, seed: 55, shade: 6, max: 130, lod: 26 },
  { kit: 'hazel', variants: 3, seed: 54, shade: 5, max: 120, lod: 26 },
  { kit: 'mossy-log', variants: 3, seed: 61, shade: 0, max: 80, lod: 30 },
  { kit: 'root-boulder', variants: 2, seed: 63, shade: 0, max: 80, lod: 30 },
  // Its shapes are its three sorts (the kit's seed by thirds).
  { kit: 'wood-fungi', variants: 3, seed: 60, shade: 0, max: 26 },
  { kit: 'wood-stump', variants: 4, seed: 62, shade: 0, max: 70, lod: 24 },
];

/** Vertices the largest of each has (`woodland.test.ts` holds them to it). */
export const WOODLAND_ROOM = { floor: 36, near: 540, far: 132 } as const;

/** A pooled kind needs no geometry of its own. */
const NONE = new BufferGeometry();

interface Plant {
  id: string;
  spec: Pick<PlantSpec, 'max' | 'lod'>;
  make: (lod: 'high' | 'low') => BufferGeometry;
}

const plantId = (kit: string, variant: number, shade?: number): string =>
  shade === undefined ? `${kit}:${variant}` : `${kit}:${shade}:${variant}`;

function plantsOf(specs: readonly PlantSpec[]): Plant[] {
  return specs.flatMap((spec) =>
    Array.from({ length: spec.variants }, (_, v) => ({
      id: plantId(spec.kit, v),
      spec,
      make: (lod: 'high' | 'low') => {
        const g = kitById.get(spec.kit)!.build({ seed: spec.seed + v * 13, lod });
        markKind(g, spec.shade);
        return g;
      },
    })),
  );
}

/** The floor's kinds: its plants, and the litter of every kind of tree. */
export function floorPlants(): Plant[] {
  const shades = [...new Set(TREES.map((t) => t.shade))].sort((a, b) => a - b);
  const litter = shades.flatMap((shade) =>
    Array.from({ length: LITTER.variants }, (_, v) => ({
      id: plantId('litter', v, shade),
      spec: LITTER,
      make: () => {
        const g = kitById.get('litter')!.build({ seed: LITTER.seed + v * 13 });
        markKind(g, shade);
        return g;
      },
    })),
  );
  return [...plantsOf(FLOOR), ...litter];
}

/** The thicket's kinds. */
export function thicketPlants(): Plant[] {
  return plantsOf(THICKET);
}

const VARIANTS = new Map([...FLOOR, ...THICKET].map((s) => [s.kit, s.variants]));

const kindsOf = (plants: readonly Plant[], shadows: boolean): ScatterKind[] =>
  plants.map((p) => ({
    id: p.id,
    high: NONE,
    maxDistance: p.spec.max,
    ...(p.spec.lod !== undefined ? { lodDistance: p.spec.lod } : {}),
    shadows,
  }));

/** The two fields' instances for one chunk of the map. */
export function buildWoodlandChunk(
  floor: ScatterField,
  thicket: ScatterField,
  tiles: SurfaceTiles,
  L: WoodLayers,
  cx: number,
  cz: number,
  /** Tiles with decor on or next to them (nothing grows there). */
  decor: ReadonlySet<number>,
): { floor: ScatterChunk; thicket: ScatterChunk } {
  const out = {
    floor: emptyScatterChunk(floor.kinds.length),
    thicket: emptyScatterChunk(thicket.kinds.length),
  };
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  for (let z = z0; z < z0 + CHUNK_SIZE; z++)
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      if (decor.has(z * MAP_SIZE + x)) continue;
      const things = woodlandAt(L, x, z);
      if (!things.length) continue;
      // Moss takes the deep wood's logs and stumps as it does its trees.
      const deep = WOOD_STEP * Math.round(standing(L.tree, x, z).deep * 3);
      for (const t of things) {
        const lot = (t.yaw * 7.31) % 1;
        const n = t.kit === 'litter' ? LITTER.variants : VARIANTS.get(t.kit)!;
        const id = plantId(t.kit, t.variant ?? Math.floor(lot * n), t.shade);
        const low = floor.kindIndex(id);
        const kind = low >= 0 ? low : thicket.kindIndex(id);
        if (kind < 0) continue;
        const y = surfaceY(tiles, t.x, t.z);
        // Laid along the slope of the ground.
        const rise = (dx: number, dz: number): number =>
          Math.atan((surfaceY(tiles, t.x + dx, t.z + dz) - surfaceY(tiles, t.x - dx, t.z - dz)) / 0.5);
        const v = 0.88 + ((lot * 5.7) % 1) * 0.2;
        const warm = 0.97 + ((lot * 9.3) % 1) * 0.08;
        addInstance(
          low >= 0 ? out.floor : out.thicket,
          kind,
          t.x,
          y,
          t.z,
          t.yaw,
          t.scale,
          -rise(0, 0.25),
          rise(0.25, 0),
          v * warm + deep,
          v,
          v * (2 - warm),
          1,
        );
      }
    }
  tiles.uncache();
  return out;
}

export function woodlandLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  let fields: { floor: ScatterField; thicket: ScatterField } | null = null;
  let owned: { dispose(): void }[] = [];
  let decor = new Set<number>();
  const dirt = new ChunkDirt();

  /** One pooled level of a field, with materials of its own over its pool. */
  function level(
    world: WorldEnv,
    plants: readonly Plant[],
    lod: 'high' | 'low',
    room: number,
    shadows: boolean,
  ): PoolLevel {
    const shapes = new ShapePool(plants.length, (k) => plants[k]!.make(lod), room);
    const pool = shapes.texture;
    const material: Material = createCrownMaterial(world, { skirt: false, leafFall: true, pool });
    const depthMaterial = shadows ? createCrownDepthMaterial(world, { leafFall: true, pool }) : undefined;
    owned.push(shapes, material);
    if (depthMaterial) owned.push(depthMaterial);
    return { shapes, material, shadows, ...(depthMaterial ? { depthMaterial } : {}) };
  }

  function rebuild(i: number): void {
    if (!ctx || !fields || !tiles) return;
    const built = buildWoodlandChunk(
      fields.floor,
      fields.thicket,
      tiles,
      ctx.mirror.layers,
      i % CHUNKS_PER_SIDE,
      Math.floor(i / CHUNKS_PER_SIDE),
      decor,
    );
    fields.floor.setChunk(i, built.floor);
    fields.thicket.setChunk(i, built.thicket);
  }

  return {
    id: 'woodland',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      const ground = floorPlants();
      const stands = thicketPlants();
      const high = level(env, ground, 'high', WOODLAND_ROOM.floor, false);
      const near = level(env, stands, 'high', WOODLAND_ROOM.near, true);
      const low = level(env, stands, 'low', WOODLAND_ROOM.far, true);
      fields = {
        floor: new ScatterField(c.scene, high.material, kindsOf(ground, false), env, undefined, { high }),
        thicket: new ScatterField(c.scene, near.material, kindsOf(stands, true), env, undefined, {
          high: near,
          low,
        }),
      };
      tiles = new SurfaceTiles(c.mirror);
      decor = decorClear(c.mirror.decor.values());
      dirt.markAll();
      // The start's neighborhood up front, the rest as the camera comes near.
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), 40)) rebuild(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      if (change.decor || change.full) {
        const next = decorClear(ctx!.mirror.decor.values());
        for (const i of [...next, ...decor])
          if (next.has(i) !== decor.has(i))
            dirt.markRect(
              [i % MAP_SIZE, Math.floor(i / MAP_SIZE), i % MAP_SIZE, Math.floor(i / MAP_SIZE)],
              0,
            );
        decor = next;
      }
      for (const layer of ['tree', 'height', 'water', 'terrain', 'road', 'lot', 'occupant'] as const)
        for (const rect of change.rects.get(layer) ?? []) dirt.markRect(rect, FEEL + 1);
    },
    frame() {
      if (!fields || !env || !ctx) return false;
      for (const i of dirt.take(3, nearOf(env, ctx.mirror.meta.startArea))) rebuild(i);
      let drew = false;
      for (const field of [fields.floor, fields.thicket]) {
        field.lodScale = env.detailDistance / 80;
        drew = field.update(env.camera) || drew;
      }
      return drew;
    },
    dispose() {
      fields?.floor.dispose();
      fields?.thicket.dispose();
      for (const o of owned) o.dispose();
      owned = [];
      fields = null;
    },
  };
}
