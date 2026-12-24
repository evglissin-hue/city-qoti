// A length of ribbon that moves: a flat strip with a front and a back, written again each frame along whatever
// line it hangs in. One mesh each, and nothing allocated once it is made.
import { RIBBON, RIBBON_DARK, type V3 } from '@qoti/art';
import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Mesh, type Material } from 'three';

export class RibbonMesh {
  readonly mesh: Mesh;
  private readonly pos: Float32BufferAttribute;
  private readonly nor: Float32BufferAttribute;

  /** `n` lengths of it, `w` tiles wide from its middle. */
  constructor(
    material: Material,
    private readonly n: number,
    private readonly w: number,
  ) {
    // Two edges a point, and the back of it apart from the front.
    const count = (n + 1) * 4;
    const g = new BufferGeometry();
    this.pos = new Float32BufferAttribute(new Float32Array(count * 3), 3);
    this.nor = new Float32BufferAttribute(new Float32Array(count * 3), 3);
    this.pos.setUsage(DynamicDrawUsage);
    this.nor.setUsage(DynamicDrawUsage);
    const col = new Float32Array(count * 3);
    const c = new Color();
    const index: number[] = [];
    for (let i = 0; i <= n; i++)
      for (let k = 0; k < 4; k++) {
        c.setHex(k < 2 ? RIBBON : RIBBON_DARK).toArray(col, (i * 4 + k) * 3);
        if (k % 2 || i === n) continue;
        const a = i * 4 + k;
        if (k === 0) index.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
        else index.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
      }
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.setAttribute('glow', new Float32BufferAttribute(new Float32Array(count), 1));
    g.setAttribute('surface', new Float32BufferAttribute(new Float32Array(count), 1));
    g.setIndex(index);
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  /** Lays it along a line of points; `side` says which way its width lies at each. */
  lay(points: readonly V3[], side: (u: number) => V3): void {
    const p = this.pos.array as Float32Array;
    const o = this.nor.array as Float32Array;
    const last = points.length - 1;
    const at = (u: number): V3 => {
      const k = Math.min(last - 1, Math.floor(u * last));
      const t = u * last - k;
      const [a, b] = [points[k]!, points[k + 1]!];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    };
    for (let i = 0; i <= this.n; i++) {
      const u = i / this.n;
      const c = at(u);
      const [a, b] = [at(Math.max(0, u - 1 / this.n)), at(Math.min(1, u + 1 / this.n))];
      const s = side(u);
      const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      let nx = d[1] * s[2] - d[2] * s[1];
      let ny = d[2] * s[0] - d[0] * s[2];
      let nz = d[0] * s[1] - d[1] * s[0];
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      for (let k = 0; k < 4; k++) {
        const e = (k % 2 ? 1 : -1) * this.w;
        const way = k < 2 ? 1 : -1;
        const v = (i * 4 + k) * 3;
        p[v] = c[0] + s[0] * e + nx * 0.0008 * way;
        p[v + 1] = c[1] + s[1] * e + ny * 0.0008 * way;
        p[v + 2] = c[2] + s[2] * e + nz * 0.0008 * way;
        o[v] = nx * way;
        o[v + 1] = ny * way;
        o[v + 2] = nz * way;
      }
    }
    this.pos.needsUpdate = true;
    this.nor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
