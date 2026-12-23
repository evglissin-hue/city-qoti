// A rope that moves: the same laid tube the kits draw (@qoti/art `rope.ts`), written again each frame along
// whatever line it hangs in. One mesh a rope, no allocation once it is made.
import { hang, ROPE_SIDES, ropeHex, ropeTube, type V3 } from '@qoti/art';
import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Mesh, type Material } from 'three';

export class RopeMesh {
  readonly mesh: Mesh;
  private readonly pos: Float32BufferAttribute;
  private readonly nor: Float32BufferAttribute;

  /** `rings` points along it, `r` tiles thick from its middle. */
  constructor(
    material: Material,
    private readonly rings: number,
    private readonly r: number,
  ) {
    const n = rings * ROPE_SIDES;
    const g = new BufferGeometry();
    // Two rows a ring, so each length keeps its strand's color to its edge.
    const quads = (rings - 1) * ROPE_SIDES;
    this.pos = new Float32BufferAttribute(new Float32Array(quads * 4 * 3), 3);
    this.nor = new Float32BufferAttribute(new Float32Array(quads * 4 * 3), 3);
    this.pos.setUsage(DynamicDrawUsage);
    this.nor.setUsage(DynamicDrawUsage);
    const col = new Float32Array(quads * 4 * 3);
    const index: number[] = [];
    const c = new Color();
    let q = 0;
    for (let i = 0; i + 1 < rings; i++)
      for (let k = 0; k < ROPE_SIDES; k++, q++) {
        c.setHex(ropeHex(i, k));
        for (let v = 0; v < 4; v++) c.toArray(col, (q * 4 + v) * 3);
        index.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
      }
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.setAttribute('glow', new Float32BufferAttribute(new Float32Array(quads * 4), 1));
    g.setAttribute('surface', new Float32BufferAttribute(new Float32Array(quads * 4), 1));
    g.setIndex(index);
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    void n;
  }

  /** Lays it along a line of `rings` points. */
  lay(line: readonly V3[]): void {
    const rings = ropeTube(line);
    const { r } = this;
    const p = this.pos.array as Float32Array;
    const n = this.nor.array as Float32Array;
    let o = 0;
    const put = (i: number, k: number): void => {
      const u = rings[i]![k % ROPE_SIDES]!;
      const at = line[i]!;
      p[o] = at[0] + u[0] * r;
      p[o + 1] = at[1] + u[1] * r;
      p[o + 2] = at[2] + u[2] * r;
      n[o] = u[0];
      n[o + 1] = u[1];
      n[o + 2] = u[2];
      o += 3;
    };
    for (let i = 0; i + 1 < this.rings; i++)
      for (let k = 0; k < ROPE_SIDES; k++) {
        put(i, k);
        put(i + 1, k);
        put(i + 1, k + 1);
        put(i, k + 1);
      }
    this.pos.needsUpdate = true;
    this.nor.needsUpdate = true;
  }

  /** Hangs it between two points, `sag` tiles below the straight. */
  hang(a: V3, b: V3, sag: number): void {
    this.lay(hang(a, b, sag, this.rings - 1));
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
