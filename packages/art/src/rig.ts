// A small flat-shaded builder for rigged, tinted figures (residents and what they carry). Like
// ShapeBuilder, but every face also records a paint channel and a rig group, written as the
// `paint` and `rig` vertex attributes that the resident material reads:
//
// - paint 0 keeps the vertex color, 1 takes the instance color (clothes), 2 and 3 take the two
//   per-instance tints (P9E: skin, and hair on a head or the legs' cloth on a body). Tinted faces
//   store a white shade, so baked occlusion still darkens them. P9E: 4 to 8 are switched paints (a
//   beard, a mustache, the crown's hair, a sleeve, a waistcoat), see PAINT.
// - rig 0 is rigid; the others swing in the vertex shader (see RIG and resident shader hooks).
import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three';
import type { V3 } from './geometry';

/**
 * P9E: `fur` is the skin and `furLight` the second tint: hair on a head, the legs' cloth on a body
 * (the names stay, other code reads them). The switched paints, read by the resident material: a head's
 * `beard`, `mustache` and `crown` hair are there when its instance color's r, g and b say so (hair
 * tint, folded away otherwise); a body's `sleeve` (the forearm) is the instance color when the first
 * tint is flagged and skin otherwise (a rolled sleeve), and its `vest` is the second tint when that one
 * is flagged (a waistcoat cut from the trousers' cloth) and the instance color otherwise (the shirt).
 * The far figure is one mesh, head and all: its second tint holds its hair and its legs' cloth, twelve
 * bits each (`packFurPair`), read by `hairFar` and `legsFar`.
 */
export const PAINT = {
  fixed: 0,
  cloth: 1,
  fur: 2,
  furLight: 3,
  beard: 4,
  mustache: 5,
  crown: 6,
  sleeve: 7,
  vest: 8,
  hairFar: 9,
  legsFar: 10,
} as const;
export type Paint = (typeof PAINT)[keyof typeof PAINT];

/** Rig groups and their pivots; the shader swings each group about its pivot. */
export const RIG = {
  none: 0,
  armL: 1,
  armR: 2,
  legL: 3,
  legR: 4,
  /**
   * Rides the head and sways on it (the shader nests the two). P9E: a braid or a ponytail at the back
   * of the head (the name is from the folk's first bodies).
   */
  ears: 5,
  /** P9E: sways about the body's own axis: a coat's tails, a skirt's hem, a scarf's ends. */
  tail: 6,
  /** P4F: the head (and what is worn on it) turns and nods about the neck. */
  head: 7,
  /** P6G: an eyelid (near level): rides the head and closes over the eye on a blink (see `grow`). */
  lid: 8,
  /**
   * P9E0: below the elbow (the forearm, the paw, what the hand holds): bends about the elbow, then
   * follows its arm about the shoulder.
   */
  forearmL: 9,
  forearmR: 10,
  /** P9E0: below the knee (the shin and the shoe): bends about the knee, then follows its leg about the hip. */
  shinL: 11,
  shinR: 12,
  /**
   * P9E0: the ring at the elbow or the knee itself (and what sits on it, a cuff): bends half as far
   * as the forearm or shin below it, so the joint closes smoothly instead of opening a crack.
   */
  elbowL: 13,
  elbowR: 14,
  kneeL: 15,
  kneeR: 16,
  /** The old names of the legs (a foot was the whole leg before P4F). */
  footL: 3,
  footR: 4,
} as const;
export type Rig = (typeof RIG)[keyof typeof RIG];

/** Pivots in figure space (feet at y 0, facing +z). The shader keeps a copy of these numbers. */
export const RIG_PIVOTS: Record<Rig, V3> = {
  0: [0, 0, 0],
  // P9E: the human figure's joints: shoulders, hips, the back of the head (a braid, a ponytail),
  // the small of the back (a coat's tails, a skirt's hem, a scarf's ends) and the neck.
  1: [0.048, 0.196, 0],
  2: [-0.048, 0.196, 0],
  3: [0.021, 0.118, 0],
  4: [-0.021, 0.118, 0],
  5: [0, 0.236, -0.024],
  6: [0, 0.15, 0],
  7: [0, 0.207, 0.002],
  8: [0, 0.207, 0.002],
  // P9E0: the elbows and knees (a joint's ring bends about the same pivot as the part below it).
  9: [0.048, 0.15, 0],
  10: [-0.048, 0.15, 0],
  11: [0.021, 0.064, 0],
  12: [-0.021, 0.064, 0],
  13: [0.048, 0.15, 0],
  14: [-0.048, 0.15, 0],
  15: [0.021, 0.064, 0],
  16: [-0.021, 0.064, 0],
};

/**
 * P9E0: the joints of a limb: the group above it (an arm or a leg), the group below it (a forearm or
 * a shin) and the ring between them (half the bend). The heights are where the body bends.
 */
export const ELBOW_Y = 0.15;
export const KNEE_Y = 0.064;
export const JOINTS = {
  elbowL: { y: ELBOW_Y, upper: RIG.armL, lower: RIG.forearmL, ring: RIG.elbowL },
  elbowR: { y: ELBOW_Y, upper: RIG.armR, lower: RIG.forearmR, ring: RIG.elbowR },
  kneeL: { y: KNEE_Y, upper: RIG.legL, lower: RIG.shinL, ring: RIG.kneeL },
  kneeR: { y: KNEE_Y, upper: RIG.legR, lower: RIG.shinR, ring: RIG.kneeR },
} as const;
export type Joint = (typeof JOINTS)[keyof typeof JOINTS];

/** P9E0: the limb a group below a joint (or on its ring) belongs to, for rigid limbs; other groups as they are. */
export function rigidLimb(rig: Rig): Rig {
  for (const j of Object.values(JOINTS)) if (rig === j.lower || rig === j.ring) return j.upper;
  return rig;
}

/**
 * P9E0: a `RigBuilder.rigAt` that moves the vertices lying on a joint's height (of the groups either
 * side of it) to the joint's ring group, so the two parts meet there whatever the bend.
 */
export function jointRing(...joints: Joint[]): (p: V3, rig: Rig) => Rig {
  return (p, rig) => {
    for (const j of joints)
      if ((rig === j.upper || rig === j.lower) && Math.abs(p[1] - j.y) < 1e-6) return j.ring;
    return rig;
  };
}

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
  /** P6G: at the finer make a pole's cap keeps the coarse line (a shoulder's slope) instead of rounding out. */
  plainCaps?: boolean;
  /** Per vertex radius factor (soft bumps, spines). */
  radial?: (i: number, j: number) => number;
  /** Crisp color regions per face (a vest, a hem): a channel, null to skip the face, undefined for soft fur. */
  face?: (i: number, j: number, ang: number) => Channel | null | undefined;
  /**
   * P9E: a face cut corner to corner, keeping the half that hangs from its top edge: 1 keeps the
   * half beside the slice before (j - 1), 2 the half beside the slice after (j + 1); 0 the whole
   * face. A hairline that slants from one slice to the next instead of stepping.
   */
  slant?: (i: number, j: number) => 0 | 1 | 2;
  /** Soft fur markings per vertex from its smooth normal and position. */
  tint?: (n: V3, p: V3) => SoftPaint;
}

/** P6G: one ring of a lofted skin: its middle on the spine and its half sizes to the side and up. */
export interface LoftRing {
  p: V3;
  rx: number;
  ry: number;
}

export interface LoftOptions {
  rings: LoftRing[];
  seg: number;
  /** The direction every ring's `rx` runs along (unit); +x by default (a spine in the yz plane). */
  side?: V3;
  rig?: Rig;
  /** Radius factor at `u` along the spine (0 to 1) and the angle round it from the top (soft lumps, a flat belly). */
  radial?: (u: number, ang: number) => number;
  /** Crisp regions per face, as a lathe's (ring, slice, the slice's angle from the top). */
  face?: (i: number, j: number, ang: number) => Channel | null | undefined;
  /** Soft markings per vertex from its smooth normal and position. */
  tint?: (n: V3, p: V3) => SoftPaint;
}

/** The angle (radians from the front, -pi to pi) at the middle of a lathe slice. */
function sliceAngle(j: number, seg: number): number {
  const a = ((j + 0.5) / seg) * Math.PI * 2;
  return a > Math.PI ? a - Math.PI * 2 : a;
}

/** P6G: how a vertex grows (the `grow` attribute's w): not at all, in with nearness, or shut on a blink. */
export const GROW = { none: 0, near: 1, blink: 2 } as const;

/** P6G: a Catmull-Rom point between b and c (a and d their neighbors) at u. */
function cr(a: number, b: number, c: number, d: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (3 * b - a - 3 * c + d) * u3);
}

/**
 * P6G: a list of numeric tuples made `k` times finer with a smooth curve through the given ones (the
 * originals stay in the list, every k-th; no value overshoots the two it lies between). `pole(i)` says an end tuple is a pole whose radii (the
 * indices in `radii`) mirror through it, so a cap comes out round instead of pointed.
 */
export function refine(
  rows: number[][],
  k: number,
  radii: number[] = [],
  pole?: (row: number[]) => boolean,
): number[][] {
  if (k <= 1 || rows.length < 2) return rows;
  const n = rows.length;
  const ghost = (end: number[], next: number[]): number[] =>
    pole?.(end) ? next.map((v, c) => (radii.includes(c) ? -v : v)) : end.map((v, c) => 2 * v - next[c]!);
  const at = (i: number): number[] =>
    i < 0 ? ghost(rows[0]!, rows[1]!) : i >= n ? ghost(rows[n - 1]!, rows[n - 2]!) : rows[i]!;
  const out: number[][] = [];
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let m = 0; m < k; m++) {
      if (m === 0) out.push(b);
      else
        out.push(
          b.map((_, x) => {
            // Never past the two points it runs between: a corner of the coarse line (a shoulder)
            // stays where it was instead of swelling out.
            const v = cr(a[x]!, b[x]!, c[x]!, d[x]!, m / k);
            return Math.min(Math.max(b[x]!, c[x]!), Math.max(Math.min(b[x]!, c[x]!), v));
          }),
        );
    }
  }
  out.push(rows[n - 1]!);
  return out;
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
  private readonly grows: number[] = [];
  private growNow: [V3 | ((p: V3) => V3), number] | null = null;
  private grew = false;
  private surfaceValue = 0;
  /**
   * P6G: the near level's make: lathes, ellipsoids and tubes added while it is 2 (or 3) come out
   * with that many times the rows and slices, on a smooth curve through the coarse ones, so the
   * silhouette and every painted region stay the full level's.
   */
  fine = 1;
  /** P4F: the rig group for faces whose channel names none (a hat builds on the head). */
  baseRig: Rig = RIG.none;
  /** P9E0: while set, each vertex's rig group passes through it (a joint's ring, see `jointRing`). */
  rigAt: ((p: V3, rig: Rig) => Rig) | null = null;
  /** P9E0: when set, the parts below a joint are written as the limb above it (rigid limbs, far folk). */
  rigidJoints = false;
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

  /**
   * P6G: vertices added after this call are a small detail of the near level that grows out of
   * `anchor` as the camera comes in (GROW.near), or an eyelid that lies folded at `anchor` and
   * closes on a blink (GROW.blink); null ends it. A function gives each vertex its own anchor. Written as the `grow` attribute (anchor, mode),
   * which the near resident material reads; a geometry with no such vertex carries no attribute.
   */
  grow(anchor: V3 | ((p: V3) => V3) | null, mode: number = GROW.near): this {
    this.growNow = anchor ? [anchor, mode] : null;
    if (anchor) this.grew = true;
    return this;
  }

  /**
   * P6G: while set, vertices take their normal from this function (a patch laid on a smooth body
   * shades with it, so no seam shows); null goes back to each face's own normal.
   */
  shadeAs(normal: ((p: V3) => V3 | null) | null): this {
    this.normalAt = normal;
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
      if (this.growNow) {
        const from = typeof this.growNow[0] === 'function' ? this.growNow[0](p) : this.growNow[0];
        this.grows.push(from[0], from[1], from[2], this.growNow[1]);
      } else this.grows.push(p[0], p[1], p[2], 0);
      const n = this.normalAt?.(p);
      if (n) this.nor.push(n[0], n[1], n[2]);
      else this.nor.push(tn.x, tn.y, tn.z);
      this.col.push(tmp.r, tmp.g, tmp.b);
      this.paint.push(paint);
      const rig = ch.rig ?? this.baseRig;
      const at = this.rigAt ? this.rigAt(p, rig) : rig;
      this.rig.push(this.rigidJoints ? rigidLimb(at) : at);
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
    const fine = this.fine;
    seg = this.slices(seg) * fine;
    rings = this.slices(rings, 1, true) * fine;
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
        const ch = pick(out[0], out[1], out[2], Math.floor(i / fine));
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
    const k = this.fine;
    const seg0 = this.slices(o.seg);
    const seg = seg0 * k;
    const rows: LatheRow[] =
      k > 1
        ? refine(
            o.rows.map((r) => [r.y, r.rx, r.rz]),
            k,
            [1, 2],
            o.plainCaps ? undefined : (r) => r[1] === 0 && r[2] === 0,
          ).map(([y, rx, rz]) => ({ y: y!, rx: rx!, rz: rz! }))
        : o.rows;
    // The coarse grid's bump at a fine vertex (between its corners), so soft bumps stay where they were.
    const radial = (i: number, j: number): number => {
      if (!o.radial) return 1;
      if (k === 1) return o.radial(i, j);
      const i0 = Math.floor(i / k);
      const j0 = Math.floor(j / k);
      const i1 = Math.min(o.rows.length - 1, i0 + 1);
      const j1 = (j0 + 1) % seg0;
      const u = i / k - i0;
      const v = j / k - j0;
      const top = o.radial(i0, j0) * (1 - v) + o.radial(i0, j1) * v;
      const low = o.radial(i1, j0) * (1 - v) + o.radial(i1, j1) * v;
      return top * (1 - u) + low * u;
    };
    const cx = o.cx ?? 0;
    const cz = o.cz ?? 0;
    const phase = o.phase ?? 0;
    const rig = o.rig ?? RIG.none;
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    const grid: V3[][] = rows.map((r, i) =>
      Array.from({ length: seg }, (_, j) => {
        const a = (j / seg) * Math.PI * 2 + phase;
        const f = radial(i, j);
        return [cx + r.rx * f * Math.sin(a), r.y, cz + r.rz * f * Math.cos(a)] as V3;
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
      const fi = Math.floor(f.i / k);
      const fj = Math.floor(f.j / k);
      let ch: Channel | null | undefined = o.face ? o.face(fi, fj, sliceAngle(fj, seg0)) : undefined;
      if (ch === null) continue;
      ch = ch ? { ...ch, rig: ch.rig ?? rig } : soft;
      const cut = o.slant ? o.slant(fi, fj) : 0;
      if (cut) {
        // Where this (finer) face lies in the cut one: whole above the slant, halved on it, gone below.
        const along = f.j - fj * k;
        const down = f.i - fi * k + (cut === 1 ? along : k - 1 - along);
        if (down > k - 1) continue;
        if (down === k - 1) {
          this.tri(f.a, f.b, cut === 1 ? f.d : f.c, ch, f.n);
          continue;
        }
      }
      const same = (p: V3, q: V3): boolean => key(p) === key(q);
      if (same(f.a, f.b)) this.tri(f.a, f.c, f.d, ch, f.n);
      else if (same(f.c, f.d)) this.tri(f.a, f.b, f.c, ch, f.n);
      else this.quad(f.a, f.b, f.c, f.d, ch, f.n);
    }
    this.normalAt = null;
    this.paintAt = null;
    return this;
  }

  /**
   * P6G: a smooth low dome sitting on a surface: its middle `c`, the surface's unit normal `n`, a
   * unit direction `u` across it, the half sizes along `u` and across it, and its height along `n`.
   * A bead of an eye, a button, a cheek. `rings` bands from the top to the rim (not scaled by `fine`).
   */
  dome(
    c: V3,
    n: V3,
    u: V3,
    ru: number,
    rv: number,
    h: number,
    seg: number,
    rings: number,
    chs: Channel | ((ring: number) => Channel),
  ): this {
    const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const normals = new Map<string, V3>();
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    const at = (r: number, j: number): V3 => {
      const t = (r / rings) * (Math.PI / 2);
      const a = (j / seg) * Math.PI * 2;
      const [su, sv, sn] = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)];
      const p: V3 = [
        c[0] + u[0] * ru * su + v[0] * rv * sv + n[0] * h * sn,
        c[1] + u[1] * ru * su + v[1] * rv * sv + n[1] * h * sn,
        c[2] + u[2] * ru * su + v[2] * rv * sv + n[2] * h * sn,
      ];
      const [ku, kv, kn] = [su / ru, sv / rv, sn / Math.max(h, 1e-5)];
      const nn: V3 = [
        u[0] * ku + v[0] * kv + n[0] * kn,
        u[1] * ku + v[1] * kv + n[1] * kn,
        u[2] * ku + v[2] * kv + n[2] * kn,
      ];
      const l = Math.sqrt(nn[0] * nn[0] + nn[1] * nn[1] + nn[2] * nn[2]) || 1;
      normals.set(key(p), [nn[0] / l, nn[1] / l, nn[2] / l]);
      return p;
    };
    this.normalAt = (p) => normals.get(key(p)) ?? null;
    for (let r = 0; r < rings; r++) {
      const ch = typeof chs === 'function' ? chs(r) : chs;
      for (let j = 0; j < seg; j++) {
        const a = at(r, j);
        const b = at(r, j + 1);
        const cc = at(r + 1, j + 1);
        const d = at(r + 1, j);
        if (r === 0) this.tri(a, cc, d, ch, n);
        else this.quad(a, b, cc, d, ch, n);
      }
    }
    this.normalAt = null;
    return this;
  }

  /**
   * P6G: a smooth skin over rings along a spine (an animal's barrel, a neck, a leaf of an ear): each
   * ring an ellipse about its point, `ry` along the spine's own up and `rx` to the side. The spine
   * lies in a plane (the animal's middle, by default), so `side` is the same for every ring. Slice 0
   * is at the top; a ring with both radii 0 is a pole. Normals, markings and regions as `lathe`.
   */
  loft(o: LoftOptions): this {
    const k = this.fine;
    const seg0 = this.slices(o.seg);
    const seg = seg0 * k;
    const rings: LoftRing[] =
      k > 1
        ? refine(
            o.rings.map((r) => [r.p[0], r.p[1], r.p[2], r.rx, r.ry]),
            k,
            [3, 4],
            (r) => r[3] === 0 && r[4] === 0,
          ).map((r) => ({ p: [r[0]!, r[1]!, r[2]!], rx: r[3]!, ry: r[4]! }))
        : o.rings;
    const side = o.side ?? [1, 0, 0];
    const n = rings.length;
    const radial = (i: number, a: number): number => o.radial?.(i / (n - 1 || 1), a) ?? 1;
    const grid: V3[][] = rings.map((r, i) => {
      const q = rings[Math.min(n - 1, i + 1)]!.p;
      const b = rings[Math.max(0, i - 1)]!.p;
      const t = new Vector3(q[0] - b[0], q[1] - b[1], q[2] - b[2]).normalize();
      const up = new Vector3().crossVectors(t, new Vector3(side[0], side[1], side[2])).normalize();
      return Array.from({ length: seg }, (_, j) => {
        const a = (j / seg) * Math.PI * 2;
        const f = radial(i, a);
        const cu = Math.cos(a) * r.ry * f;
        const cs = Math.sin(a) * r.rx * f;
        return [
          r.p[0] + up.x * cu + side[0] * cs,
          r.p[1] + up.y * cu + side[1] * cs,
          r.p[2] + up.z * cu + side[2] * cs,
        ] as V3;
      });
    });
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    const sums = new Map<string, Vector3>();
    const faces: { a: V3; b: V3; c: V3; d: V3; i: number; j: number; n: V3 }[] = [];
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const a = grid[i]![j]!;
        const b = grid[i]![j1]!;
        const c = grid[i + 1]![j1]!;
        const d = grid[i + 1]![j]!;
        const fn = new Vector3().crossVectors(
          new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]),
          new Vector3(d[0] - b[0], d[1] - b[1], d[2] - b[2]),
        );
        // Outward: away from the spine between the two rings.
        const m0 = rings[i]!.p;
        const m1 = rings[i + 1]!.p;
        const out = new Vector3(
          (a[0] + b[0] + c[0] + d[0]) / 4 - (m0[0] + m1[0]) / 2,
          (a[1] + b[1] + c[1] + d[1]) / 4 - (m0[1] + m1[1]) / 2,
          (a[2] + b[2] + c[2] + d[2]) / 4 - (m0[2] + m1[2]) / 2,
        );
        if (fn.dot(out) < 0) fn.negate();
        for (const p of [a, b, c, d]) {
          const v = sums.get(key(p));
          if (v) v.add(fn);
          else sums.set(key(p), fn.clone());
        }
        faces.push({ a, b, c, d, i, j, n: [fn.x, fn.y, fn.z] });
      }
    }
    const normals = new Map<string, V3>();
    for (const [kk, v] of sums) {
      v.normalize();
      normals.set(kk, [v.x, v.y, v.z]);
    }
    this.normalAt = (p) => normals.get(key(p)) ?? null;
    if (o.tint) {
      const tint = o.tint;
      const tints = new Map<string, SoftPaint>();
      for (const row of grid)
        for (const p of row) {
          const kk = key(p);
          const nn = normals.get(kk);
          if (nn && !tints.has(kk)) tints.set(kk, tint(nn, p));
        }
      this.paintAt = (p) => tints.get(key(p)) ?? null;
    }
    const rig = o.rig ?? RIG.none;
    const soft: Channel = { hex: 0xffffff, paint: PAINT.fur, soft: true, rig };
    for (const f of faces) {
      const fi = Math.floor(f.i / k);
      const fj = Math.floor(f.j / k);
      let ch: Channel | null | undefined = o.face
        ? o.face(fi, fj, ((fj + 0.5) / seg0) * Math.PI * 2)
        : undefined;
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
    // P6G: at the near make a nub is the round thing it stands for (a bobble, a clasp, a knot).
    if (this.fine > 1) return this.ellipsoid(c, r, 4, 2, () => ch);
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
    n = this.slices(n) * this.fine;
    // P6G: a bent or tapering tube takes the finer make along its length too.
    const along = this.fine > 1 && (points.length > 2 || radii.some((r) => r <= 0.0001)) ? this.fine : 1;
    if (along > 1) {
      const fineRows = refine(
        points.map((p, i) => [p[0], p[1], p[2], radii[i]!]),
        along,
        [3],
        (r) => r[3]! <= 0.0001,
      );
      // A pole's mirror is for the radius alone: the path runs straight on through the tip.
      const path = refine(
        points.map((p) => [p[0], p[1], p[2]]),
        along,
      );
      points = path.map((p) => [p[0]!, p[1]!, p[2]!] as V3);
      radii = fineRows.map((r) => r[3]!);
    }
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
      const ch = typeof chs === 'function' ? chs(Math.floor(i / along)) : chs;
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
        // P9E: a still figure wears its switched hair, a rolled sleeve and no waistcoat; a far one's
        // legs are its shirt's cloth a good deal darker.
        else if (pv === PAINT.legsFar) tmp.setHex(by[1]!).multiplyScalar(0.5);
        else if (pv >= PAINT.beard)
          tmp.setHex(pv === PAINT.vest ? by[1]! : pv === PAINT.sleeve ? by[2]! : by[3]!);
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
    // P6G: the near level's small details (where each grows from, and how).
    if (this.grew) g.setAttribute('grow', new Float32BufferAttribute(this.grows, 4));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
