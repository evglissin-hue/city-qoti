// The town's decor in one draw. Every kind of piece at both its levels lies in one BatchedMesh, so a
// bench can have six looks and a fence its ends and corners for no draw at all: a look is a geometry,
// not a mesh. What a frame costs is the pieces in view, each a line in one multi-draw.
//
// It keeps the rules of the field it stands in for (lod.ts, `InstanceField`, which the orchards still
// use): a piece draws near within the detail distance and far beyond it, holding its level inside a
// band round the line, small props without a far level of their own shrink away there, and nothing is
// sorted again until the camera has moved enough to matter.
import {
  BatchedMesh,
  BoxGeometry,
  Float32BufferAttribute,
  Frustum,
  Matrix4,
  Sphere,
  Uint8BufferAttribute,
  Vector3,
  type BufferGeometry,
  type Material,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import { LOD_HYSTERESIS, levelFor, type FieldKind, type Level } from './lod';

/** Vertices the batch opens with; it doubles as it needs to. */
const VERTICES = 90_000;

interface Piece {
  key: string;
  /** Its place in the batch. */
  id: number;
  x: number;
  y: number;
  z: number;
  level: Level | undefined;
  /** What the batch holds for it now: which geometry, whether it shows and how far it has shrunk. */
  geo: number;
  shown: boolean;
  shrink: number;
}

const held = new Matrix4();

/** A geometry with every attribute a kit's has and nothing to see: what an empty batch compiles with. */
function nothing(): BufferGeometry {
  const g = new BoxGeometry(0.001, 0.001, 0.001).toNonIndexed();
  const n = g.getAttribute('position').count;
  g.deleteAttribute('uv');
  g.setAttribute('color', new Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('glow', new Float32BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('surface', new Uint8BufferAttribute(new Uint8Array(n), 1));
  return g;
}

export class PieceBatch {
  readonly mesh: BatchedMesh;
  /** Pieces drawn at the last sort, a level (for stats and tests). */
  readonly drawn = { high: 0, low: 0 };
  private readonly geos = new Map<string, Record<Level, number>>();
  private readonly kinds = new Map<string, FieldKind>();
  private readonly pieces: Piece[] = [];
  private readonly matrices: Matrix4[] = [];
  private live = 0;
  private vertices: number;
  private dirty = true;
  private detail = 80;
  private readonly lastPos = new Vector3(Infinity, 0, 0);
  private readonly lastDir = new Vector3();
  private readonly dir = new Vector3();
  private readonly frustum = new Frustum();
  private readonly viewProj = new Matrix4();
  private readonly sphere = new Sphere();

  constructor(
    private readonly scene: Scene,
    material: Material,
    private readonly kindFor: (key: string) => FieldKind,
    vertices = VERTICES,
  ) {
    this.vertices = vertices;
    this.mesh = new BatchedMesh(256, vertices, 1, material);
    this.mesh.sortObjects = false;
    this.mesh.perObjectFrustumCulled = false;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.name = 'decor';
    // A batch has no attributes until its first geometry, and a batch first drawn without them stays
    // compiled for a mesh that has none.
    this.mesh.addGeometry(nothing());
    // Whoever has only the scene to go by (a test, the debug panel) can ask what stands in it.
    this.mesh.userData.standing = () => this.standing();
    scene.add(this.mesh);
  }

  /** How many vertices the geometries take (a budget's number). */
  get used(): number {
    return this.vertices - this.mesh.unusedVertexCount;
  }

  /** The kinds the batch holds geometry for. */
  keys(): string[] {
    return [...this.geos.keys()];
  }

  /** Every piece standing: its key, level and whether it shows (for tests). */
  standing(): { key: string; level: Level | undefined; shown: boolean }[] {
    return this.pieces.slice(0, this.live).map(({ key, level, shown }) => ({ key, level, shown }));
  }

  private kind(key: string): FieldKind {
    let k = this.kinds.get(key);
    if (!k) this.kinds.set(key, (k = this.kindFor(key)));
    return k;
  }

  private add(g: BufferGeometry): number {
    const n = g.getAttribute('position').count;
    if (n > this.mesh.unusedVertexCount) {
      this.vertices = Math.max(this.vertices * 2, this.vertices + n);
      this.mesh.setGeometrySize(this.vertices, 1);
    }
    return this.mesh.addGeometry(g);
  }

  private geometry(key: string, level: Level): number {
    let ids = this.geos.get(key);
    if (!ids) this.geos.set(key, (ids = { high: -1, low: -1 }));
    if (ids[level] < 0) {
      const k = this.kind(key);
      ids[level] = level === 'low' && k.low === k.high ? this.geometry(key, 'high') : this.add(k[level]);
    }
    return ids[level];
  }

  /** Replaces every piece: `key` names its kind (and look), `matrix` places it. */
  set(instances: Iterable<{ key: string; matrix: Matrix4 }>): void {
    let i = 0;
    for (const { key, matrix } of instances) {
      const e = matrix.elements;
      let p = this.pieces[i];
      if (!p) {
        if (this.mesh.instanceCount >= this.mesh.maxInstanceCount)
          this.mesh.setInstanceCount(this.mesh.maxInstanceCount * 2);
        // Its geometry comes when it is first seen: a town's far side costs nothing until then.
        const id = this.mesh.addInstance(0);
        this.mesh.setVisibleAt(id, false);
        p = { key, id, x: 0, y: 0, z: 0, level: undefined, geo: 0, shown: false, shrink: 1 };
        this.pieces.push(p);
        this.matrices.push(new Matrix4());
      }
      const kept = p.key === key && this.matrices[i]!.equals(matrix);
      if (!kept) {
        p.key = key;
        p.level = undefined;
        p.x = e[12]!;
        p.y = e[13]!;
        p.z = e[14]!;
        p.shrink = 1;
        this.matrices[i]!.copy(matrix);
        this.mesh.setMatrixAt(p.id, matrix);
      }
      i++;
    }
    this.live = i;
    for (; i < this.pieces.length; i++) this.show(this.pieces[i]!, false);
    this.dirty = true;
  }

  private show(p: Piece, on: boolean): void {
    if (p.shown === on) return;
    p.shown = on;
    this.mesh.setVisibleAt(p.id, on);
  }

  /** The detail distance in tiles (the preset's decor distance). */
  setDetail(distance: number): void {
    if (distance === this.detail) return;
    this.detail = distance;
    this.dirty = true;
  }

  /** Sorts the pieces again when the camera moved enough or they changed. True if it did. */
  update(camera: PerspectiveCamera, focus: Vector3): boolean {
    camera.getWorldDirection(this.dir);
    const focusDist = camera.position.distanceTo(focus);
    const moved = camera.position.distanceTo(this.lastPos);
    const turned = this.dir.angleTo(this.lastDir);
    if (!this.dirty && moved < 0.4 + focusDist * 0.02 && turned < 0.02) return false;
    this.dirty = false;
    this.lastPos.copy(camera.position);
    this.lastDir.copy(this.dir);
    // A little more than what is in view, so a small move uncovers nothing missing; and what stands
    // just out of it may still throw its shadow in.
    this.sort(camera, 3 + focusDist * 0.06);
    return true;
  }

  private sort(camera: PerspectiveCamera, margin: number): void {
    camera.updateMatrixWorld();
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProj);
    const cam = camera.position;
    const { detail } = this;
    const band = (detail * LOD_HYSTERESIS) / 2;
    const fadeFrom = detail * 0.85;
    const fadeTo = detail + band;
    this.drawn.high = 0;
    this.drawn.low = 0;
    for (let i = 0; i < this.live; i++) {
      const p = this.pieces[i]!;
      const kind = this.kind(p.key);
      this.sphere.center.set(p.x, p.y + kind.height / 2, p.z);
      this.sphere.radius = 1 + kind.height / 2 + margin;
      if (!this.frustum.intersectsSphere(this.sphere)) {
        this.show(p, false);
        continue;
      }
      const d = Math.sqrt((p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2);
      p.level = levelFor(p.level, d, detail);
      if (kind.small && d >= fadeTo) {
        this.show(p, false);
        continue;
      }
      const geo = this.geometry(p.key, p.level);
      if (geo !== p.geo) {
        p.geo = geo;
        this.mesh.setGeometryIdAt(p.id, geo);
      }
      const shrink = kind.small && d > fadeFrom ? Math.max(0, 1 - (d - fadeFrom) / (fadeTo - fadeFrom)) : 1;
      if (shrink !== p.shrink) {
        p.shrink = shrink;
        held.copy(this.matrices[i]!);
        for (const e of [0, 1, 2, 4, 5, 6, 8, 9, 10]) held.elements[e]! *= shrink;
        this.mesh.setMatrixAt(p.id, held);
      }
      this.show(p, true);
      this.drawn[p.level]++;
    }
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.dispose();
    this.geos.clear();
    this.kinds.clear();
    this.pieces.length = 0;
    this.live = 0;
  }
}
