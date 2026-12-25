import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, TILE_FP } from '@qoti/sim';
import { PerspectiveCamera } from 'three';
import { ChunkDirt } from '../chunkDirt';
import { createWorldEnv, nearOf, type WorldEnv } from '../env';
import { PlantField, plantId, plantsOf, type Plant, type PlantSpec } from '../plants';
import { addInstance, emptyScatterChunk, type ScatterChunk, type ScatterField } from '../scatter';
import { GROUND_FELT, SurfaceTiles, surfaceY } from '../surface';
import { FERN_KIND, WOOD_STEP } from '../treeMaterial';
import { TREES } from '../treeTable';
import { FEEL, standing, woodlandAt, type WoodLayers } from '../woods';
import { decorClear } from './nearGround';
import { ringTile } from './riddle';
import type { LayerContext, RenderLayer } from './types';

/**
 * The wood's edge and floor: everything in a wood that is not a tree. Where each thing goes is
 * `woodlandAt` (render/woods.ts), from the map and a hash of the tile; what each is, `kits/woodland.ts`.
 *
 * Two fields. The floor is what lies flat or is a card or three (litter, moss, ferns, bluebells): it
 * casts no shadow and is gone a little past the default view's near half. The thicket is the shrubs of
 * the edge, the foxgloves, the fungi, the logs and stumps: it casts shadows, and its shrubs have a far
 * level, for a wood's edge is seen from the default view. Each level of each field is one draw, however
 * many kinds are in it (`plants.ts`). Static, like the trees; what comes and goes with the season is the
 * crown material's business.
 */

/** What is a card or three. */
const FLOOR: readonly PlantSpec[] = [
  { kit: 'bluebells', variants: 4, seed: 57, shade: 0, max: 74 },
  { kit: 'bracken', variants: 4, seed: 52, shade: FERN_KIND, max: 86 },
  { kit: 'wood-fern', variants: 4, seed: 53, shade: FERN_KIND, max: 58 },
  { kit: 'wood-moss', variants: 3, seed: 58, shade: 0, max: 44 },
];
/** Litter is a plant for each kind of tree (`litter:<kind>`), for its color. */
const LITTER = { kit: 'litter', variants: 2, seed: 59, max: 48 } as const;
const litterKit = (shade: number): string => `litter:${shade}`;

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
export const WOODLAND_ROOM = { floor: { high: 36 }, thicket: { high: 540, low: 132 } } as const;

/** The floor's kinds: its plants, and the litter of every kind of tree. */
export function floorPlants(): Plant[] {
  const shades = [...new Set(TREES.map((t) => t.shade))].sort((a, b) => a - b);
  return [
    ...plantsOf(FLOOR),
    ...shades.flatMap((shade) =>
      plantsOf([{ ...LITTER, shade }]).map((p, v) => ({ ...p, id: plantId(litterKit(shade), v) })),
    ),
  ];
}

/** The thicket's kinds. */
export function thicketPlants(): Plant[] {
  return plantsOf(THICKET);
}

const VARIANTS = new Map([...FLOOR, ...THICKET].map((s) => [s.kit, s.variants]));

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
        // A lot of its own from the way it is turned (which can be a negative angle).
        const lot = (((t.yaw * 7.31) % 1) + 1) % 1;
        const n = VARIANTS.get(t.kit) ?? LITTER.variants;
        const kit = t.shade === undefined ? t.kit : litterKit(t.shade);
        const id = plantId(kit, t.variant ?? Math.floor(lot * n));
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
  let floor: PlantField | null = null;
  let thicket: PlantField | null = null;
  let decor = new Set<number>();
  /** Where somebody dances a ring into the grass this season (layers/riddle.ts), or -1: kept clear as decor is. */
  let ring = -1;
  const dirt = new ChunkDirt();

  function rebuild(i: number): void {
    if (!ctx || !floor || !thicket || !tiles) return;
    const built = buildWoodlandChunk(
      floor.field,
      thicket.field,
      tiles,
      ctx.mirror.layers,
      i % CHUNKS_PER_SIDE,
      Math.floor(i / CHUNKS_PER_SIDE),
      decor,
    );
    floor.field.setChunk(i, built.floor);
    thicket.field.setChunk(i, built.thicket);
  }

  /** Decor and the ring keep the ground clear: the tiles that changed are planted again, or cleared. */
  function clearDecor(): void {
    const kept: { fx: number; fz: number }[] = [...ctx!.mirror.decor.values()];
    if (ring >= 0) kept.push({ fx: (ring % MAP_SIZE) * TILE_FP, fz: Math.floor(ring / MAP_SIZE) * TILE_FP });
    const next = decorClear(kept);
    for (const i of [...next, ...decor])
      if (next.has(i) !== decor.has(i))
        dirt.markRect([i % MAP_SIZE, Math.floor(i / MAP_SIZE), i % MAP_SIZE, Math.floor(i / MAP_SIZE)], 0);
    decor = next;
  }

  return {
    id: 'woodland',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      floor = new PlantField(c.scene, env, floorPlants(), WOODLAND_ROOM.floor, false);
      thicket = new PlantField(c.scene, env, thicketPlants(), WOODLAND_ROOM.thicket, true);
      tiles = new SurfaceTiles(c.mirror);
      decor = decorClear(c.mirror.decor.values());
      dirt.markAll();
      // The start's neighborhood up front, the rest as the camera comes near.
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), 40)) rebuild(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      if (change.decor || change.full) clearDecor();
      for (const layer of ['tree', 'height', 'water', 'terrain', 'road', 'lot', 'occupant'] as const)
        for (const rect of change.rects.get(layer) ?? [])
          dirt.markRect(rect, Math.max(FEEL + 1, GROUND_FELT));
    },
    frame() {
      if (!floor || !thicket || !env || !ctx) return false;
      const danced = ringTile(ctx.mirror.riddle.peek()?.scene);
      if (danced !== ring) {
        ring = danced;
        clearDecor();
      }
      for (const i of dirt.take(3, nearOf(env, ctx.mirror.meta.startArea))) rebuild(i);
      let drew = false;
      for (const { field } of [floor, thicket]) {
        field.lodScale = env.detailDistance / 80;
        drew = field.update(env.camera) || drew;
      }
      return drew;
    },
    dispose() {
      floor?.dispose();
      thicket?.dispose();
    },
  };
}
