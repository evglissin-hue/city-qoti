import { CHUNK_SIZE, CHUNKS_PER_SIDE } from '@qoti/sim';
import {
  Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Material,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import { NOISE_GLSL, type WorldEnv } from './env';
import { LIGHT_MAP_GLSL, lightMapUniforms } from './lightMap';
import type { ShapePool } from './shapePool';

/**
 * Instanced scatter with per-chunk culling and level of detail, for trees and small nature
 * props. Each chunk keeps its instances (matrix and tint); when the camera moves enough, visible
 * chunks are copied into one InstancedMesh per kind and detail level. Near instances use the high
 * mesh, far ones the low mesh; props with a cutoff shrink away over a short band instead of
 * popping out.
 */

export interface ScatterKind {
  id: string;
  high: BufferGeometry;
  low?: BufferGeometry;
  /** Camera distance (world units) beyond which the low mesh is used. */
  lodDistance?: number;
  /** Camera distance beyond which instances are hidden; they shrink away over the last 15%. */
  maxDistance?: number;
  /** Casts shadows (trees, bushes, rocks); grass and flowers do not. */
  shadows: boolean;
  /**
   * This kind's own material and shadow depth material, where it differs from the field's
   * (bushes and hedgerows draw their leaf cards with the crown material among the meadow's props).
   */
  material?: Material;
  depthMaterial?: Material;
}

/**
 * One mesh for a level of every kind of a field (a wood's forty kinds of tree from afar): each instance
 * says which row of the pool its vertices are in, so all of them are one draw.
 */
export interface PoolLevel {
  shapes: ShapePool;
  material: Material;
  depthMaterial?: Material;
  /** Whether they cast shadows (they do unless it is false; the kinds' own `shadows` is not read). */
  shadows?: boolean;
}

/**
 * The levels of a field that are drawn from pools; a pooled level's kinds need no geometry of their own.
 * `afar` takes over from a pooled `low` past `from` (world units, scaled as the kinds' own distances are).
 */
export interface Pools {
  high?: PoolLevel;
  low?: PoolLevel;
  afar?: PoolLevel & { from: number };
}
type PoolId = keyof Pools;

/** A pool's one mesh, its instances' rows, and how many are filled in so far. */
interface PoolMesh {
  mesh: InstancedMesh;
  rows: InstancedBufferAttribute;
  count: number;
}

/** Instances of one chunk: per kind, matrices (16 floats each) and tints (3 floats each). */
export interface ScatterChunk {
  matrices: number[][];
  colors: number[][];
  /**
   * Per kind, 1 for an instance that keeps its low level at any distance when the field's
   * `forestLow` is on (forest trees beyond the town, on Low and Medium). Absent means none.
   */
  farOnly?: number[][];
  /** Each instance's level at the last fill (0 none yet, 1 high, 2 low, 3 afar), for hysteresis. */
  levels?: Uint8Array[];
  /** Height range of the chunk's instances, for culling. */
  minY: number;
  maxY: number;
}

/** Whether two lists hold the same numbers (both absent counts as the same). */
function sameNumbers(a: readonly number[] | undefined, b: readonly number[] | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function emptyScatterChunk(kinds: number): ScatterChunk {
  return {
    matrices: Array.from({ length: kinds }, () => []),
    colors: Array.from({ length: kinds }, () => []),
    minY: Infinity,
    maxY: -Infinity,
  };
}

const m4 = new Matrix4();
const q = new Quaternion();
const tiltA = new Quaternion();
const tiltB = new Quaternion();
const v = new Vector3();
const s = new Vector3();

/** Appends an instance to a chunk: position, yaw, uniform scale, lean (radians about x and z), tint. */
export function addInstance(
  chunk: ScatterChunk,
  kind: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  scale: number,
  leanX: number,
  leanZ: number,
  r: number,
  g: number,
  b: number,
  height = 1.6,
  farOnly = false,
): void {
  // Lean is a small tilt: rotate about x then z, then turn about the vertical.
  const cy = Math.cos(yaw / 2);
  const sy = Math.sin(yaw / 2);
  q.set(0, sy, 0, cy);
  tiltA.setFromAxisAngle(v.set(1, 0, 0), leanX);
  tiltB.setFromAxisAngle(v.set(0, 0, 1), leanZ);
  tiltA.multiply(tiltB).multiply(q);
  m4.compose(v.set(x, y, z), tiltA, s.set(scale, scale, scale));
  const list = chunk.matrices[kind]!;
  for (let i = 0; i < 16; i++) list.push(m4.elements[i]!);
  chunk.colors[kind]!.push(r, g, b);
  if (farOnly || chunk.farOnly) {
    chunk.farOnly ??= chunk.matrices.map((m) =>
      new Array<number>(m.length / 16 - (m === list ? 1 : 0)).fill(0),
    );
    chunk.farOnly[kind]!.push(farOnly ? 1 : 0);
  }
  chunk.minY = Math.min(chunk.minY, y);
  chunk.maxY = Math.max(chunk.maxY, y + height * scale);
}

interface LevelMesh {
  mesh: InstancedMesh | null;
  count: number;
}

/** Sets how many of a filled mesh's instances are drawn. */
function settle(mesh: InstancedMesh, count: number): void {
  mesh.count = count;
  mesh.visible = count > 0;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor!.needsUpdate = true;
}

export class ScatterField {
  private readonly chunks: (ScatterChunk | null)[] = new Array<ScatterChunk | null>(
    CHUNKS_PER_SIDE * CHUNKS_PER_SIDE,
  ).fill(null);
  private readonly levels: { high: LevelMesh; low: LevelMesh }[];
  private dirty = true;
  private readonly lastPos = new Vector3(Infinity, 0, 0);
  private readonly lastDir = new Vector3();
  private readonly frustum = new Frustum();
  private readonly sphere = new Sphere();
  private readonly viewProj = new Matrix4();
  private readonly dir = new Vector3();
  private lod = 1;
  /** Instances marked farOnly keep their low level at any distance (Low and Medium). */
  private forest = false;
  /**
   * Chunks drawn at the last fill, with how near the camera they were (the nearest an instance can
   * be): a rebuild elsewhere waits for the camera instead of a frame.
   */
  private readonly shown = new Map<number, number>();
  /** Share of the swap distance either side of it within which an instance keeps its level. */
  static readonly HYSTERESIS = 0.1;
  /**
   * farOnly instances (forest beyond the town) swap at this share of the swap distance when
   * `forestLow` is on, so a forest is low from any usual camera but full when you stand in it.
   */
  static readonly FOREST_SHARE = 0.4;
  /** Instances drawn at the last fill, by kind id (for stats and tests); `low` holds those `afar` too. */
  readonly drawn = new Map<string, { high: number; low: number; afar: number }>();

  constructor(
    private readonly scene: Scene,
    private readonly material: Material,
    readonly kinds: readonly ScatterKind[],
    private readonly env: WorldEnv,
    /** The depth material the sun's shadow pass draws these meshes with (leaf cards). */
    private readonly depthMaterial?: Material,
    /** Levels drawn in one mesh for every kind. */
    private readonly pools: Pools = {},
  ) {
    this.levels = kinds.map(() => ({ high: { mesh: null, count: 0 }, low: { mesh: null, count: 0 } }));
  }

  /** Scales level of detail and cutoff distances (quality presets). */
  set lodScale(k: number) {
    if (k === this.lod) return;
    this.lod = k;
    this.dirty = true;
  }

  private readonly kindIds = new Map<string, number>();

  kindIndex(id: string): number {
    if (this.kindIds.size === 0) this.kinds.forEach((k, i) => this.kindIds.set(k.id, i));
    return this.kindIds.get(id) ?? -1;
  }

  set forestLow(on: boolean) {
    if (on === this.forest) return;
    this.forest = on;
    this.dirty = true;
  }

  /**
   * Sets a chunk's instances. Only a chunk in view at the last fill asks for a refill (and so a
   * frame, and a new still for V1D's cache); one off screen shows when the camera next moves.
   */
  setChunk(index: number, chunk: ScatterChunk | null): void {
    const old = this.chunks[index];
    this.chunks[index] = chunk;
    const at = this.shown.get(index);
    // Nor does a rebuild that changes nothing drawn from where the camera stood (the meadow's
    // tufts in a far chunk, past their reach, after a quality change moved the carpet): a view to
    // the horizon has most of the map in view, and the chunks streaming in behind it would draw
    // the still frame again every frame.
    if (at !== undefined) {
      if (!this.drawsSame(old ?? null, chunk, at)) this.dirty = true;
      return;
    }
    // A chunk the last fill did not draw (built empty then, say) counts as new: trees planted
    // into it (a showcase, a grove) refill at once instead of waiting for the camera to move. P6:
    // when they are near enough to draw (a chunk of small things far off may be built first).
    if (this.shown.size === 0 || (chunk && this.nearView(index))) this.dirty = true;
  }

  /**
   * Whether two builds of a chunk draw the same from `dist` away (the nearest an instance can
   * be): each kind within its reach there has the same instances, tints and far marks.
   */
  private drawsSame(a: ScatterChunk | null, b: ScatterChunk | null, dist: number): boolean {
    if (!a || !b) return false;
    for (let k = 0; k < this.kinds.length; k++) {
      if (dist >= (this.kinds[k]!.maxDistance ?? Infinity) * this.lod) continue;
      if (!sameNumbers(a.matrices[k], b.matrices[k]) || !sameNumbers(a.colors[k], b.colors[k])) return false;
      if (this.forest && !sameNumbers(a.farOnly?.[k], b.farOnly?.[k])) return false;
    }
    return true;
  }

  /**
   * A chunk the last fill did not draw, but whose sphere is in the current frustum, and near
   * enough for one of its kinds to draw (a far chunk of small things waits for the camera).
   */
  private nearView(index: number): boolean {
    const c = this.chunks[index];
    if (!c || c.maxY < c.minY) return false;
    const reach = Math.hypot(CHUNK_SIZE * 0.71, (c.maxY - c.minY) / 2);
    this.sphere.center.set(
      (index % CHUNKS_PER_SIDE) * CHUNK_SIZE + CHUNK_SIZE / 2,
      (c.minY + c.maxY) / 2,
      Math.floor(index / CHUNKS_PER_SIDE) * CHUNK_SIZE + CHUNK_SIZE / 2,
    );
    this.sphere.radius = reach + 4;
    if (!this.frustum.intersectsSphere(this.sphere)) return false;
    const dist = this.lastPos.distanceTo(this.sphere.center) - reach;
    return this.kinds.some(
      (kind, k) => (c.matrices[k]?.length ?? 0) > 0 && dist < (kind.maxDistance ?? Infinity) * this.lod,
    );
  }

  /**
   * Swaps a kind's geometry in place (a season's thinning step), the `ScatterKind` and any
   * existing mesh of that level, with no instance rebuild. The caller owns both the old and the new
   * geometry (the old one is usually cached) and reports the static change.
   */
  setGeometry(kind: number, high: BufferGeometry, low?: BufferGeometry): void {
    const k = this.kinds[kind];
    const lv = this.levels[kind];
    if (!k || !lv) return;
    k.high = high;
    if (lv.high.mesh) lv.high.mesh.geometry = high;
    if (low) {
      k.low = low;
      if (lv.low.mesh) lv.low.mesh.geometry = low;
    }
  }

  /** Forces a refill on the next update (quality changed, say). */
  invalidate(): void {
    this.dirty = true;
  }

  /** Refills the instanced meshes when the camera moved enough or chunks changed. True if refilled. */
  update(camera: PerspectiveCamera): boolean {
    camera.getWorldDirection(this.dir);
    const focusDist = camera.position.distanceTo(this.env.focus);
    const moved = camera.position.distanceTo(this.lastPos);
    const turned = this.dir.angleTo(this.lastDir);
    if (!this.dirty && moved < 0.4 + focusDist * 0.02 && turned < 0.02) return false;
    this.dirty = false;
    this.lastPos.copy(camera.position);
    this.lastDir.copy(this.dir);
    this.fill(camera, 3 + focusDist * 0.06);
    return true;
  }

  private readonly pooled: Record<PoolId, PoolMesh | null> = { high: null, low: null, afar: null };

  /** The mesh of a pooled level with room for `need` instances, emptied; null for a level that has none. */
  private ensurePool(which: PoolId, need: number): PoolMesh | null {
    const pool = this.pools[which];
    if (!pool) return null;
    let at = this.pooled[which];
    if (!at || at.mesh.instanceMatrix.count < need) {
      const capacity = Math.max(256, 1 << Math.ceil(Math.log2(Math.max(1, need))));
      if (at) {
        this.scene.remove(at.mesh);
        at.mesh.dispose();
      }
      const rows = new InstancedBufferAttribute(new Float32Array(capacity), 1);
      pool.shapes.bind(rows);
      const mesh = this.instances(
        pool.shapes.geometry,
        pool.material,
        capacity,
        pool.shadows !== false,
        pool.depthMaterial,
      );
      at = this.pooled[which] = { mesh, rows, count: 0 };
    }
    at.count = 0;
    return at;
  }

  /** An empty instanced mesh in the scene. */
  private instances(
    geometry: BufferGeometry,
    material: Material,
    capacity: number,
    shadows: boolean,
    depth?: Material,
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.frustumCulled = false;
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    mesh.userData.qotiShadows = shadows;
    if (depth) mesh.customDepthMaterial = depth;
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
    return mesh;
  }

  private ensure(
    level: LevelMesh,
    geometry: BufferGeometry,
    need: number,
    shadows: boolean,
    kind?: ScatterKind,
  ): InstancedMesh {
    let mesh = level.mesh;
    if (!mesh || mesh.instanceMatrix.count < need) {
      const capacity = Math.max(64, 1 << Math.ceil(Math.log2(Math.max(1, need))));
      if (mesh) {
        this.scene.remove(mesh);
        mesh.dispose();
      }
      mesh = this.instances(
        geometry,
        kind?.material ?? this.material,
        capacity,
        shadows,
        kind?.depthMaterial ?? this.depthMaterial,
      );
      level.mesh = mesh;
    }
    return mesh;
  }

  private fill(camera: PerspectiveCamera, margin: number): void {
    camera.updateMatrixWorld();
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProj);
    const cam = camera.position;
    const visible: ScatterChunk[] = [];
    const dists: number[] = [];
    this.shown.clear();
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      if (!c || c.maxY < c.minY) continue;
      const cx = (i % CHUNKS_PER_SIDE) * CHUNK_SIZE + CHUNK_SIZE / 2;
      const cz = Math.floor(i / CHUNKS_PER_SIDE) * CHUNK_SIZE + CHUNK_SIZE / 2;
      const cy = (c.minY + c.maxY) / 2;
      const halfY = (c.maxY - c.minY) / 2;
      this.sphere.center.set(cx, cy, cz);
      this.sphere.radius = Math.hypot(CHUNK_SIZE * 0.71, halfY) + margin;
      if (!this.frustum.intersectsSphere(this.sphere)) continue;
      const dist = cam.distanceTo(this.sphere.center) - this.sphere.radius + margin;
      this.shown.set(i, dist);
      visible.push(c);
      dists.push(dist);
    }
    // In a pooled level every kind's instances follow one another in one mesh.
    let all = 0;
    if (this.pools.high || this.pools.low)
      this.kinds.forEach((kind, k) => {
        const max = (kind.maxDistance ?? Infinity) * this.lod;
        visible.forEach((c, i) => {
          if (dists[i]! < max) all += c.matrices[k]!.length / 16;
        });
      });
    const poolHigh = this.ensurePool('high', all);
    const poolLow = this.ensurePool('low', all);
    const poolAfar = poolLow && this.ensurePool('afar', all);
    const from = (this.pools.afar?.from ?? Infinity) * this.lod;
    const fromBand = from * ScatterField.HYSTERESIS;
    for (let k = 0; k < this.kinds.length; k++) {
      const kind = this.kinds[k]!;
      const max = (kind.maxDistance ?? Infinity) * this.lod;
      const fadeFrom = max * 0.85;
      const lod = poolLow || kind.low ? (kind.lodDistance ?? Infinity) * this.lod : Infinity;
      // Count first, so meshes are sized once.
      let need = 0;
      for (let c = 0; c < visible.length; c++)
        if (dists[c]! < max) need += visible[c]!.matrices[k]!.length / 16;
      const lv = this.levels[k]!;
      if (need === 0) {
        if (lv.high.mesh) lv.high.mesh.count = 0;
        if (lv.low.mesh) lv.low.mesh.count = 0;
        this.drawn.set(kind.id, { high: 0, low: 0, afar: 0 });
        continue;
      }
      // A near level only where something can be near: from afar a pooled wood never builds it.
      const reach = lod * (1 + ScatterField.HYSTERESIS);
      const near = !poolLow || visible.some((c, i) => dists[i]! < reach && c.matrices[k]!.length > 0);
      const high = !near
        ? null
        : poolHigh
          ? poolHigh.mesh
          : this.ensure(lv.high, kind.high, need, kind.shadows, kind);
      if (!high && lv.high.mesh) {
        lv.high.mesh.count = 0;
        lv.high.mesh.visible = false;
      }
      const low = poolLow
        ? poolLow.mesh
        : kind.low
          ? this.ensure(lv.low, kind.low, need, kind.shadows, kind)
          : null;
      const rowHigh = high && poolHigh ? this.pools.high!.shapes.row(k) : 0;
      const rowLow = poolLow && lod < Infinity ? this.pools.low!.shapes.row(k) : 0;
      const rowAfar = poolAfar && lod < Infinity ? this.pools.afar!.shapes.row(k) : 0;
      const hm = high ? (high.instanceMatrix.array as Float32Array) : null;
      const hc = high ? (high.instanceColor!.array as Float32Array) : null;
      const lm = low ? (low.instanceMatrix.array as Float32Array) : null;
      const lc = low ? (low.instanceColor!.array as Float32Array) : null;
      const h0 = high && poolHigh ? poolHigh.count : 0;
      const l0 = poolLow ? poolLow.count : 0;
      const a0 = poolAfar ? poolAfar.count : 0;
      const am = poolAfar ? (poolAfar.mesh.instanceMatrix.array as Float32Array) : null;
      const ac = poolAfar ? (poolAfar.mesh.instanceColor!.array as Float32Array) : null;
      let nh = h0;
      let nl = l0;
      let na = a0;
      for (let c = 0; c < visible.length; c++) {
        if (dists[c]! >= max) continue;
        const chunk = visible[c]!;
        const mats = chunk.matrices[k]!;
        const cols = chunk.colors[k]!;
        const n = mats.length / 16;
        const far = this.forest ? chunk.farOnly?.[k] : undefined;
        let lv: Uint8Array | undefined;
        if (lm !== null) {
          chunk.levels ??= chunk.matrices.map((m) => new Uint8Array(m.length / 16));
          lv = chunk.levels[k];
        }
        const band = lod * ScatterField.HYSTERESIS;
        for (let i = 0; i < n; i++) {
          const o = i * 16;
          const dx = mats[o + 12]! - cam.x;
          const dy = mats[o + 13]! - cam.y;
          const dz = mats[o + 14]! - cam.z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d >= max) continue;
          // Keep the level within the band either side of the swap distance, so trees near it do
          // not flicker between levels as the camera breathes in and out.
          let useLow = false;
          let useAfar = false;
          if (lm !== null && lv) {
            const prev = lv[i]!;
            const at = far?.[i] ? lod * ScatterField.FOREST_SHARE : lod;
            const b = far?.[i] ? band * ScatterField.FOREST_SHARE : band;
            useLow = prev >= 2 ? d > at - b : prev === 1 ? d > at + b : d > at;
            if (useLow && am)
              useAfar = d > (prev === 3 ? from - fromBand : prev === 2 ? from + fromBand : from);
            lv[i] = useAfar ? 3 : useLow ? 2 : 1;
          }
          if (!hm) useLow = true;
          const outM = useAfar ? am! : useLow ? lm! : hm!;
          const outC = useAfar ? ac! : useLow ? lc! : hc!;
          const at = useAfar ? na++ : useLow ? nl++ : nh++;
          if (useAfar) poolAfar!.rows.array[at] = rowAfar;
          else if (useLow) {
            if (poolLow) poolLow.rows.array[at] = rowLow;
          } else if (poolHigh) poolHigh.rows.array[at] = rowHigh;
          const shrink = d > fadeFrom ? 1 - (d - fadeFrom) / (max - fadeFrom) : 1;
          const mo = at * 16;
          for (let e = 0; e < 16; e++) outM[mo + e] = mats[o + e]!;
          if (shrink < 1) {
            for (const e of [0, 1, 2, 4, 5, 6, 8, 9, 10]) outM[mo + e]! *= shrink;
          }
          outC[at * 3] = cols[i * 3]!;
          outC[at * 3 + 1] = cols[i * 3 + 1]!;
          outC[at * 3 + 2] = cols[i * 3 + 2]!;
        }
      }
      if (high && !poolHigh) settle(high, nh);
      if (low && !poolLow) settle(low, nl);
      if (high && poolHigh) poolHigh.count = nh;
      if (poolLow) poolLow.count = nl;
      if (poolAfar) poolAfar.count = na;
      this.drawn.set(kind.id, { high: nh - h0, low: nl - l0 + na - a0, afar: na - a0 });
    }
    for (const pool of [poolHigh, poolLow, poolAfar]) {
      if (!pool) continue;
      settle(pool.mesh, pool.count);
      pool.rows.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const at of [this.pooled.high, this.pooled.low, this.pooled.afar]) {
      if (!at) continue;
      this.scene.remove(at.mesh);
      at.mesh.dispose();
    }
    this.pooled.high = this.pooled.low = this.pooled.afar = null;
    for (const lv of this.levels) {
      for (const m of [lv.high.mesh, lv.low.mesh]) {
        if (!m) continue;
        this.scene.remove(m);
        m.dispose();
      }
    }
  }
}

/**
 * The foliage material: the kit's matte vertex-colored look with a gentle wind sway that grows
 * with height, so canopies, grass and reeds breathe a little. Instance tints come in through the
 * standard instance color.
 *
 * The seasons on trees and plants, from the world env. Leaf faces (`surface` 13) take the
 * season's tint; deciduous crowns (`tkind` 0, set by the trees layer; pines are 1) turn gold, rust
 * and red through autumn, thin to lacy bare twigs in winter (a slimmer crown in twig colors, with
 * gaps you can see the boughs through) and carry blossom in early spring. Snow lies on every
 * upward face, deepest on the pines' tiers. The storm bends crowns a little further. All of it is
 * static between steps (the sway runs on `env.staticTime`), so the still-frame cache holds.
 *
 * Grass faces (`surface` 10: tufts, reeds, ferns, flower stems) sway by their own height along
 * the blade (a weight growing towards the tip, whatever the tuft's height in the world), in gusts
 * that travel across the field from the world position, stronger in a storm. They take the season's
 * tint, go to straw and gold in autumn, dull in winter, and carry snow on their upper blades.
 */
export function createFoliageMaterial(env: WorldEnv): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: env.staticTime,
      uSnow: env.snow,
      uSeasonTint: env.seasonTint,
      uAutumn: env.autumn,
      uBare: env.bare,
      uBlossom: env.blossom,
      uStorm: env.storm,
      uNight: env.night,
      ...lightMapUniforms(env),
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float uTime;',
          'uniform float uBare;',
          'uniform float uStorm;',
          'attribute float surface;',
          'attribute float tkind;',
          'attribute float dab;',
          'varying float vQDab;',
          'varying float vQBaseY;',
          'varying float vQLeaf;',
          'varying float vQPine;',
          'varying vec3 vQWorld;',
          'varying vec3 vQUp;',
          'varying float vQSeed;',
          'varying float vQGrass;',
          'varying float vQBlade;',
        ].join('\n'),
      )
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          'vec3 qBase = instanceMatrix[3].xyz;',
          'mat4 qModel = modelMatrix * instanceMatrix;',
          '#else',
          'vec3 qBase = vec3(0.0);',
          'mat4 qModel = modelMatrix;',
          '#endif',
          'vQLeaf = step(abs(surface - 13.0), 0.5);',
          // Grass (surface 10) sways by its own height along the blade, not the world's.
          'float qGrass = step(abs(surface - 10.0), 0.5);',
          'float qBlade = clamp(transformed.y / 0.34, 0.0, 1.0);',
          'vQGrass = qGrass;',
          'vQBlade = qBlade * qGrass;',
          'vQPine = tkind;',
          'vQDab = dab;',
          'vQBaseY = qBase.y;',
          'vQSeed = fract(sin(dot(qBase.xz, vec2(12.9898, 78.233))) * 43758.5453);',
          // Bare branches: a deciduous crown draws in toward its trunk.
          'float qThin = vQLeaf * (1.0 - tkind) * uBare;',
          'transformed.xz *= 1.0 - 0.18 * qThin;',
          'float qPhase = qBase.x * 0.37 + qBase.z * 0.61;',
          'float qSway = max(transformed.y - 0.25, 0.0) * (1.0 - qGrass);',
          'float qWind = 1.0 + uStorm * 1.6;',
          'transformed.x += sin(uTime * (1.3 + uStorm) + qPhase) * qSway * qSway * 0.035 * qWind;',
          'transformed.z += cos(uTime * (1.05 + uStorm) + qPhase * 1.3) * qSway * qSway * 0.025 * qWind;',
          // Gusts travel across the field (the phase comes from the world position), patchy and
          // stronger in a storm, with a small steady rustle under them.
          'if (qGrass > 0.5) {',
          '  float qw = qBlade * qBlade;',
          '  float qGust = 0.5 + 0.5 * sin(dot(qBase.xz, vec2(0.17, 0.13)) - uTime * 1.6);',
          '  float qPatch = 0.5 + 0.5 * sin(dot(qBase.xz, vec2(-0.045, 0.06)) + uTime * 0.31);',
          '  float qA = (0.22 * sin(uTime * 1.7 + qPhase) + 0.78 * qGust * (0.35 + 0.65 * qPatch)) * qw * 0.075 * qWind;',
          '  float qB = 0.02 * cos(uTime * 2.3 + qPhase * 1.7) * qw * qWind;',
          '  vec3 qD = (vec4(0.8 * qA - 0.6 * qB, 0.0, 0.6 * qA + 0.8 * qB, 0.0) * qModel).xyz;',
          '  transformed += qD / max(dot(qModel[0].xyz, qModel[0].xyz), 0.0001);',
          '}',
          'vQWorld = (qModel * vec4(transformed, 1.0)).xyz;',
          'vQUp = normalize(mat3(qModel) * objectNormal);',
        ].join('\n'),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float uSnow;',
          'uniform vec3 uSeasonTint;',
          'uniform float uAutumn;',
          'uniform float uBare;',
          'uniform float uBlossom;',
          'uniform float uNight;',
          'varying float vQDab;',
          'varying float vQBaseY;',
          'varying float vQLeaf;',
          'varying float vQPine;',
          'varying vec3 vQWorld;',
          'varying vec3 vQUp;',
          'varying float vQSeed;',
          'varying float vQGrass;',
          'varying float vQBlade;',
          NOISE_GLSL,
          LIGHT_MAP_GLSL,
        ].join('\n'),
      )
      .replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          '{',
          '  vec3 c = diffuseColor.rgb;',
          '  float decid = vQLeaf * (1.0 - vQPine);',
          '  float far = clamp(length(fwidth(vQWorld.xz)) * 4.0, 0.0, 1.0);',
          '  if (vQLeaf > 0.5) {',
          '    c *= uSeasonTint;',
          '    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));',
          '    if (decid > 0.5 && uAutumn > 0.001) {',
          // Each tree its own autumn: gold, amber, rust or red, with a little green left low down.
          '      vec3 gold = vec3(0.78, 0.5, 0.08);',
          '      vec3 amber = vec3(0.8, 0.33, 0.06);',
          '      vec3 rust = vec3(0.6, 0.18, 0.05);',
          '      vec3 red = vec3(0.62, 0.11, 0.07);',
          '      float s = vQSeed;',
          '      vec3 au = s < 0.35 ? gold : s < 0.65 ? amber : s < 0.85 ? rust : red;',
          '      au = mix(au, gold, qNoise(vQWorld.xz * 2.5 + s * 10.0) * 0.4);',
          '      float k = uAutumn * (0.75 + 0.25 * qNoise(vQWorld.xz * 1.7));',
          '      c = mix(c, au * (0.55 + lum * 2.4), k);',
          '    }',
          // Blossom on some of the wood's trees only (a wild cherry or a blackthorn among fresh
          // green, not a white and pink forest), and dab by dab: each dab (its `dab` attribute carries
          // a fraction of its own, trees.ts) is a pink or white stroke or stays green, and the core
          // stays the crown's shade. Speckles at seven to a tile cut each dab in two, which close up
          // read as a crown of crumpled pink and olive paper; far crowns take a soft tint.
          '    float qBloomTree = step(vQSeed, 0.42);',
          '    if (decid > 0.5 && uBlossom > 0.001 && qBloomTree > 0.5) {',
          '      float qH = fract(vQDab + vQSeed * 7.13);',
          '      vec3 petal = fract(qH * 7.31) < 0.55 ? vec3(0.93, 0.76, 0.8) : vec3(0.94, 0.88, 0.87);',
          '      float onDab = step(0.5, vQDab) * step(qH, 0.42 * uBlossom);',
          '      c = mix(c, petal * 0.84, mix(onDab * 0.92, uBlossom * 0.35, far));',
          '    }',
          '    if (decid > 0.5 && uBare > 0.001) {',
          // Bare: warm grey-brown twigs, mottled, with holes through to the boughs.
          '      float tw = qNoise(vQWorld.xz * 6.0 + vQWorld.y * 4.0);',
          '      vec3 twig = mix(vec3(0.13, 0.08, 0.05), vec3(0.3, 0.2, 0.13), tw);',
          '      c = mix(c, twig, uBare * (1.0 - 0.7 * step(0.5, vQDab)));',
          '      float hole = qNoise(vQWorld.xz * 3.6 + vQWorld.y * 5.0 + vQSeed * 7.0);',
          '      if (vQDab < 0.5 && hole < (uBare - 0.3) * 0.85 * (1.0 - far)) discard;',
          '    }',
          '  }',
          // Grass takes the season's tint, goes to straw and gold in autumn (the tips first) and
          // dull and flat in winter.
          '  if (vQGrass > 0.5) {',
          '    c *= uSeasonTint;',
          '    float glum = dot(c, vec3(0.2126, 0.7152, 0.0722));',
          '    float gn = qNoise(vQWorld.xz * 1.3 + 4.0);',
          '    vec3 straw = mix(vec3(0.74, 0.58, 0.24), vec3(0.64, 0.4, 0.13), gn);',
          '    float ak = uAutumn * (0.55 + 0.45 * vQBlade) * (0.75 + 0.25 * gn);',
          '    c = mix(c, straw * (0.5 + glum * 1.5), clamp(ak, 0.0, 0.9));',
          '    float dull = clamp(uSnow * 0.55 + uBare * 0.3, 0.0, 0.7);',
          '    c = mix(c, vec3(0.52, 0.47, 0.34) * (0.75 + glum * 1.6), dull);',
          '  }',
          // Snow on upward faces: the pines hold it in thick tiers, bare twigs a dusting. Blades
          // take it by their own height, on the upper part, since they stand nearly upright.
          '  if (uSnow > 0.001) {',
          '    float up = mix(smoothstep(0.3, 0.85, vQUp.y), mix(0.45, 1.0, smoothstep(0.1, 0.6, vQBlade)), vQGrass);',
          '    float hold = mix(0.85, 0.8, vQPine) * (1.0 - decid * uBare * 0.7);',
          '    float n = qNoise(vQWorld.xz * 5.0 + vQWorld.y * 2.0);',
          '    float cover = up * hold * smoothstep(0.2, 0.6, uSnow * 1.2 + n * 0.4 - 0.2);',
          '    c = mix(c, vec3(0.86, 0.89, 0.94), clamp(cover, 0.0, 0.95));',
          '  }',
          '  diffuseColor.rgb = c;',
          '}',
        ].join('\n'),
      )
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          // Lit from below. Lamplight from the light map warms the crown's underside, most low
          // on the crown and on faces turned down. Through the shared curve (qLamp, its
          // ceiling where pools crowd; the crown's own height fade is qK's), by night squared and
          // on the warm grey albedo the ground takes it on (qLampAlbedo), so lamplit leaves turn warm
          // rather than neon green; a little stronger than the ground, since leaves face the pool.
          '{',
          '  float qK = (1.0 - smoothstep(0.1, 1.7, vQWorld.y - vQBaseY)) * (0.55 + 0.45 * max(0.0, -vQUp.y));',
          '  totalEmissiveRadiance += qLampAlbedo(diffuseColor.rgb) * qLamp(vQWorld.xz, 0.0) * (uNight * uNight) * qK;',
          '}',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => 'qoti-foliage-v2b';
  return m;
}
