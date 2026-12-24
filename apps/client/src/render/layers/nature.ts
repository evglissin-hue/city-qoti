import { kitById, SHRUB_BLOOMS } from '@qoti/art';
import { calendar, CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, Terrain, TILE_FP } from '@qoti/sim';
import {
  PerspectiveCamera,
  type BufferGeometry,
  type Material,
  type MeshDepthMaterial,
  type MeshLambertMaterial,
  type MeshStandardMaterial,
} from 'three';
import type { Mirror } from '../../state/mirror';
import { ChunkDirt } from '../chunkDirt';
import { hash2 } from '../coords';
import { createWorldEnv, nearOf, type WorldEnv } from '../env';
import { homeDistance, mownAmount, MOWN, patch } from '../ground';
import { swardOf } from '../sward';
import {
  addInstance,
  createFoliageMaterial,
  emptyScatterChunk,
  ScatterField,
  type ScatterChunk,
  type ScatterKind,
} from '../scatter';
import { yearDay } from '../flora';
import { haymakingOf } from '../haymaking';
import { buildLandChunk, LandField } from '../landField';
import { GROUND_FELT, SurfaceTiles, surfaceY, WATER_Y } from '../surface';
import { StepCache, thinStep } from '../thin';
import { createCrownDepthMaterial, createCrownMaterial } from '../treeMaterial';
import { ringTile } from './riddle';
import type { LayerContext, RenderLayer } from './types';

/**
 * Nature: the small life between things, scattered from the map with a seeded hash (never
 * sim state, the same on both laptops): thickets of flowering shrubs out in the open, the hill's rock and
 * its boulders and anthills (`land.ts`), and on Low, which has no carpet of grass, tufts of it. The flowers
 * and tall grasses are `layers/flora.ts`; what grows in the woods and at their edge is
 * `layers/woodland.ts`, what grows at the water `layers/waterside.ts`. Nothing grows on roads, under
 * buildings or around decor.
 * Small props fade out with the quality preset's detail distance.
 */

interface PropSpec {
  kit: string;
  variants: number;
  /** Camera distance (at Medium) where the prop has shrunk away, and where the low mesh starts. */
  max: number;
  lod?: number;
  shadows: boolean;
}

/** The green bushes, and after them one variant for each shrub that flowers (`SHRUB_BLOOMS`). */
const GREEN_BUSHES = 2;

const PROPS: readonly PropSpec[] = [
  { kit: 'bush', variants: GREEN_BUSHES + SHRUB_BLOOMS.length, max: 140, lod: 60, shadows: true },
  { kit: 'grass-tuft', variants: 2, max: 72, lod: 40, shadows: false },
  { kit: 'hedgerow', variants: 3, max: 200, lod: 60, shadows: true },
  { kit: 'meadow-tuft', variants: 3, max: 72, lod: 40, shadows: false },
];

/** How thick the noise must be for a thicket of flowering shrubs to stand in open country. */
const THICKET = 0.74;
/** Of the shrubs in one, how many are young, and how many have grown into one mass with two more. */
const YOUNG = 0.5;
const GROWN_IN = 0.15;

/** Spots tried on an open tile (the tuft count wanted is spread over them). */
const TUFT_TRIES = 6;

const PROP_BY_KIT = new Map(PROPS.map((p) => [p.kit, p]));

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** How far in from the field's edge a field hedge stands, on average (tiles from the tile's middle). */
const FIELD_HEDGE_IN = 0.36;
/** The chance a field hedge stops short at a corner, and the noise under which it has a gap. */
export const CORNER_GAP = 0.65;
const HEDGE_HOLE = 0.27;

/**
 * Whether a field's hedge has a gap on this tile's side (dx, dz) facing the field: at a run's
 * end (a corner of the field) it mostly stops short, and along the run it comes and goes in soft
 * stretches. A pure function of the map and the tile, as everything in this layer.
 */
export function fieldHedgeGap(
  terrain: ArrayLike<number>,
  x: number,
  z: number,
  dx: number,
  dz: number,
): boolean {
  const field = (tx: number, tz: number): boolean =>
    tx >= 0 && tz >= 0 && tx < MAP_SIZE && tz < MAP_SIZE && terrain[tz * MAP_SIZE + tx] === Terrain.field;
  // Along the edge: the neighbors a quarter turn from the field, if they face the field too.
  const on = (s: number): boolean =>
    field(x + dz * s + dx, z + dx * s + dz) && !field(x + dz * s, z + dx * s);
  if ((!on(1) || !on(-1)) && hash2(x * 4 + dx + 2, z * 4 + dz + 2, 168) < CORNER_GAP) return true;
  return patch(x + dx * 0.5, z + dz * 0.5, 3.5, 169) < HEDGE_HOLE;
}

/** The deciduous props, whose near geometry thins with the season (their kits read `params.thin`). */
const DECIDUOUS_PROPS = new Set(['bush', 'hedgerow']);

/** A dev or ?debug session logs each thinning swap. */
const logSwaps =
  typeof location !== 'undefined' && (import.meta.env?.DEV === true || location.search.includes('debug'));

/** The props that are foliage of leaf cards (`params.cards`), drawn with the crown material. */
const CARD_PROPS = new Set(['bush', 'hedgerow']);

export function propKinds(
  thin: number,
  crown?: { material: Material; depthMaterial: Material },
): {
  kinds: ScatterKind[];
  /** The shapes that thin with the season, near and (a bush's) far. */
  caches: (StepCache<BufferGeometry> | null)[];
  lows: (StepCache<BufferGeometry> | null)[];
  owned: BufferGeometry[];
} {
  const kinds: ScatterKind[] = [];
  const caches: (StepCache<BufferGeometry> | null)[] = [];
  const lows: (StepCache<BufferGeometry> | null)[] = [];
  const owned: BufferGeometry[] = [];
  for (const p of PROPS) {
    const kit = kitById.get(p.kit)!;
    for (let v = 0; v < p.variants; v++) {
      const seed = 101 + v * 13;
      const carded = crown !== undefined && CARD_PROPS.has(p.kit);
      const cards: Record<string, number> = {
        ...(carded ? { cards: 1 } : {}),
        ...(p.kit === 'bush' && v >= GREEN_BUSHES ? { bloom: v - GREEN_BUSHES } : {}),
      };
      const cache = DECIDUOUS_PROPS.has(p.kit)
        ? new StepCache<BufferGeometry>((t) => kit.build({ seed, params: { thin: t, ...cards } }))
        : null;
      const high = cache ? cache.get(thin) : kit.build({ seed, params: cards });
      if (!cache) owned.push(high);
      const lower =
        carded && p.kit === 'bush'
          ? new StepCache<BufferGeometry>((t) =>
              kit.build({ seed, lod: 'low', params: { thin: t, ...cards } }),
            )
          : null;
      const low = lower
        ? lower.get(thin)
        : p.lod !== undefined
          ? kit.build({ seed, lod: 'low', params: cards })
          : undefined;
      if (low && !lower) owned.push(low);
      caches.push(cache);
      lows.push(lower);
      kinds.push({
        id: `${p.kit}:${v}`,
        high,
        ...(low ? { low, lodDistance: p.lod } : {}),
        maxDistance: p.max,
        shadows: p.shadows,
        ...(carded ? crown : {}),
      });
    }
  }
  return { kinds, caches, lows, owned };
}

class Placer {
  constructor(
    private readonly field: ScatterField,
    private readonly chunk: ScatterChunk,
    private readonly tiles: SurfaceTiles,
  ) {}

  put(
    kit: string,
    x: number,
    z: number,
    salt: number,
    scale = 1,
    sink = 0,
    tint: [number, number, number] = [1, 1, 1],
    at?: { y?: number; yaw?: number },
    variant?: number,
  ): void {
    const spec = PROP_BY_KIT.get(kit)!;
    const v = variant ?? Math.floor(hash2(Math.floor(x * 7), Math.floor(z * 7), salt) * spec.variants);
    const kind = this.field.kindIndex(`${kit}:${v}`);
    const y = at?.y ?? surfaceY(this.tiles, x, z) - sink * scale;
    const yaw = at?.yaw ?? hash2(Math.floor(x * 11), Math.floor(z * 11), salt + 1) * Math.PI * 2;
    addInstance(this.chunk, kind, x, y, z, yaw, scale, 0, 0, tint[0], tint[1], tint[2], 0.4);
  }
}

export function buildNatureChunk(
  field: ScatterField,
  tiles: SurfaceTiles,
  mirror: Mirror,
  cx: number,
  cz: number,
  /** Tiles with decor on or next to them (nothing grows there). */
  decorTiles: ReadonlySet<number>,
  /** Tiles of the meadow carpet's reach (`env.meadowCarpet`); above 0 it replaces the grass tufts. */
  carpet = 0,
): ScatterChunk {
  const chunk = emptyScatterChunk(field.kinds.length);
  const L = mirror.layers;
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  const place = new Placer(field, chunk, tiles);
  const at = (x: number, z: number) => z * MAP_SIZE + x;
  const inMap = (x: number, z: number) => x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE;
  for (let z = z0; z < z0 + CHUNK_SIZE; z++) {
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      const i = at(x, z);
      if (L.water[i] || L.road[i] || L.occupant[i]) continue;
      if (decorTiles.has(i)) continue;
      const terrain = L.terrain[i]!;
      if (terrain === Terrain.field) continue;
      // Hedgerows along the edges this tile shares with a field, just inside this tile. P8F:
      // never a neat box: the hedge often stops short of a corner, comes and goes in gaps, rises
      // and dips along its run, and stands a little in or out from the field's edge.
      for (const [dx, dz] of SIDES) {
        if (!inMap(x + dx, z + dz) || L.terrain[at(x + dx, z + dz)] !== Terrain.field) continue;
        const hh = (salt: number) => hash2(x * 4 + dx + 2, z * 4 + dz + 2, salt);
        if (hh(160) > 0.88) continue;
        if (fieldHedgeGap(L.terrain, x, z, dx, dz)) continue;
        const ex = hash2(x, z, 163) - 0.5;
        const back = FIELD_HEDGE_IN + (patch(x + dz * 0.5, z + dx * 0.5, 3, 164) - 0.5) * 0.2 + ex * 0.06;
        // Along the edge (a quarter turn from the field): a small slide, so neighbors do not line up.
        const slide = (hh(165) - 0.5) * 0.22;
        const hx = x + 0.5 + dx * back + dz * slide;
        const hz = z + 0.5 + dz * back + dx * slide;
        const tall = 0.72 + patch(x, z, 4, 166) * 0.55 + hh(162) * 0.12;
        place.put('hedgerow', hx, hz, 161, tall, 0, [1, 1, 1], {
          yaw: (dx !== 0 ? Math.PI / 2 : 0) + (hh(167) - 0.5) * 0.3,
        });
      }
      let wet = 0;
      let roadSide = 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!(dx || dz) || !inMap(x + dx, z + dz)) continue;
          const j = at(x + dx, z + dz);
          if (L.water[j]) wet++;
          if (L.road[j] || L.occupant[j]) roadSide++;
        }
      }
      const h = (salt: number) => hash2(x, z, salt);
      const spot = (salt: number): [number, number] => [
        x + 0.12 + h(salt) * 0.76,
        z + 0.12 + h(salt + 1) * 0.76,
      ];
      const greenBush = (px: number, pz: number, salt: number, scale: number): void =>
        place.put('bush', px, pz, salt, scale, 0, [1, 1, 1], undefined, h(salt + 1000) < 0.5 ? 0 : 1);
      const warm = patch(x, z, 9, 3);
      const grassTint: [number, number, number] = [0.94 + warm * 0.14, 1, 0.9 + (1 - warm) * 0.1];

      // A wood's floor and the shrubs of its edge are the woodland layer's (render/woods.ts).
      if (L.tree[i]) continue;

      switch (terrain) {
        case Terrain.rock:
          if (carpet === 0 && h(98) < 0.35) place.put('grass-tuft', ...spot(99), 100, 0.9, 0, grassTint);
          break;
        case Terrain.mountain:
          break;
        case Terrain.sand: {
          // The river's sandy bank is drawn as grass down to the water (shingle only on a
          // bend's outside, at the waterline): short tufts, a little sparser than the field above.
          const [px, pz] = spot(111);
          if (h(110) < 0.45 && surfaceY(tiles, px, pz) > WATER_Y + 0.03)
            place.put('grass-tuft', px, pz, 112, 0.85 + h(117) * 0.3, 0, grassTint, undefined, 1);
          break;
        }
        default: {
          // Open grass and meadow: tufts clump with a soft noise (its flowers are layers/flora.ts).
          const clump = patch(x, z, 4, 120);
          // About 5 tufts on a meadow tile and 2 to 3 on plain grass, clumped by the noise; lawns
          // near homes a touch sparser and neat. Tall fluffy tufts stand where the ground paints
          // long grass (the same weight as the ground shader), a few among wild grass; short ones
          // elsewhere.
          const mown = mownAmount(homeDistance(L.occupant, x, z));
          const long = swardOf(L).hay[i]! * (1 - mown);
          const tall = long + (1 - mown) * (1 - long) * 0.5;
          const want = (2.5 + long * 2.5) * (0.75 + clump * 0.5) * (1 - mown * 0.2) + (roadSide ? 0.6 : 0);
          for (let k = 0; k < (carpet > 0 ? 0 : TUFT_TRIES); k++) {
            if (h(200 + k * 6) >= want / TUFT_TRIES) continue;
            const [px, pz] = spot(201 + k * 6);
            // On a bank, no tuft below the waterline.
            if (wet && surfaceY(tiles, px, pz) < WATER_Y + 0.03) continue;
            if (h(203 + k * 6) < tall)
              place.put('meadow-tuft', px, pz, 204 + k * 6, 0.9 + h(205 + k * 6) * 0.6, 0, grassTint);
            else place.put('grass-tuft', px, pz, 204 + k * 6, 0.8 + h(205 + k * 6) * 0.6, 0, grassTint);
          }
          if (h(139) < 0.015) greenBush(...spot(140), 141, 0.6 + h(142) * 0.4);
          // Out in the open, clear of the village: thickets of gorse, hawthorn or wild rose, each
          // thicket one kind.
          if (mown < 0.1 && !roadSide && !wet) {
            const thicket = patch(x, z, 6, 171);
            if (thicket > THICKET && h(172) < 0.38) {
              const kind = Math.floor(patch(x, z, 26, 173) * 2.99 * 1.6) % SHRUB_BLOOMS.length;
              const variant = h(177) < 0.72 ? GREEN_BUSHES + kind : Math.floor(h(178) * GREEN_BUSHES);
              const old = h(179) >= YOUNG;
              const size =
                (0.85 + (thicket - THICKET) * 3.2 + h(176) * 0.35) * (old ? 1.05 : 0.46 + 0.26 * h(180));
              const [px, pz] = spot(174);
              place.put('bush', px, pz, 175, size, 0, [1, 1, 1], undefined, variant);
              // Here and there three have grown into one mass (within the tile, whatever lies next to it).
              if (old && h(181) < GROWN_IN / (1 - YOUNG))
                for (const side of [-1, 1]) {
                  const a = h(182) * Math.PI + side * 1.1;
                  const by = (v: number, way: number, base: number): number =>
                    Math.min(base + 0.94, Math.max(base + 0.06, v + way * side * 0.36 * size));
                  place.put(
                    'bush',
                    by(px, Math.cos(a), x),
                    by(pz, Math.sin(a), z),
                    183 + side,
                    size * (0.62 + 0.24 * h(185 + side)),
                    0,
                    [1, 1, 1],
                    undefined,
                    variant,
                  );
                }
            }
          }
        }
      }
    }
  }
  tiles.uncache();
  return chunk;
}

const chunkOf = (tile: number): number =>
  Math.floor(Math.floor(tile / MAP_SIZE) / CHUNK_SIZE) * CHUNKS_PER_SIDE +
  Math.floor((tile % MAP_SIZE) / CHUNK_SIZE);
const chunkRect = (i: number): [number, number, number, number] => {
  const [x, z] = [(i % CHUNKS_PER_SIDE) * CHUNK_SIZE, Math.floor(i / CHUNKS_PER_SIDE) * CHUNK_SIZE];
  return [x, z, x + CHUNK_SIZE - 1, z + CHUNK_SIZE - 1];
};

export function natureLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let field: ScatterField | null = null;
  let land: LandField | null = null;
  let material: MeshStandardMaterial | null = null;
  let crownMaterial: MeshLambertMaterial | null = null;
  let crownDepth: MeshDepthMaterial | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  const dirt = new ChunkDirt();
  /** Decor positions by chunk, to rebuild only the chunks whose decor changed. */
  let decorKeys = new Map<number, string>();
  let decorTiles = new Set<number>();
  /** Where somebody dances a ring into the grass this season (layers/riddle.ts), or -1: kept clear as decor is. */
  let ring = -1;
  let caches: (StepCache<BufferGeometry> | null)[] = [];
  let lows: (StepCache<BufferGeometry> | null)[] = [];
  let owned: BufferGeometry[] = [];
  let onScreen = 1;
  let carpet = 0;
  /** The day of the year the hay lies as it was on (`yearDay`). */
  let day = 0;

  /** Decor fingerprints by chunk, and the tiles decor keeps clear (on it and around it). */
  function decorByChunk(): Map<number, string> {
    const out = new Map<number, string>();
    const tiles = new Set<number>();
    decorTiles = tiles;
    if (!ctx) return out;
    const clear = (tx: number, tz: number, key: string): void => {
      const i = Math.floor(tz / CHUNK_SIZE) * CHUNKS_PER_SIDE + Math.floor(tx / CHUNK_SIZE);
      out.set(i, `${out.get(i) ?? ''}${key};`);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = tx + dx;
          const z = tz + dz;
          if (x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE) tiles.add(z * MAP_SIZE + x);
        }
    };
    for (const d of ctx.mirror.decor.values())
      clear(Math.floor(d.fx / TILE_FP), Math.floor(d.fz / TILE_FP), `${d.id}@${d.fx},${d.fz}`);
    if (ring >= 0) clear(ring % MAP_SIZE, Math.floor(ring / MAP_SIZE), 'ring');
    return out;
  }

  /** Decor clears the ground under it: the chunks (and their neighbors) that changed are built again. */
  function clearDecor(): void {
    const next = decorByChunk();
    for (const i of new Set([...next.keys(), ...decorKeys.keys()])) {
      if (next.get(i) === decorKeys.get(i)) continue;
      const cx = (i % CHUNKS_PER_SIDE) * CHUNK_SIZE;
      const cz = Math.floor(i / CHUNKS_PER_SIDE) * CHUNK_SIZE;
      dirt.markRect([cx, cz, cx + CHUNK_SIZE - 1, cz + CHUNK_SIZE - 1], 1);
    }
    decorKeys = next;
  }

  function rebuildChunk(i: number): void {
    if (!ctx || !field || !tiles) return;
    field.setChunk(
      i,
      buildNatureChunk(
        field,
        tiles,
        ctx.mirror,
        i % CHUNKS_PER_SIDE,
        Math.floor(i / CHUNKS_PER_SIDE),
        decorTiles,
        carpet,
      ),
    );
    land?.field.setChunk(
      i,
      buildLandChunk(
        land.field,
        tiles,
        ctx.mirror.layers,
        swardOf(ctx.mirror.layers),
        i % CHUNKS_PER_SIDE,
        Math.floor(i / CHUNKS_PER_SIDE),
        decorTiles,
        haymakingOf(ctx.mirror.layers, swardOf(ctx.mirror.layers)),
        day,
      ),
    );
  }

  return {
    id: 'nature',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      material = createFoliageMaterial(env);
      day = yearDay(env.shown);
      // The renderer sets `env.shown` on its first frame; until then the Mirror's calendar is the
      // best guess (a debug season pin swaps once on that frame).
      const cal = calendar(c.mirror.tick.value);
      onScreen = thinStep(cal.season, cal.day);
      crownMaterial = createCrownMaterial(env, { skirt: false, airy: true });
      crownDepth = createCrownDepthMaterial();
      const made = propKinds(onScreen, { material: crownMaterial, depthMaterial: crownDepth });
      caches = made.caches;
      lows = made.lows;
      owned = made.owned;
      carpet = env.meadowCarpet;
      field = new ScatterField(c.scene, material, made.kinds, env);
      land = new LandField(c.scene, env);
      tiles = new SurfaceTiles(c.mirror);
      decorKeys = decorByChunk();
      dirt.markAll();
      // Small props only show up close, so only the start's neighborhood is built up front.
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), 40)) rebuildChunk(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      for (const layer of ['tree', 'height', 'water', 'occupant', 'road', 'terrain'] as const) {
        for (const rect of change.rects.get(layer) ?? [])
          dirt.markRect(
            rect,
            layer === 'occupant' ? MOWN : layer === 'height' || layer === 'water' ? GROUND_FELT : 1,
          );
      }
      if (change.decor || change.full) clearDecor();
    },
    frame() {
      if (!field || !env) return false;
      // A quality change moves the carpet's reach, and with it where the tufts stand.
      if (env.meadowCarpet !== carpet) {
        carpet = env.meadowCarpet;
        dirt.markAll();
      }
      const danced = ringTile(ctx?.mirror.riddle.peek()?.scene);
      if (danced !== ring) {
        ring = danced;
        clearDecor();
      }
      const now = yearDay(env.shown);
      if (ctx && now !== day) {
        // The hay is cut, raked and carted: the chunks that have any are set out again.
        const haymaking = haymakingOf(ctx.mirror.layers, swardOf(ctx.mirror.layers));
        haymaking.turnTo(now);
        if (haymaking.turned(day, now))
          for (const i of new Set(haymaking.tiles.map(chunkOf))) dirt.markRect(chunkRect(i), 0);
        day = now;
      }
      if (ctx) for (const i of dirt.take(3, nearOf(env, ctx.mirror.meta.startArea))) rebuildChunk(i);
      field.lodScale = env.detailDistance / 80;
      // The season's thinning of hedgerows and bushes, a static-layer event once a day at most.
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
          field!.setGeometry(i, g, lows[i]?.get(step));
        });
        onScreen = step;
        swapped = true;
        if (logSwaps) console.info(`[v2b] nature thinning ${step}: ${built} built, ${reused} reused`);
      }
      const redrew = field.update(env.camera);
      if (land) land.field.lodScale = env.detailDistance / 80;
      return (land?.field.update(env.camera) ?? false) || swapped || redrew;
    },
    dispose() {
      for (const cache of [...caches, ...lows]) if (cache) for (const g of cache.values()) g.dispose();
      for (const g of owned) g.dispose();
      field?.dispose();
      land?.dispose();
      material?.dispose();
      crownMaterial?.dispose();
      crownDepth?.dispose();
    },
  };
}
