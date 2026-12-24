import { kitById } from '@qoti/art';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, Terrain } from '@qoti/sim';
import { PerspectiveCamera, type BufferGeometry, type MeshStandardMaterial } from 'three';
import type { Mirror } from '../../state/mirror';
import { ChunkDirt } from '../chunkDirt';
import { hash2 } from '../coords';
import { createWorldEnv, nearOf, type WorldEnv } from '../env';
import { patch } from '../ground';
import { orchardTreesIn } from '../orchards';
import { edgePieces, EdgeKind, type EdgePiece } from '../patchwork';
import { PlantField, plantId, plantsOf, type Plant, type PlantSpec } from '../plants';
import {
  addInstance,
  createFoliageMaterial,
  emptyScatterChunk,
  ScatterField,
  type ScatterChunk,
  type ScatterKind,
} from '../scatter';
import { GROUND_FELT, SurfaceTiles, surfaceY } from '../surface';
import { decorClear } from './nearGround';
import type { LayerContext, RenderLayer } from './types';

/**
 * The land around the village. What is left of the valley's old holdings (`patchwork.ts`): a few hedges,
 * laid once and let go since, wandering and broken, with a hawthorn or a crab apple standing up out of
 * them, bramble sprawling off them and now and then a gap where a gate still hangs open; in stone country
 * short stretches of dry-stone wall, some of it tumbled; and here and there the apple trees of an orchard
 * (`orchards.ts`). Look only: nothing here is sim state, and every piece gives way to what the players
 * build. A band round every building, road and the start stays open, so the village's own ground is never
 * cluttered.
 */

/** Tiles kept open round a building, a road, and the start area. */
export const CLEAR_HOME = 6;
export const CLEAR_ROAD = 3;
export const CLEAR_START = 6;

/** How far a change can matter: what stands here stands or goes tile by tile (a tile's ring of neighbors). */
const REACH = 2;

/** The share of a remnant hedge's pieces that are holes in it (on top of the long gaps), and of those with a gate. */
const HEDGE_GAP = 0.075;
const GATED = 0.45;
/** One hedge piece in so many carries a small tree, and far fewer a big old one (the hedge's standard). */
const STANDARD = 0.09;
const OLD_STANDARD = 0.04;
/** Where a remnant is thickest (`body`), the chance a piece grows a second, wilder body beside it. */
const THICKET = 0.45;

/** How far the last gate swung before it stuck (radians). */
const AJAR = 1.05;

interface PieceSpec {
  kit: string;
  seed: number;
  max: number;
  lod: number;
  params?: Record<string, number>;
}

/** What was built. */
const BUILT: readonly PieceSpec[] = [
  { kit: 'field-gate', seed: 37, max: 90, lod: 30, params: { open: AJAR } },
  { kit: 'field-wall', seed: 101, max: 105, lod: 45 },
];

/** What grew. */
const GROWN: readonly PlantSpec[] = [
  { kit: 'bramble', variants: 3, seed: 51, shade: 0, max: 130, lod: 24 },
  { kit: 'hawthorn', variants: 3, seed: 55, shade: 6, max: 240, lod: 28 },
  // Each length of hedge is a mixture, and turns as whatever there is most of in it does.
  { kit: 'laid-hedge', variants: 6, seed: 42, shade: [6, 4, 0, 5, 6, 0], max: 240, lod: 28 },
  { kit: 'old-apple', variants: 3, seed: 45, shade: 5, max: 240, lod: 28 },
];

/** Vertices the largest of what grew has, near and far (`countryside.test.ts` holds them to it). */
export const COUNTRYSIDE_ROOM = { high: 660, low: 144 } as const;

/** The built things' kinds and their geometry. */
export function builtKinds(): { kinds: ScatterKind[]; owned: BufferGeometry[] } {
  const owned: BufferGeometry[] = [];
  const kinds = BUILT.map((p): ScatterKind => {
    const kit = kitById.get(p.kit)!;
    const build = (lod: 'high' | 'low'): BufferGeometry => {
      const g = kit.build({ seed: p.seed, lod, params: p.params ?? {} });
      owned.push(g);
      return g;
    };
    return {
      id: p.kit,
      high: build('high'),
      low: build('low'),
      lodDistance: p.lod,
      maxDistance: p.max,
      shadows: false,
    };
  });
  return { kinds, owned };
}

/** The growing things' kinds. */
export function grownPlants(): Plant[] {
  return plantsOf(GROWN);
}

const VARIANTS = new Map(GROWN.map((g) => [g.kit, g.variants]));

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

/** What a remnant's piece is: its kit, or null for a hole in the hedge. */
export function pieceKit(p: EdgePiece): 'laid-hedge' | 'field-wall' | 'field-gate' | null {
  if (p.kind === EdgeKind.wall) return 'field-wall';
  const h = hash2(p.lo * 31 + p.k, p.hi, 743);
  // (A gate hangs in a hedge, not at the ragged end of one.)
  return h >= HEDGE_GAP ? 'laid-hedge' : h < HEDGE_GAP * GATED && p.body > 0.12 ? 'field-gate' : null;
}

/** The two fields' instances for one chunk of the map. */
export function buildCountrysideChunk(
  built: ScatterField,
  grown: ScatterField,
  tiles: SurfaceTiles,
  mirror: Mirror,
  cx: number,
  cz: number,
  decorTiles: ReadonlySet<number>,
): { built: ScatterChunk; grown: ScatterChunk } {
  const out = { built: emptyScatterChunk(built.kinds.length), grown: emptyScatterChunk(grown.kinds.length) };
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  /** Stands a plant (the shape by `lot`, 0 to 1) with a tone of its own. */
  const plant = (
    kit: string,
    lot: number,
    x: number,
    z: number,
    yaw: number,
    scale: number,
    tone: number,
    at?: { y: number; leanX: number; leanZ: number },
  ): void => {
    const kind = grown.kindIndex(plantId(kit, Math.floor(lot * VARIANTS.get(kit)!)));
    const y = at?.y ?? surfaceY(tiles, x, z) - 0.02;
    const [r, b] = [tone * 1.01, tone * 0.97];
    addInstance(out.grown, kind, x, y, z, yaw, scale, at?.leanX ?? 0, at?.leanZ ?? 0, r, tone, b, 1.1);
  };
  const pieces: EdgePiece[] = [];
  /** Tiles a boundary stands on, for the orchards to keep off. */
  const lines = new Set<number>();
  for (let z = z0; z < z0 + CHUNK_SIZE; z++)
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      if (edgePieces(x, z, pieces).length === 0) continue;
      if (!pieceAllowed(mirror, x, z, decorTiles)) continue;
      lines.add(z * MAP_SIZE + x);
      for (const p of pieces) {
        const kit = pieceKit(p);
        if (!kit) continue;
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
        if (kit === 'field-gate') {
          const kind = built.kindIndex('field-gate');
          addInstance(out.built, kind, p.x, y - 0.012, p.z, p.yaw, 1, leanX, leanZ, 1, 1, 1, 0.4);
          continue;
        }
        if (kit === 'laid-hedge') {
          // A remnant hedge, each its own green: low and thin where it peters out, grown tall and
          // wide where it stands thickest, and its height wanders along the run besides.
          const tone = 0.95 + hash2(p.lo, p.hi, 744) * 0.15;
          const wander = patch(p.k + hash2(p.lo, p.hi, 750) * 64, p.lo % 97, 4, 751);
          const ease = Math.min(1, p.body * 2.5);
          const scale = (0.66 + ease * 0.4) * (0.85 + wander * 0.5) + h(746) * 0.16;
          plant('laid-hedge', h(745), p.x, p.z, p.yaw, scale, tone, { y: y - 0.01, leanX, leanZ });
          if (p.body > 0.35 && h(752) < THICKET * p.body) {
            // Grown out: bramble sprawls off one side of the line.
            const side = h(753) < 0.5 ? -1 : 1;
            const off = 0.34 + h(754) * 0.25;
            const [bx, bz] = [p.x + uz * 2 * off * side, p.z - ux * 2 * off * side];
            plant('bramble', h(760), bx, bz, h(755) * 6.283, 1 + h(756) * 0.6 * p.body, tone);
          }
          const tree = h(747);
          if (tree < STANDARD + OLD_STANDARD) {
            // Left standing when the hedge was laid, and a small tree now: what makes a hedge read from a hill.
            const old = tree < OLD_STANDARD && p.body > 0.3;
            const size = (old ? 1.35 : 0.95) + h(749) * 0.3;
            plant(h(757) < 0.72 ? 'hawthorn' : 'old-apple', h(758), p.x, p.z, h(748) * 6.283, size, tone);
          }
          continue;
        }
        const tone = 0.93 + h(746) * 0.1;
        const kind = built.kindIndex('field-wall');
        if (p.fallen) {
          // Tumbled: the piece lies over on its side in the grass, sunk and askew.
          const tip = (h(757) < 0.5 ? -1 : 1) * (0.95 + h(758) * 0.45);
          const yaw = p.yaw + (h(759) - 0.5) * 0.7;
          const [lx, lz] = [Math.cos(yaw) * tip, -Math.sin(yaw) * tip];
          addInstance(
            out.built,
            kind,
            p.x,
            y - 0.07,
            p.z,
            yaw,
            0.9,
            lx,
            lz,
            tone * 0.94,
            tone * 0.96,
            tone * 0.9,
            0.4,
          );
        } else {
          // Standing, but settled: a little lower and out of true towards a stretch's ends.
          const settle = 0.88 + Math.min(1, p.body * 3) * 0.16;
          addInstance(
            out.built,
            kind,
            p.x,
            y - 0.012 - (1 - settle) * 0.1,
            p.z,
            p.yaw,
            1.04 * settle,
            leanX + (h(760) - 0.5) * 0.12,
            leanZ + (h(761) - 0.5) * 0.12,
            tone,
            tone,
            tone,
            0.4,
          );
        }
      }
    }
  for (const t of orchardTreesIn(x0, z0, x0 + CHUNK_SIZE, z0 + CHUNK_SIZE)) {
    const [tx, tz] = [Math.floor(t.x), Math.floor(t.z)];
    if (lines.has(tz * MAP_SIZE + tx) || !pieceAllowed(mirror, tx, tz, decorTiles)) continue;
    const k = (n: number): number => (t.lot * n) % 1;
    plant('old-apple', t.lot, t.x, t.z, k(7) * 6.283, 0.92 + k(13) * 0.34, 0.94 + k(29) * 0.12);
  }
  tiles.uncache();
  return out;
}

export function countrysideLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let built: ScatterField | null = null;
  let grown: PlantField | null = null;
  let material: MeshStandardMaterial | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  const dirt = new ChunkDirt();
  let decorTiles = new Set<number>();
  let owned: BufferGeometry[] = [];

  function readDecor(): void {
    const next = decorClear(ctx?.mirror.decor.values() ?? []);
    // Only the chunks whose decor tiles changed rebuild.
    for (const i of [...next, ...decorTiles])
      if (next.has(i) !== decorTiles.has(i))
        dirt.markRect([i % MAP_SIZE, Math.floor(i / MAP_SIZE), i % MAP_SIZE, Math.floor(i / MAP_SIZE)], 0);
    decorTiles = next;
  }

  function rebuildChunk(i: number): void {
    if (!ctx || !built || !grown || !tiles) return;
    const chunk = buildCountrysideChunk(
      built,
      grown.field,
      tiles,
      ctx.mirror,
      i % CHUNKS_PER_SIDE,
      Math.floor(i / CHUNKS_PER_SIDE),
      decorTiles,
    );
    built.setChunk(i, chunk.built);
    grown.field.setChunk(i, chunk.grown);
  }

  return {
    id: 'countryside',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      material = createFoliageMaterial(env);
      const made = builtKinds();
      owned = made.owned;
      built = new ScatterField(c.scene, material, made.kinds, env);
      grown = new PlantField(c.scene, env, grownPlants(), COUNTRYSIDE_ROOM, true);
      tiles = new SurfaceTiles(c.mirror);
      readDecor();
      dirt.markAll();
      // The land shows from the first frame at the opening camera: build well out from the start.
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), 90)) rebuildChunk(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      for (const layer of ['tree', 'height', 'water', 'terrain'] as const)
        for (const rect of change.rects.get(layer) ?? []) dirt.markRect(rect, Math.max(REACH, GROUND_FELT));
      for (const rect of change.rects.get('occupant') ?? []) dirt.markRect(rect, CLEAR_HOME + REACH);
      for (const rect of change.rects.get('road') ?? []) dirt.markRect(rect, CLEAR_ROAD + REACH);
      if (change.decor || change.full) readDecor();
    },
    frame() {
      if (!built || !grown || !env) return false;
      if (ctx) for (const i of dirt.take(4, nearOf(env, ctx.mirror.meta.startArea))) rebuildChunk(i);
      let drew = false;
      for (const field of [built, grown.field]) {
        field.lodScale = env.detailDistance / 80;
        drew = field.update(env.camera) || drew;
      }
      return drew;
    },
    dispose() {
      built?.dispose();
      grown?.dispose();
      for (const g of owned) g.dispose();
      material?.dispose();
    },
  };
}
