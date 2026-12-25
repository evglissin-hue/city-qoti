import { kitById } from '@qoti/art';
import { calendar, CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, TILE_FP } from '@qoti/sim';
import { BatchedMesh, Frustum, Matrix4, PerspectiveCamera, Sphere, Vector3, type Material } from 'three';
import { ChunkDirt } from '../chunkDirt';
import { createWorldEnv, nearOf, type WorldEnv } from '../env';
import { MOWN } from '../ground';
import { GROUND_FELT, SurfaceTiles } from '../surface';
import { thinStep } from '../thin';
import { WATERSIDE_SORTS, watersidePieces, type WatersidePiece } from '../waterside';
import { createWatersideMaterial, watersideGeometry, type WatersideUniforms } from '../watersideMaterial';
import type { LayerContext, RenderLayer } from './types';

/**
 * The waterside: reeds, flowers, stones, lilies and all else `waterside.ts` sets at the river and the
 * ponds, in one batch (one draw a pass, however many sorts there are). The pieces are kept in cells of
 * eight tiles; as the view moves a cell changes level, or leaves, whole.
 */

/** Tiles a side of a cell. */
const CELL = 8;
const CELLS = MAP_SIZE / CELL;
/**
 * How far from the eye (tiles, at Medium's detail) a cell is drawn near, and how far each reach goes.
 * *(tune)*
 */
const NEAR = 34;
const REACH = { small: 66, plant: 128, stone: 230 } as const;
/** A cell keeps its level until it is this share past a limit, so none flickers as the view breathes. */
const HOLD = 0.06;
/** The detail distance the limits are given at (Medium's, quality.ts). */
const DETAIL = 80;

/** What a cell shows: 0 the near level, 1 the far one, 2 that without the small things, 3 stones, 4 none. */
type Stage = 0 | 1 | 2 | 3 | 4;

interface Cell {
  sphere: Sphere;
  ids: Int32Array;
  /** Each piece's sort and seed, packed (sort * 8 + seed). */
  kinds: Uint8Array;
  stage: Stage;
  seen: boolean;
}

/** Whether a sort is drawn at a stage. */
const SHOWN: readonly (readonly boolean[])[] = WATERSIDE_SORTS.map((s) => [
  true,
  true,
  s.reach !== 'small',
  s.reach === 'stone',
  false,
]);

export function stageAt(dist: number, scale: number, now: Stage): Stage {
  const limits = [NEAR * scale, REACH.small * scale, REACH.plant * scale, REACH.stone * scale];
  let stage = 0;
  for (let k = 0; k < limits.length; k++) {
    // Already past a limit: it comes back only a little inside it.
    const at = limits[k]! * (now > k ? 1 - HOLD : 1 + HOLD);
    if (dist > at) stage = k + 1;
  }
  return stage as Stage;
}

/** The batch, its geometries made as they are first shown, for one step of the season. */
class Batch {
  readonly mesh: BatchedMesh;
  private readonly geos = new Map<number, number>();
  private vertices = 48_000;

  constructor(
    material: Material,
    private readonly thin: number,
    readonly season: number,
  ) {
    this.mesh = new BatchedMesh(2048, this.vertices, 1, material);
    this.mesh.sortObjects = false;
    this.mesh.perObjectFrustumCulled = false;
    this.mesh.frustumCulled = false;
    this.mesh.userData.noCast = true;
    this.mesh.name = 'waterside';
    // A batch has no attributes until its first geometry. Drawn like that (a first frame before any
    // piece is laid) it is compiled for a mesh without normals, and three.js never looks again.
    this.geometry(0, 1);
  }

  /** The geometry of a piece (its packed kind) at a level, built on first use. */
  geometry(kind: number, level: 0 | 1): number {
    const key = kind * 2 + level;
    const have = this.geos.get(key);
    if (have !== undefined) return have;
    const sort = WATERSIDE_SORTS[kind >> 3]!;
    const g = watersideGeometry(
      sort.kit,
      kitById.get(sort.kit)!.build({
        seed: 101 + (kind & 7) * 13,
        ...(level === 1 ? { lod: 'low' as const } : {}),
        params: { thin: this.thin, season: this.season, ...sort.params },
      }),
      sort.reach === 'small',
    );
    const n = g.getAttribute('position').count;
    if (n > this.mesh.unusedVertexCount) {
      this.vertices = Math.max(this.vertices * 2, this.vertices + n);
      this.mesh.setGeometrySize(this.vertices, 1);
    }
    const id = this.mesh.addGeometry(g);
    g.dispose();
    this.geos.set(key, id);
    return id;
  }

  add(kind: number, m: Matrix4): number {
    if (this.mesh.instanceCount >= this.mesh.maxInstanceCount)
      this.mesh.setInstanceCount(this.mesh.maxInstanceCount * 2);
    const id = this.mesh.addInstance(this.geometry(kind, 1));
    this.mesh.setMatrixAt(id, m);
    this.mesh.setVisibleAt(id, false);
    return id;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}

const m4 = new Matrix4();

function matrixOf(p: WatersidePiece): Matrix4 {
  // +z looks along (fx, fz), +x a quarter turn from it; stems stay upright on a slope.
  return m4.set(
    p.fz * p.sx,
    0,
    p.fx * p.sz,
    p.x,
    0,
    p.sy,
    -p.fall * p.sz,
    p.y,
    -p.fx * p.sx,
    0,
    p.fz * p.sz,
    p.z,
    0,
    0,
    0,
    1,
  );
}

export function watersideLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let material: Material | null = null;
  let batch: Batch | null = null;
  let tiles: SurfaceTiles | null = null;
  const dirt = new ChunkDirt();
  const pieces = new Map<number, readonly WatersidePiece[]>();
  const cells = new Map<number, Cell>();
  let decorKeys = new Map<number, string>();
  let busy = new Set<number>();
  let look = -1;
  let view = -1;
  let detail = -1;
  let fine = true;
  const frustum = new Frustum();
  const proj = new Matrix4();
  const eye = new Vector3();

  function decorByChunk(): Map<number, string> {
    const out = new Map<number, string>();
    busy = new Set();
    for (const d of ctx!.mirror.decor.values()) {
      const tx = Math.floor(d.fx / TILE_FP);
      const tz = Math.floor(d.fz / TILE_FP);
      const i = Math.floor(tz / CHUNK_SIZE) * CHUNKS_PER_SIDE + Math.floor(tx / CHUNK_SIZE);
      out.set(i, `${out.get(i) ?? ''}${d.id}@${d.fx},${d.fz};`);
      busy.add(tz * MAP_SIZE + tx);
    }
    return out;
  }

  /** The cells a chunk's pieces fall in, taken out of the batch. */
  function drop(chunk: number): void {
    const cx = (chunk % CHUNKS_PER_SIDE) * (CHUNK_SIZE / CELL);
    const cz = Math.floor(chunk / CHUNKS_PER_SIDE) * (CHUNK_SIZE / CELL);
    for (let z = cz; z < cz + CHUNK_SIZE / CELL; z++)
      for (let x = cx; x < cx + CHUNK_SIZE / CELL; x++) {
        const cell = cells.get(z * CELLS + x);
        if (!cell) continue;
        for (const id of cell.ids) batch!.mesh.deleteInstance(id);
        cells.delete(z * CELLS + x);
      }
  }

  function fill(chunk: number): void {
    const by = new Map<number, WatersidePiece[]>();
    for (const p of pieces.get(chunk) ?? []) {
      const sort = WATERSIDE_SORTS[p.sort]!;
      if ((!fine && sort.fine) || (batch!.season === 3 && sort.tender)) continue;
      const key = Math.floor(p.z / CELL) * CELLS + Math.floor(p.x / CELL);
      const list = by.get(key);
      if (list) list.push(p);
      else by.set(key, [p]);
    }
    for (const [key, list] of by) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of list) {
        lo = Math.min(lo, p.y);
        hi = Math.max(hi, p.y + 0.7);
      }
      const half = CELL / 2;
      const center = new Vector3(
        (key % CELLS) * CELL + half,
        (lo + hi) / 2,
        Math.floor(key / CELLS) * CELL + half,
      );
      cells.set(key, {
        sphere: new Sphere(center, Math.sqrt(2 * (half + 0.6) * (half + 0.6) + ((hi - lo) / 2) ** 2)),
        ids: Int32Array.from(list, (p) => batch!.add(p.sort * 8 + p.seed, matrixOf(p))),
        kinds: Uint8Array.from(list, (p) => p.sort * 8 + p.seed),
        stage: 4,
        seen: false,
      });
    }
  }

  function rebuild(chunk: number): void {
    const before = pieces.get(chunk);
    const next = watersidePieces(
      tiles!,
      ctx!.mirror.layers,
      busy,
      chunk % CHUNKS_PER_SIDE,
      Math.floor(chunk / CHUNKS_PER_SIDE),
    );
    if (!next.length && !before) return;
    drop(chunk);
    if (next.length) pieces.set(chunk, next);
    else pieces.delete(chunk);
    fill(chunk);
    view = -1;
  }

  /** A new batch for the season's step, holding what the last one held. */
  function dress(step: number, season: number): void {
    batch?.dispose();
    batch = new Batch(material!, step, season);
    ctx!.scene.add(batch.mesh);
    cells.clear();
    for (const chunk of pieces.keys()) fill(chunk);
    view = -1;
  }

  /** Each cell's level for the view, and whether it is in it. */
  function settle(camera: PerspectiveCamera): void {
    camera.updateMatrixWorld();
    proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(proj);
    eye.setFromMatrixPosition(camera.matrixWorld);
    const scale = env!.detailDistance / DETAIL;
    const mesh = batch!.mesh;
    for (const cell of cells.values()) {
      const seen = frustum.intersectsSphere(cell.sphere);
      if (!seen && !cell.seen) continue;
      const dist = Math.max(0, eye.distanceTo(cell.sphere.center) - CELL / 2);
      const stage = seen ? stageAt(dist, scale, cell.stage) : cell.stage;
      if (seen === cell.seen && stage === cell.stage) continue;
      for (let i = 0; i < cell.ids.length; i++) {
        const kind = cell.kinds[i]!;
        const show = seen && SHOWN[kind >> 3]![stage]!;
        const id = cell.ids[i]!;
        if (show && (stage === 0) !== (cell.stage === 0))
          mesh.setGeometryIdAt(id, batch!.geometry(kind, stage === 0 ? 0 : 1));
        mesh.setVisibleAt(id, show);
      }
      cell.seen = seen;
      cell.stage = stage;
    }
  }

  return {
    id: 'waterside',
    shadowless: true,
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      material = createWatersideMaterial(env);
      tiles = new SurfaceTiles(c.mirror);
      const cal = calendar(c.mirror.tick.value);
      const step = thinStep(cal.season, cal.day);
      look = cal.season * 8 + step * 4;
      dress(step, cal.season);
      decorKeys = decorByChunk();
      dirt.markAll();
      for (const i of dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), 40)) rebuild(i);
    },
    update(change) {
      if (change.full) dirt.markAll();
      for (const layer of ['height', 'water', 'occupant', 'road', 'tree'] as const)
        for (const rect of change.rects.get(layer) ?? [])
          dirt.markRect(rect, layer === 'occupant' ? MOWN : layer === 'height' ? GROUND_FELT : 2);
      if (!change.decor && !change.full) return;
      const next = decorByChunk();
      for (const i of new Set([...next.keys(), ...decorKeys.keys()])) {
        if (next.get(i) === decorKeys.get(i)) continue;
        const cx = (i % CHUNKS_PER_SIDE) * CHUNK_SIZE;
        const cz = Math.floor(i / CHUNKS_PER_SIDE) * CHUNK_SIZE;
        dirt.markRect([cx, cz, cx + CHUNK_SIZE - 1, cz + CHUNK_SIZE - 1], 1);
      }
      decorKeys = next;
    },
    frame() {
      if (!ctx || !env || !batch) return false;
      let changed = false;
      const step = thinStep(env.shown.season, env.shown.day);
      const next = env.shown.season * 8 + step * 4;
      const rich = env.meadowCarpet > 0;
      if (next !== look || rich !== fine) {
        look = next;
        fine = rich;
        dress(step, env.shown.season);
        changed = true;
      }
      for (const i of dirt.take(2, nearOf(env, ctx.mirror.meta.startArea))) {
        const had = pieces.has(i);
        rebuild(i);
        changed ||= had || pieces.has(i);
      }
      if (env.detailDistance !== detail) {
        detail = env.detailDistance;
        const k = detail / DETAIL;
        (material!.userData.waterside as WatersideUniforms).uGone.value.set(
          REACH.small * 0.72 * k,
          REACH.small * k,
          REACH.plant * 0.78 * k,
          REACH.plant * k,
        );
        view = -1;
      }
      if (env.viewRevision !== view) {
        view = env.viewRevision;
        settle(env.camera);
      }
      return changed;
    },
    dispose() {
      batch?.dispose();
      material?.dispose();
      cells.clear();
      pieces.clear();
      batch = null;
    },
  };
}
