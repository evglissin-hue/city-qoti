// A small flat-shaded builder for rigged, tinted figures (residents and what they carry). Like
// ShapeBuilder, but every face also records a paint channel and a rig group, written as the
// `paint` and `rig` vertex attributes that the resident material reads:
//
// - paint 0 keeps the vertex color, 1 takes the instance color (clothes), 2 and 3 take the
//   per-instance fur tints (main and light fur). Tinted faces store a white shade, so baked
//   occlusion still darkens them.
// - rig 0 is rigid; the others swing in the vertex shader (see RIG and resident shader hooks).
import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three';
import type { V3 } from './geometry';

export const PAINT = { fixed: 0, cloth: 1, fur: 2, furLight: 3 } as const;
export type Paint = (typeof PAINT)[keyof typeof PAINT];

/** Rig groups and their pivots; the shader swings each group about its pivot. */
export const RIG = {
  none: 0,
  armL: 1,
  armR: 2,
  legL: 3,
  legR: 4,
  /** Ears wag on the head: they follow its turn (the shader nests the two). */
  ears: 5,
  tail: 6,
  /** P4F: the head (and what is worn on it) turns and nods about the neck. */
  head: 7,
  /** The old names of the legs (a foot was the whole leg before P4F). */
  footL: 3,
  footR: 4,
} as const;
export type Rig = (typeof RIG)[keyof typeof RIG];

/** Pivots in figure space (feet at y 0, facing +z). The shader keeps a copy of these numbers. */
export const RIG_PIVOTS: Record<Rig, V3> = {
  0: [0, 0, 0],
  1: [0.068, 0.148, 0],
  2: [-0.068, 0.148, 0],
  3: [0.03, 0.072, 0],
  4: [-0.03, 0.072, 0],
  5: [0, 0.255, 0.01],
  6: [0, 0.07, -0.06],
  7: [0, 0.165, 0.004],
};

export interface Channel {
  hex: number;
  paint?: Paint;
  rig?: Rig;
  /** C4P: darkens a tinted face (a hem, a cuff) by this factor; fixed faces ignore it. */
  shade?: number;
  /** V2C: the surface id (surface.ts) written for the face; 0 (plain) when absent. */
  surface?: number;
  /** P4F: a fur face whose paint and shade come per vertex from a lathe's tint (soft markings). */
  soft?: boolean;
}

/** P4F: one ring of a lathed body: height and the two radii (x and z) about the axis. */
export interface LatheRow {
  y: number;
  rx: number;
  rz: number;
}

/** P4F: the fur markings at a vertex: `t` blends the main fur (0) to the light fur (1); `shade` darkens. */
export interface SoftPaint {
  t: number;
  shade?: number;
}

export interface LatheOptions {
  /** Rings from top to bottom; a ring with both radii 0 is a pole. */
  rows: LatheRow[];
  seg: number;
  cx?: number;
  cz?: number;
  rig?: Rig;
  /** Slice 0 sits on +z at phase 0. */
  phase?: number;
  /** Per vertex radius factor (soft bumps, spines). */
  radial?: (i: number, j: number) => number;
  /** Crisp color regions per face (a vest, a hem): a channel, null to skip the face, undefined for soft fur. */
  face?: (i: number, j: number, ang: number) => Channel | null | undefined;
  /** Soft fur markings per vertex from its smooth normal and position. */
  tint?: (n: V3, p: V3) => SoftPaint;
}

/** The angle (radians from the front, -pi to pi) at the middle of a lathe slice. */
function sliceAngle(j: number, seg: number): number {
  const a = ((j + 0.5) / seg) * Math.PI * 2;
  return a > Math.PI ? a - Math.PI * 2 : a;
}

const ta = new Vector3();
const tb = new Vector3();
const tn = new Vector3();
const tmp = new Color();

export class RigBuilder {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly paint: number[] = [];
  private readonly rig: number[] = [];
  private readonly surfaces: number[] = [];
  private surfaceValue = 0;
  /** P4F: the rig group for faces whose channel names none (a hat builds on the head). */
  baseRig: Rig = RIG.none;
  /** P4F: scales the slices (and rings) of the lathes, ellipsoids and tubes added after it set, for far folk. */
  segScale = 1;
  private paintAt: ((p: V3) => SoftPaint | null) | null = null;

  /** While set, vertex normals come from this function (smooth shading) instead of the face. */
  private normalAt: ((p: V3) => V3 | null) | null = null;

  /** V2A: the surface id (surface.ts) written for vertices added after this call; 0 is plain. */
  surface(id: number): this {
    this.surfaceValue = id;
    return this;
  }

  get triangles(): number {
    return this.pos.length / 9;
  }

  tri(a: V3, b: V3, c: V3, ch: Channel, outward?: V3): this {
    ta.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    tb.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    tn.crossVectors(ta, tb);
    if (tn.lengthSq() === 0) return this;
    if (outward && tn.x * outward[0] + tn.y * outward[1] + tn.z * outward[2] < 0) {
      [b, c] = [c, b];
      tn.negate();
    }
    tn.normalize();
    for (const p of [a, b, c]) {
      let paint: number = ch.paint ?? PAINT.fixed;
      let shade = ch.shade;
      if (ch.soft && this.paintAt) {
        const sp = this.paintAt(p);
        if (sp) {
          paint = PAINT.fur + sp.t;
          shade = sp.shade;
        }
      }
      tmp.setHex(paint === PAINT.fixed ? ch.hex : 0xffffff);
      if (paint !== PAINT.fixed && shade !== undefined) tmp.multiplyScalar(shade);
      this.pos.push(p[0], p[1], p[2]);
      const n = this.normalAt?.(p);
      if (n) this.nor.push(n[0], n[1], n[2]);
      else this.nor.push(tn.x, tn.y, tn.z);
      this.col.push(tmp.r, tmp.g, tmp.b);
      this.paint.push(paint);
      this.rig.push(ch.rig ?? this.baseRig);
      this.surfaces.push(ch.surface ?? this.surfaceValue);
    }
    return this;
  }

  quad(a: V3, b: V3, c: V3, d: V3, ch: Channel, outward?: V3): this {
    return this.tri(a, b, c, ch, outward).tri(a, c, d, ch, outward);
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ch: Channel): this {
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], ch, [0, 1, 0]);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], ch, [0, -1, 0]);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], ch, [0, 0, 1]);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], ch, [0, 0, -1]);
    this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], ch, [1, 0, 0]);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], ch, [-1, 0, 0]);
    return this;
  }

  /**
   * A lathed ellipsoid: `seg` slices around y (slice 0 centered on +z when `phase` is 0) and
   * `rings` bands from top to bottom. `pick` chooses the channel per face from its mean direction,
   * so one body can carry a vest band, a light belly and a dark cap (null skips the face).
   */
  ellipsoid(
    c: V3,
    r: V3,
    seg: number,
    rings: number,
    pick: (nx: number, ny: number, nz: number, ring: number) => Channel | null,
    phase = Math.PI / seg,
    top = 0,
    bottom = Math.PI,
  ): this {
    seg = this.slices(seg);
    rings = this.slices(rings, 1, true);
    this.normalAt = (p) => {
      const x = (p[0] - c[0]) / (r[0] * r[0]);
      const y = (p[1] - c[1]) / (r[1] * r[1]);
      const z = (p[2] - c[2]) / (r[2] * r[2]);
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      return [x / l, y / l, z / l];
    };
    const at = (t: number, p: number): V3 => [
      c[0] + r[0] * Math.sin(t) * Math.sin(p),
      c[1] + r[1] * Math.cos(t),
      c[2] + r[2] * Math.sin(t) * Math.cos(p),
    ];
    for (let i = 0; i < rings; i++) {
      const t0 = top + ((bottom - top) * i) / rings;
      const t1 = top + ((bottom - top) * (i + 1)) / rings;
      const tm = (t0 + t1) / 2;
      for (let j = 0; j < seg; j++) {
        const p0 = (j / seg) * Math.PI * 2 + phase;
        const p1 = ((j + 1) / seg) * Math.PI * 2 + phase;
        const pm = (p0 + p1) / 2;
        const out: V3 = [Math.sin(tm) * Math.sin(pm), Math.cos(tm), Math.sin(tm) * Math.cos(pm)];
        const ch = pick(out[0], out[1], out[2], i);
        if (!ch) continue;
        const a = at(t0, p0);
        const b = at(t0, p1);
        const cc = at(t1, p1);
        const d = at(t1, p0);
        if (t0 <= 0.0001) this.tri(a, cc, d, ch, out);
        else if (t1 >= Math.PI - 0.0001) this.tri(a, b, cc, ch, out);
        else this.quad(a, b, cc, d, ch, out);
      }
    }
    this.normalAt = null;
    return this;
  }

  /** P4F: a floor for the slices of everything added after it is set (rounder hats and hems). */
  segMin = 0;

  private slices(n: number, min = 3, ring = false): number {
    if (this.segScale >= 1) return ring ? n : Math.max(n, this.segMin);
    return Math.max(min, Math.round(n * this.segScale));
  }

  /**
   * P4F: a smooth lathed body from rings of elliptical radii (a torso, a head, a limb, a hat). Normals
   * are averaged over the faces that share a vertex, so no facet shows; markings come per vertex
   * (`tint`, blended in the shader between the fur tints) and crisp regions per face (`face`).
   */
  lathe(o: LatheOptions): this {
    const { rows } = o;
    const seg = this.slices(o.seg);
    const cx = o.cx ?? 0;
    const cz = o.cz ?? 0;
    const phase = o.phase ?? 0;
    const rig = o.rig ?? RIG.none;
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    const grid: V3[][] = rows.map((r, i) =>
      Array.from({ length: seg }, (_, j) => {
        const a = (j / seg) * Math.PI * 2 + phase;
        const k = o.radial?.(i, j) ?? 1;
        return [cx + r.rx * k * Math.sin(a), r.y, cz + r.rz * k * Math.cos(a)] as V3;
      }),
    );
    const sums = new Map<string, Vector3>();
    const faces: { a: V3; b: V3; c: V3; d: V3; i: number; j: number; n: V3 }[] = [];
    const add = (p: V3, n: Vector3): void => {
      const k = key(p);
      const v = sums.get(k);
      if (v) v.add(n);
      else sums.set(k, n.clone());
    };
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const a = grid[i]![j]!;
        const b = grid[i]![j1]!;
        const c = grid[i + 1]![j1]!;
        const d = grid[i + 1]![j]!;
        const n = new Vector3().crossVectors(
          new Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]),
          new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
        );
        n.add(
          new Vector3().crossVectors(
            new Vector3(b[0] - c[0], b[1] - c[1], b[2] - c[2]),
            new Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2]),
          ),
        );
        for (const p of [a, b, c, d]) add(p, n);
        faces.push({ a, b, c, d, i, j, n: [n.x, n.y, n.z] });
      }
    }
    const normals = new Map<string, V3>();
    for (const [k, v] of sums) {
      v.normalize();
      normals.set(k, [v.x, v.y, v.z]);
    }
    this.normalAt = (p) => normals.get(key(p)) ?? null;
    const tint = o.tint;
    if (tint) {
      const tints = new Map<string, SoftPaint>();
      for (const row of grid)
        for (const p of row) {
          const k = key(p);
          const n = normals.get(k);
          if (n && !tints.has(k)) tints.set(k, tint(n, p));
        }
      this.paintAt = (p) => tints.get(key(p)) ?? null;
    }
    const soft: Channel = { hex: 0xffffff, paint: PAINT.fur, soft: true, rig };
    for (const f of faces) {
      let ch: Channel | null | undefined = o.face ? o.face(f.i, f.j, sliceAngle(f.j, seg)) : undefined;
      if (ch === null) continue;
      ch = ch ? { ...ch, rig: ch.rig ?? rig } : soft;
      const same = (p: V3, q: V3): boolean => key(p) === key(q);
      if (same(f.a, f.b)) this.tri(f.a, f.c, f.d, ch, f.n);
      else if (same(f.c, f.d)) this.tri(f.a, f.b, f.c, ch, f.n);
      else this.quad(f.a, f.b, f.c, f.d, ch, f.n);
    }
    this.normalAt = null;
    this.paintAt = null;
    return this;
  }

  /** An octahedron stretched to radii r: the cheapest rounded nub (8 faces). */
  nub(c: V3, r: V3, ch: Channel): this {
    const px: V3 = [c[0] + r[0], c[1], c[2]];
    const nx: V3 = [c[0] - r[0], c[1], c[2]];
    const py: V3 = [c[0], c[1] + r[1], c[2]];
    const ny: V3 = [c[0], c[1] - r[1], c[2]];
    const pz: V3 = [c[0], c[1], c[2] + r[2]];
    const nz: V3 = [c[0], c[1], c[2] - r[2]];
    for (const [a, b, y] of [
      [px, pz, py],
      [pz, nx, py],
      [nx, nz, py],
      [nz, px, py],
      [px, pz, ny],
      [pz, nx, ny],
      [nx, nz, ny],
      [nz, px, ny],
    ] as const) {
      const out: V3 = [
        a[0] + b[0] + y[0] - 3 * c[0],
        a[1] + b[1] + y[1] - 3 * c[1],
        a[2] + b[2] + y[2] - 3 * c[2],
      ];
      this.tri(a, b, y, ch, out);
    }
    return this;
  }

  /**
   * A tapered tube along a polyline (for tails and ear tips): `n` sides, radius per point.
   * Cheap and good for curls.
   */
  tube(points: V3[], radii: number[], n: number, chs: Channel | ((i: number) => Channel)): this {
    n = this.slices(n);
    const frames: { p: V3; u: V3; v: V3 }[] = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i]!;
      const q = points[Math.min(points.length - 1, i + 1)]!;
      const o = points[Math.max(0, i - 1)]!;
      const t = new Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
      const ref = Math.abs(t.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
      const u = new Vector3().crossVectors(t, ref).normalize();
      const v = new Vector3().crossVectors(t, u).normalize();
      frames.push({ p, u: [u.x, u.y, u.z], v: [v.x, v.y, v.z] });
    }
    const ring = (i: number, k: number): V3 => {
      const f = frames[i]!;
      const a = (k / n) * Math.PI * 2;
      const r = radii[i]!;
      return [
        f.p[0] + (f.u[0] * Math.cos(a) + f.v[0] * Math.sin(a)) * r,
        f.p[1] + (f.u[1] * Math.cos(a) + f.v[1] * Math.sin(a)) * r,
        f.p[2] + (f.u[2] * Math.cos(a) + f.v[2] * Math.sin(a)) * r,
      ];
    };
    const normals = new Map<string, V3>();
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    for (let i = 0; i < points.length; i++) {
      for (let k = 0; k <= n; k++) {
        const p = ring(i, k);
        const f = frames[i]!;
        const d: V3 = [p[0] - f.p[0], p[1] - f.p[1], p[2] - f.p[2]];
        const l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        if (l > 1e-6) normals.set(key(p), [d[0] / l, d[1] / l, d[2] / l]);
      }
    }
    this.normalAt = (p) => normals.get(key(p)) ?? null;
    for (let i = 0; i < points.length - 1; i++) {
      const ch = typeof chs === 'function' ? chs(i) : chs;
      for (let k = 0; k < n; k++) {
        const a = ring(i, k);
        const b = ring(i, k + 1);
        const c = ring(i + 1, k + 1);
        const d = ring(i + 1, k);
        const m = frames[i]!.p;
        const mid: V3 = [(a[0] + c[0]) / 2 - m[0], (a[1] + c[1]) / 2 - m[1], (a[2] + c[2]) / 2 - m[2]];
        if (radii[i + 1]! <= 0.0001) this.tri(a, b, c, ch, mid);
        else if (radii[i]! <= 0.0001) this.tri(a, c, d, ch, mid);
        else this.quad(a, b, c, d, ch, mid);
      }
    }
    this.normalAt = null;
    return this;
  }

  /**
   * Emits the geometry with baked occlusion (darker toward the feet and on undersides) and the
   * `paint`, `rig` and `glow` attributes. `height` is the figure height the occlusion fades over.
   * With `tints`, the paint channels are baked into the vertex colors (and paint reads 0), for
   * still figures drawn with the plain kit material.
   */
  build(height = 0.3, tints?: { cloth: number; fur: number; furLight: number }): BufferGeometry {
    const colors = this.col.slice();
    const paint = this.paint.slice();
    if (tints) {
      const by = [0xffffff, tints.cloth, tints.fur, tints.furLight];
      const mix = new Color();
      for (let v = 0; v < paint.length; v++) {
        if (paint[v] === PAINT.fixed) continue;
        const pv = paint[v]!;
        if (pv > PAINT.fur && pv < PAINT.furLight)
          tmp.setHex(by[2]!).lerp(mix.setHex(by[3]!), pv - PAINT.fur);
        else tmp.setHex(by[pv]!);
        colors[v * 3] = colors[v * 3]! * tmp.r;
        colors[v * 3 + 1] = colors[v * 3 + 1]! * tmp.g;
        colors[v * 3 + 2] = colors[v * 3 + 2]! * tmp.b;
        paint[v] = PAINT.fixed;
      }
    }
    for (let v = 0; v < this.paint.length; v++) {
      const y = this.pos[v * 3 + 1]!;
      const ny = this.nor[v * 3 + 1]!;
      let k = 0.8 + 0.2 * Math.min(1, Math.max(0, y / (height * 0.45)));
      if (ny > 0.5) k *= 1.04;
      if (ny < -0.5) k *= 0.8;
      for (let c = 0; c < 3; c++) colors[v * 3 + c] = Math.min(1, colors[v * 3 + c]! * k);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.setAttribute('paint', new Float32BufferAttribute(paint, 1));
    g.setAttribute('rig', new Float32BufferAttribute(this.rig, 1));
    g.setAttribute('glow', new Float32BufferAttribute(new Float32Array(this.paint.length), 1));
    // V1.0: the surface attribute, so rigged pieces merge and batch with kit geometry (geometry.ts).
    // V2C: each channel's id (0, plain, unless set); V2A: `surface(id)` sets the default for later parts.
    g.setAttribute('surface', new Uint8BufferAttribute(Uint8Array.from(this.surfaces), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
