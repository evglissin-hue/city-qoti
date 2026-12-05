// C3D: one BatchedMesh for many distinct geometries (every building with its own variant,
// customization and stock piles) in a single draw call. Geometries are keyed and shared between
// items with the same key; the batch grows (and compacts) as needed.
import { BatchedMesh, Box3, Matrix4, type BufferGeometry, type Material, type Scene } from 'three';

const held = new Matrix4();
const box = new Box3();

interface Geo {
  id: number;
  refs: number;
}

export class KeyedBatch {
  readonly mesh: BatchedMesh;
  private readonly geos = new Map<string, Geo>();
  private readonly items = new Map<number, { instance: number; key: string }>();
  private maxVertices: number;

  constructor(scene: Scene, material: Material, instances = 64, vertices = 120_000) {
    this.maxVertices = vertices;
    this.mesh = new BatchedMesh(instances, vertices, vertices * 2, material);
    this.mesh.sortObjects = false;
    // The batch culls per object itself; its own bounds are never computed, so skip the whole-mesh test.
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  /**
   * Shows geometry `key` for item `id` at matrix `m`; `make` builds the geometry when it is new.
   * V1X: returns whether anything on screen changed (a new item, a new key or a new matrix), so a
   * static layer can leave the still-frame cache alone when a rebuild changed nothing.
   */
  set(id: number, key: string, make: () => BufferGeometry, m: Matrix4): boolean {
    const cur = this.items.get(id);
    if (cur && cur.key === key) {
      if (this.mesh.getMatrixAt(cur.instance, held).equals(m)) return false;
      this.mesh.setMatrixAt(cur.instance, m);
      return true;
    }
    const geo = this.acquire(key, make);
    if (cur) {
      this.mesh.setGeometryIdAt(cur.instance, geo);
      this.release(cur.key);
      cur.key = key;
      this.mesh.setMatrixAt(cur.instance, m);
      return true;
    }
    const instance = this.addInstance(geo);
    this.mesh.setMatrixAt(instance, m);
    this.items.set(id, { instance, key });
    return true;
  }

  /** The key an item shows now. */
  keyOf(id: number): string | undefined {
    return this.items.get(id)?.key;
  }

  /** P6C: the world height of the top of item `id` (its geometry's bounds at its matrix), or null. */
  topOf(id: number): number | null {
    const cur = this.items.get(id);
    const geo = cur && this.geos.get(cur.key);
    if (!cur || !geo) return null;
    this.mesh.getBoundingBoxAt(geo.id, box);
    if (box.isEmpty()) return null;
    return box.applyMatrix4(this.mesh.getMatrixAt(cur.instance, held)).max.y;
  }

  has(id: number): boolean {
    return this.items.has(id);
  }

  ids(): number[] {
    return [...this.items.keys()];
  }

  remove(id: number): void {
    const cur = this.items.get(id);
    if (!cur) return;
    this.mesh.deleteInstance(cur.instance);
    this.release(cur.key);
    this.items.delete(id);
  }

  private acquire(key: string, make: () => BufferGeometry): number {
    const g = this.geos.get(key);
    if (g) {
      g.refs++;
      return g.id;
    }
    const geometry = make();
    const id = this.addGeometry(geometry);
    geometry.dispose();
    this.geos.set(key, { id, refs: 1 });
    return id;
  }

  private release(key: string): void {
    const g = this.geos.get(key);
    if (!g) return;
    g.refs--;
    if (g.refs <= 0) {
      this.mesh.deleteGeometry(g.id);
      this.geos.delete(key);
    }
  }

  private addGeometry(geometry: BufferGeometry): number {
    const verts = geometry.getAttribute('position').count;
    if (verts > this.mesh.unusedVertexCount) {
      this.mesh.optimize();
      if (verts > this.mesh.unusedVertexCount) {
        this.maxVertices = Math.max(this.maxVertices * 2, this.maxVertices + verts * 2);
        this.mesh.setGeometrySize(this.maxVertices, this.maxVertices * 2);
      }
    }
    return this.mesh.addGeometry(geometry);
  }

  private addInstance(geo: number): number {
    if (this.mesh.instanceCount >= this.mesh.maxInstanceCount) {
      this.mesh.setInstanceCount(this.mesh.maxInstanceCount * 2);
    }
    return this.mesh.addInstance(geo);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geos.clear();
    this.items.clear();
  }
}
