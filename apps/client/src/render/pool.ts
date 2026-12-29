// A growable InstancedMesh refilled every frame (carts, ponies, animals): push matrices, then
// finish. One draw call per pool; only the filled range is uploaded. A part that bends (a cow's back, a
// horse's poll, a tail) is pushed with its flex (packages/art/src/flex.ts), which the figures' material reads.
import { flexAttributes, writeFlex, type Flex } from '@qoti/art';
import {
  BufferGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  type InstancedBufferAttribute,
  type Material,
  type Matrix4,
  type Scene,
} from 'three';

/** A geometry's own attributes under a new one, with the two of `count` instances' bends (none bent): the source is not touched. */
export function bendable(
  source: BufferGeometry,
  count: number,
): { geometry: BufferGeometry; bends: [InstancedBufferAttribute, InstancedBufferAttribute] } {
  const geometry = new BufferGeometry();
  geometry.name = source.name;
  for (const [name, a] of Object.entries(source.attributes)) geometry.setAttribute(name, a);
  if (source.index) geometry.setIndex(source.index);
  geometry.boundingBox = source.boundingBox;
  geometry.boundingSphere = source.boundingSphere;
  return { geometry, bends: flexAttributes(geometry, count) };
}

export class FramePool {
  mesh: InstancedMesh;
  n = 0;
  private bends!: [InstancedBufferAttribute, InstancedBufferAttribute];
  /** It has been in a picture: until then it is shown with nobody in it, for the graphics card to have its shape in time. */
  private seen = false;
  /** Whether anything in it was bent this frame, and the last: only then are the bends uploaded. */
  private bent = false;
  private wasBent = false;

  constructor(
    private readonly scene: Scene,
    private readonly geometry: BufferGeometry,
    private readonly material: Material,
    capacity = 16,
  ) {
    this.mesh = this.make(capacity);
  }

  private make(capacity: number): InstancedMesh {
    const { geometry, bends } = bendable(this.geometry, capacity);
    this.bends = bends;
    const mesh = new InstancedMesh(geometry, this.material, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.scene.add(mesh);
    return mesh;
  }

  push(m: Matrix4, flex?: Readonly<Flex>): void {
    if (this.n >= this.mesh.instanceMatrix.count) {
      const old = this.mesh;
      const keep = old.instanceMatrix.array as Float32Array;
      const was = this.bends;
      this.mesh = this.make(old.instanceMatrix.count * 2);
      (this.mesh.instanceMatrix.array as Float32Array).set(keep);
      for (const k of [0, 1] as const)
        (this.bends[k].array as Float32Array).set(was[k].array as Float32Array);
      this.scene.remove(old);
      old.dispose();
    }
    m.toArray(this.mesh.instanceMatrix.array as Float32Array, this.n * 16);
    writeFlex(this.bends[0].array as Float32Array, this.bends[1].array as Float32Array, this.n, flex);
    if (flex) this.bent = true;
    this.n++;
  }

  /** Whether to show it, for a layer that hides the pools with nobody in them (asked once a frame, after `finish`). */
  get shown(): boolean {
    const first = !this.seen;
    this.seen = true;
    return this.n > 0 || first;
  }

  begin(): void {
    this.n = 0;
    this.wasBent = this.bent;
    this.bent = false;
  }

  finish(): void {
    this.mesh.count = this.n;
    if (this.n === 0) return;
    const a = this.mesh.instanceMatrix as InstancedBufferAttribute;
    a.clearUpdateRanges();
    a.addUpdateRange(0, this.n * 16);
    a.needsUpdate = true;
    if (!this.bent && !this.wasBent) return;
    for (const b of this.bends) {
      b.clearUpdateRanges();
      b.addUpdateRange(0, this.n * 4);
      b.needsUpdate = true;
    }
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.dispose();
    this.geometry.dispose();
  }
}
