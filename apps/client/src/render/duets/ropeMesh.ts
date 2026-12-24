// A rope that moves: the same laid tube the kits draw (@qoti/art `rope.ts`), written again each frame along
// whatever line it hangs in. One mesh a rope, and nothing allocated once it is made.
import { ROPE_LAY, ROPE_SIDES, ropeHex, ropeOut, type V3 } from '@qoti/art';
import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Mesh, type Material } from 'three';

/** The most rings a rope is written with, however long. */
const MOST = 190;
const ROUND = Array.from({ length: ROPE_SIDES }, (_, k): [number, number] => [
  Math.cos((k / ROPE_SIDES) * Math.PI * 2),
  Math.sin((k / ROPE_SIDES) * Math.PI * 2),
]);

export class RopeMesh {
  readonly mesh: Mesh;
  private readonly pos: Float32BufferAttribute;
  private readonly nor: Float32BufferAttribute;
  private readonly rings: number;
  /** The line it lies along, x y z a ring. */
  private readonly line: Float32Array;

  /** `length` tiles of it, `r` tiles thick from its middle. */
  constructor(
    material: Material,
    length: number,
    private readonly r: number,
  ) {
    this.rings = Math.max(6, Math.min(MOST, Math.ceil(length / (r * ROPE_LAY))));
    const n = this.rings * ROPE_SIDES;
    this.line = new Float32Array(this.rings * 3);
    const g = new BufferGeometry();
    this.pos = new Float32BufferAttribute(new Float32Array(n * 3), 3);
    this.nor = new Float32BufferAttribute(new Float32Array(n * 3), 3);
    this.pos.setUsage(DynamicDrawUsage);
    this.nor.setUsage(DynamicDrawUsage);
    const col = new Float32Array(n * 3);
    const index: number[] = [];
    const c = new Color();
    for (let i = 0; i < this.rings; i++)
      for (let k = 0; k < ROPE_SIDES; k++) {
        c.setHex(ropeHex(i, k)).toArray(col, (i * ROPE_SIDES + k) * 3);
        if (i + 1 === this.rings) continue;
        const a = i * ROPE_SIDES + k;
        const b = i * ROPE_SIDES + ((k + 1) % ROPE_SIDES);
        // Cut along the lay, as the kits' rope is.
        index.push(a, b, a + ROPE_SIDES, b, b + ROPE_SIDES, a + ROPE_SIDES);
      }
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nor);
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.setAttribute('glow', new Float32BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('surface', new Float32BufferAttribute(new Float32Array(n), 1));
    g.setIndex(index);
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  /** Lays it along a line of points, eased through them. */
  lay(points: readonly V3[]): void {
    const { line, rings } = this;
    const last = points.length - 1;
    for (let i = 0; i < rings; i++) {
      const at = (i / (rings - 1)) * last;
      const k = Math.min(last - 1, Math.floor(at));
      const t = at - k;
      const a = points[Math.max(0, k - 1)]!;
      const b = points[k]!;
      const c = points[k + 1]!;
      const d = points[Math.min(last, k + 2)]!;
      for (let j = 0; j < 3; j++)
        line[i * 3 + j] =
          0.5 *
          (2 * b[j]! +
            (c[j]! - a[j]!) * t +
            (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]!) * t * t +
            (3 * b[j]! - a[j]! - 3 * c[j]! + d[j]!) * t * t * t);
    }
    this.write();
  }

  /** Hangs it between two points, `sag` tiles below the straight. */
  hang(a: V3, b: V3, sag: number): void {
    const { line, rings } = this;
    for (let i = 0; i < rings; i++) {
      const t = i / (rings - 1);
      line[i * 3] = a[0] + (b[0] - a[0]) * t;
      line[i * 3 + 1] = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t);
      line[i * 3 + 2] = a[2] + (b[2] - a[2]) * t;
    }
    this.write();
  }

  private write(): void {
    const { line, rings, r } = this;
    const p = this.pos.array as Float32Array;
    const n = this.nor.array as Float32Array;
    let ux = 0;
    let uy = 1;
    let uz = 0;
    for (let i = 0; i < rings; i++) {
      const a = Math.max(0, i - 1) * 3;
      const b = Math.min(rings - 1, i + 1) * 3;
      let tx = line[b]! - line[a]!;
      let ty = line[b + 1]! - line[a + 1]!;
      let tz = line[b + 2]! - line[a + 2]!;
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl;
      ty /= tl;
      tz /= tl;
      if (i === 0 && Math.abs(ty) > 0.9) {
        ux = 1;
        uy = 0;
      }
      // Square to the line, carried along it, so the lay never twists where it bends.
      let wx = ty * uz - tz * uy;
      let wy = tz * ux - tx * uz;
      let wz = tx * uy - ty * ux;
      const wl = Math.hypot(wx, wy, wz) || 1;
      wx /= wl;
      wy /= wl;
      wz /= wl;
      ux = wy * tz - wz * ty;
      uy = wz * tx - wx * tz;
      uz = wx * ty - wy * tx;
      for (let k = 0; k < ROPE_SIDES; k++) {
        const [c, s] = ROUND[k]!;
        const o = (i * ROPE_SIDES + k) * 3;
        const nx = ux * c + wx * s;
        const ny = uy * c + wy * s;
        const nz = uz * c + wz * s;
        const out = r * ropeOut(i, k);
        n[o] = nx;
        n[o + 1] = ny;
        n[o + 2] = nz;
        p[o] = line[i * 3]! + nx * out;
        p[o + 1] = line[i * 3 + 1]! + ny * out;
        p[o + 2] = line[i * 3 + 2]! + nz * out;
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
