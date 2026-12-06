import { kitById } from '@qoti/art';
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
import { patch } from '../ground';
import { edgePieces, EdgeKind, onLine, PIECE, type EdgePiece } from '../patchwork';
import {
  addInstance,
  createFoliageMaterial,
  emptyScatterChunk,
  ScatterField,
  type ScatterChunk,
  type ScatterKind,
} from '../scatter';
import { SurfaceTiles, surfaceY } from '../surface';
import { StepCache, thinStep } from '../thin';
import { createCrownDepthMaterial, createCrownMaterial } from '../treeMaterial';
import type { LayerContext, RenderLayer } from './types';

/**
 * P6B: the land around the village. Along the seeded patchwork of old fields (`patchwork.ts`) run
 * hedges (P5B's hedgerow, with the odd hawthorn standing up out of one) and, in stone country,
 * dry-stone walls, each boundary with one gateway. Look only: nothing here is sim state, and every
 * piece gives way to what the players build. A band round every building, road and the start stays
 * open, so the village's own ground is never cluttered.
 */

/** Tiles kept open round a building, a road, and the start area. */
export const CLEAR_HOME = 6;
export const CLEAR_ROAD = 3;
export const CLEAR_START = 6;

/** How far a change can matter: a run cut at one end may lose its anchor a whole line away. */
const REACH = 40;

/** The share of a hedge's pieces that are gaps, and of a wall's that have tumbled. */
const HEDGE_GAP = 0.06;
const WALL_GAP = 0.03;
/** One hedge piece in so many carries a hawthorn, and far fewer a big old one (the hedge's tree). */
const HAWTHORN = 0.07;
const OLD_THORN = 0.045;

interface PieceSpec {
  kit: string;
  variants: number;
  max: number;
  lod: number;
  shadows: boolean;
  /** Foliage of leaf cards that thins with the season (the hedge and the hawthorn). */
  leafy: boolean;
  /** The least it thins to: a field hedge keeps a body of holly and ivy through the winter. */
  keep?: number;
}

const PIECES: readonly PieceSpec[] = [
  { kit: 'bush', variants: 1, max: 220, lod: 70, shadows: true, leafy: true },
  { kit: 'field-gate', variants: 1, max: 105, lod: 45, shadows: false, leafy: false },
  { kit: 'field-wall', variants: 1, max: 105, lod: 45, shadows: false, leafy: false },
  { kit: 'hedgerow', variants: 2, max: 240, lod: 60, shadows: true, leafy: true, keep: 0.25 },
];

export function countrysideKinds(
  thin: number,
  crown?: { material: Material; depthMaterial: Material },
): { kinds: ScatterKind[]; caches: (StepCache<BufferGeometry> | null)[]; owned: BufferGeometry[] } {
  const kinds: ScatterKind[] = [];
  const caches: (StepCache<BufferGeometry> | null)[] = [];
  const owned: BufferGeometry[] = [];
  for (const p of PIECES) {
    const kit = kitById.get(p.kit)!;
    for (let v = 0; v < p.variants; v++) {
      // The nature layer's seeds, so a field hedge is the same plant as a garden one.
      const seed = 101 + v * 13;
      const carded = crown !== undefined && p.leafy;
      const cards: Record<string, number> = carded ? { cards: 1 } : {};
      const cache = p.leafy
        ? new StepCache<BufferGeometry>((t) =>
            kit.build({ seed, params: { thin: Math.max(t, p.keep ?? 0), ...cards } }),
          )
        : null;
      const high = cache ? cache.get(thin) : kit.build({ seed });
      if (!cache) owned.push(high);
      const low = kit.build({ seed, lod: 'low', params: cards });
      owned.push(low);
      caches.push(cache);
      kinds.push({
        id: `${p.kit}:${v}`,
        high,
        low,
        lodDistance: p.lod,
        maxDistance: p.max,
        shadows: p.shadows,
        ...(carded ? crown : {}),
      });
    }
  }
  return { kinds, caches, owned };
}

/** Whether a boundary piece may stand on a tile: open grass, clear of everything built or grown. */
export function pieceAllowed(
  mirror: Mirror,
  tx: number,
  tz: number,
  decorTiles: ReadonlySet<number>,
): boolean {
  if (tx < 1 || tz < 1 || tx >= MAP_SIZE - 1 || tz >= MAP_SIZE - 1) return false;
  const L = mirror.layers;
  const i = tz * MAP_SIZE + tx;
  const terrain = L.terrain[i]!;
  if (terrain !== Terrain.grass && terrain !== Terrain.meadow) return false;
  if (L.water[i] || L.road[i] || L.occupant[i] || L.tree[i] || decorTiles.has(i)) return false;
  const level = L.height[i]!;
  // Not at the water's edge, a tended field's edge (its own hedge stands there) or on a step in
  // the ground. A tree beside the line is welcome: a hedge runs up to it.
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const j = i + dz * MAP_SIZE + dx;
      if (L.water[j] || L.terrain[j] === Terrain.field) return false;
      if (Math.abs(L.height[j]! - level) >= 2) return false;
    }
  const [sx0, sz0, sx1, sz1] = mirror.meta.startArea;
  if (
    tx >= sx0 - CLEAR_START &&
    tx <= sx1 + CLEAR_START &&
    tz >= sz0 - CLEAR_START &&
    tz <= sz1 + CLEAR_START
  )
    return false;
  for (let dz = -CLEAR_HOME; dz <= CLEAR_HOME; dz++) {
    const nz = tz + dz;
    if (nz < 0 || nz >= MAP_SIZE) continue;
    for (let dx = -CLEAR_HOME; dx <= CLEAR_HOME; dx++) {
      const nx = tx + dx;
      if (nx < 0 || nx >= MAP_SIZE) continue;
      const j = nz * MAP_SIZE + nx;
      const d2 = dx * dx + dz * dz;
      if (L.occupant[j] && d2 <= CLEAR_HOME * CLEAR_HOME) return false;
      if (L.road[j] && d2 <= CLEAR_ROAD * CLEAR_ROAD) return false;
    }
  }
  return true;
}

/**
 * Whether a piece belongs to a run that goes somewhere: followed either way along its line, the
 * run reaches the line's own end (a meeting with other lines), a wood or the water before the open
 * band or anything built cuts it. A run cut at both ends would stand alone in the grass as a
 * stroke, so it does not stand at all.
 */
export function anchored(mirror: Mirror, p: EdgePiece, decorTiles: ReadonlySet<number>): boolean {
  const L = mirror.layers;
  const ux = Math.cos(p.yaw) * PIECE;
  const uz = -Math.sin(p.yaw) * PIECE;
  for (const dir of [1, -1])
    for (let n = 1; n < 60; n++) {
      const x = p.x + ux * dir * n;
      const z = p.z + uz * dir * n;
      if (!onLine(p, x, z)) return true;
      const tx = Math.floor(x);
      const tz = Math.floor(z);
      if (pieceAllowed(mirror, tx, tz, decorTiles)) continue;
      if (tx < 1 || tz < 1 || tx >= MAP_SIZE - 1 || tz >= MAP_SIZE - 1) return true;
      // A wood or the water is a fair place for a hedge to end; the open band is not.
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const j = (tz + dz) * MAP_SIZE + tx + dx;
          if (L.tree[j] || L.water[j]) return true;
        }
      break;
    }
  return false;
}

/** What a boundary's piece is: its kit, or null for a gap. Each line has one gateway. */
export function pieceKit(p: EdgePiece): 'hedgerow' | 'field-wall' | 'field-gate' | null {
  const gateway = Math.round((hash2(p.lo, p.hi, 741) - 0.5) * 8);
  if (p.k === gateway) return hash2(p.lo, p.hi, 742) < 0.7 ? 'field-gate' : null;
  const h = hash2(p.lo * 31 + p.k, p.hi, 743);
  if (p.kind === EdgeKind.wall) return h < WALL_GAP ? null : 'field-wall';
  return h < HEDGE_GAP ? null : 'hedgerow';
}

export function buildCountrysideChunk(
  field: ScatterField,
  tiles: SurfaceTiles,
  mirror: Mirror,
  cx: number,
  cz: number,
  decorTiles: ReadonlySet<number>,
): ScatterChunk {
  const chunk = emptyScatterChunk(field.kinds.length);
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  const pieces: EdgePiece[] = [];
  for (let z = z0; z < z0 + CHUNK_SIZE; z++)
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      if (edgePieces(x, z, pieces).length === 0) continue;
      if (!pieceAllowed(mirror, x, z, decorTiles)) continue;
      for (const p of pieces) {
        const kit = pieceKit(p);
        if (!kit || !anchored(mirror, p, decorTiles)) continue;
        const h = (salt: number) => hash2(p.lo * 31 + p.k, p.hi, salt);
        // The piece lies along the ground: its ends at the ground's height, tilted to the slope.
        const ux = Math.cos(p.yaw) * 0.5;
        const uz = -Math.sin(p.yaw) * 0.5;
        const ya = surfaceY(tiles, p.x - ux, p.z - uz);
        const yb = surfaceY(tiles, p.x + ux, p.z + uz);
        const y = (ya + yb) / 2;
        const rise = yb - ya;
        const leanX = -Math.atan(rise * uz * 2);
        const leanZ = Math.atan(rise * ux * 2);
        if (kit === 'hedgerow') {
          // A field hedge stands a little taller than a garden one, each hedge its own green, and
          // its height wanders along the run (tall stretches, laid stretches), so the line is uneven.
          const tone = 0.97 + hash2(p.lo, p.hi, 744) * 0.13;
          const v = Math.floor(h(745) * 2);
          const wander = patch(p.k + hash2(p.lo, p.hi, 750) * 64, p.lo % 97, 5, 751);
          const scale = 0.95 + wander * 0.6 + h(746) * 0.15;
          const kind = field.kindIndex(`hedgerow:${v}`);
          addInstance(
            chunk,
            kind,
            p.x,
            y - 0.01,
            p.z,
            p.yaw,
            scale,
            leanX,
            leanZ,
            tone,
            tone,
            tone * 0.98,
            0.4,
          );
          const thorn = h(747);
          if (thorn < HAWTHORN + OLD_THORN) {
            // The old thorn stands out of the line like a small tree: what makes a hedge read from a hill.
            const old = thorn < OLD_THORN;
            const bush = field.kindIndex('bush:0');
            const size = old ? 2.5 + h(749) * 0.8 : 1.6 + h(749) * 0.6;
            addInstance(
              chunk,
              bush,
              p.x,
              y - 0.02,
              p.z,
              h(748) * 6.283,
              size,
              0,
              0,
              tone * 0.94,
              tone * 0.98,
              tone * 0.9,
              1.2,
            );
          }
        } else if (kit === 'field-wall') {
          const tone = 0.95 + h(746) * 0.08;
          const kind = field.kindIndex('field-wall:0');
          addInstance(chunk, kind, p.x, y - 0.012, p.z, p.yaw, 1.04, leanX, leanZ, tone, tone, tone, 0.4);
        } else {
          const kind = field.kindIndex('field-gate:0');
          addInstance(chunk, kind, p.x, y - 0.005, p.z, p.yaw, 1, leanX, leanZ, 1, 1, 1, 0.4);
        }
      }
    }
  tiles.uncache();
  return chunk;
}

export function countrysideLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let field: ScatterField | null = null;
  let material: MeshStandardMaterial | null = null;
  let crownMaterial: MeshLambertMaterial | null = null;
  let crownDepth: MeshDepthMaterial | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  const dirt = new ChunkDirt();
  let decorTiles = new Set<number>();
  let caches: (StepCache<BufferGeometry> | null)[] = [];
  let owned: BufferGeometry[] = [];
  let onScreen = 1;

  function readDecor(): void {
    const next = new Set<number>();
    if (ctx)
      for (const d of ctx.mirror.decor.values()) {
        const tx = Math.floor(d.fx / TILE_FP);
        const tz = Math.floor(d.fz / TILE_FP);
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const x = tx + dx;
            const z = tz + dz;
            if (x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE) next.add(z * MAP_SIZE + x);
          }
      }
    // Only the chunks whose decor tiles changed rebuild.
    for (const i of next)
      if (!decorTiles.has(i))
        dirt.markRect([i % MAP_SIZE, Math.floor(i / MAP_SIZE), i % MAP_SIZE, Math.floor(i / MAP_SIZE)], 0);
    for (const i of decorTiles)
      if (!next.has(i))
        dirt.markRect([i % MAP_SIZE, Math.floor(i / MAP_SIZE), i % MAP_SIZE, Math.floor(i / MAP_SIZE)], 0);
    decorTiles = next;
  }

  function rebuildChunk(i: number): void {
    if (!ctx || !field || !tiles) return;
    field.setChunk(
      i,
      buildCountrysideChunk(
        field,
        tiles,
        ctx.mirror,
        i % CHUNKS_PER_SIDE,
        Math.floor(i / CHUNKS_PER_SIDE),
        decorTiles,
      ),
    );
  }

  return {
    id: 'countryside',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      material = createFoliageMaterial(env);
      const cal = calendar(c.mirror.tick.value);
      onScreen = thinStep(cal.season, cal.day);
      crownMaterial = createCrownMaterial(env, { skirt: false });
      crownDepth = createCrownDepthMaterial();
      const made = countrysideKinds(onScreen, { material: crownMaterial, depthMaterial: crownDepth });
      caches = made.caches;
      owned = made.owned;
      field = new ScatterField(c.scene, material, made.kinds, env);
      tiles = new SurfaceTiles(c.mirror);
      readDecor();
      dirt.markAll();
      // The land shows from the first frame at the opening camera: build well out from the start.
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), 90)) rebuildChunk(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      for (const layer of ['tree', 'height', 'water', 'terrain'] as const)
        for (const rect of change.rects.get(layer) ?? []) dirt.markRect(rect, REACH);
      for (const rect of change.rects.get('occupant') ?? []) dirt.markRect(rect, CLEAR_HOME + REACH);
      for (const rect of change.rects.get('road') ?? []) dirt.markRect(rect, CLEAR_ROAD + REACH);
      if (change.decor || change.full) readDecor();
    },
    frame() {
      if (!field || !env) return false;
      if (ctx) for (const i of dirt.take(4, nearOf(env, ctx.mirror.meta.startArea))) rebuildChunk(i);
      field.lodScale = env.detailDistance / 80;
      // The season's thinning of the hedges, a static-layer event once a day at most.
      const step = thinStep(env.shown.season, env.shown.day);
      let swapped = false;
      if (step !== onScreen) {
        caches.forEach((cache, i) => {
          if (cache) field!.setGeometry(i, cache.get(step));
        });
        onScreen = step;
        swapped = true;
      }
      const redrew = field.update(env.camera);
      return swapped || redrew;
    },
    dispose() {
      for (const cache of caches) if (cache) for (const g of cache.values()) g.dispose();
      for (const g of owned) g.dispose();
      field?.dispose();
      material?.dispose();
      crownMaterial?.dispose();
      crownDepth?.dispose();
    },
  };
}
