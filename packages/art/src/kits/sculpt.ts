// A beast modelled as a sculptor would: masses of clay pressed together, and a skin drawn over the whole.
//
// A `Form` is a list of masses (an egg, or a limb that tapers from one end to the other; one of a kind or one each
// side), each joined to what lies under it as softly as `soft` says, or cut away. The form knows how far a point
// is from its surface, so a skin can be laid on it along any spine with as many rings and slices as are wanted: the
// near and the far make are the same animal, finer and coarser, its shoulders run into its ribs with no seam, and
// the light on both is the form's own (every corner takes the form's normal, not its triangles'). `shade` darkens
// what lies in a fold.
//
// The spine runs in the middle plane (x 0) for a body or a head, or down a leg; the rings stand square to it, the
// first slice toward the top (for a spine that runs along +z that is +y; down a leg, +z, its front).
import type { V3 } from '../geometry';
import { add, cross, norm, type Hide, type Mark, type Paint } from './coat';

export interface Mass {
  /** The middle of an egg, or the end of a limb. */
  at: V3;
  /** The other end of a limb. */
  to?: V3;
  /** Half sizes: an egg's across, up and along (before its tilt); a limb's radius at each end. */
  r: V3 | [number, number];
  /** An egg turned about x (rad, + its front down). */
  tilt?: number;
  /** A limb's breadth over its depth (1 round). */
  flat?: number;
  /** How far off the join with the masses before it starts to swell (tiles; default the form's own). */
  soft?: number;
  /** One on each side (`at` and `to` are the left's, +x). */
  pair?: boolean;
  /** Taken away instead of laid on. */
  cut?: boolean;
}

interface Shape {
  m: Mass;
  s: number;
  c: number;
  soft: number;
}

/** The smaller of two, rounded where they are within `k` of each other. */
function join(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0);
  return Math.min(a, b) - (k > 0 ? (h * h) / (4 * k) : 0);
}

function egg(o: Shape, x: number, y: number, z: number): number {
  const [cx, cy, cz] = o.m.at;
  const [rx, ry, rz] = o.m.r as V3;
  const dx = (x - cx) / rx;
  const py = y - cy;
  const pz = z - cz;
  // Into the egg's own frame: turned back by its tilt.
  const dy = (py * o.c + pz * o.s) / ry;
  const dz = (-py * o.s + pz * o.c) / rz;
  const k0 = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (k0 < 1e-6) return -Math.min(rx, ry, rz);
  const [ex, ey, ez] = [dx / rx, dy / ry, dz / rz];
  return (k0 * (k0 - 1)) / Math.sqrt(ex * ex + ey * ey + ez * ez);
}

function limb(m: Mass, x: number, y: number, z: number): number {
  const flat = m.flat ?? 1;
  const [ax, ay, az] = m.at;
  const [bx, by, bz] = m.to!;
  const [r1, r2] = m.r as [number, number];
  const bax = (bx - ax) / flat;
  const bay = by - ay;
  const baz = bz - az;
  const pax = (x - ax) / flat;
  const pay = y - ay;
  const paz = z - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  const h = Math.min(1, Math.max(0, (pax * bax + pay * bay + paz * baz) / (l2 || 1)));
  const [qx, qy, qz] = [pax - bax * h, pay - bay * h, paz - baz * h];
  // (A taper this gentle needs no more care than the radius read along it.)
  return Math.sqrt(qx * qx + qy * qy + qz * qz) - (r1 + (r2 - r1) * h * h * (3 - 2 * h));
}

export interface SkinPlan {
  /** Points inside the form, one end to the other; the skin closes where the ends come out of it. */
  spine: readonly V3[];
  /** Bands along it and slices round it. */
  rings: number;
  seg: number;
  paint: Paint;
  marks?: readonly Mark[];
  /** How far out to look for the surface (tiles). */
  reach?: number;
  /** The first surface met from the spine out, not the last: for a limb that folds back past itself. */
  first?: boolean;
  /** How closely the rings crowd toward the ends (0 even, 1 as a ball's do; default 0.6). */
  round?: number;
  /** Turns the slices, in slices. */
  turn?: number;
  /** Where rings should gather (0 to 1 along the spine), each with how strongly. */
  crowd?: readonly (readonly [at: number, pull: number])[];
  /** How dark a fold gets (0 to 1, default 0.5), and how wide it is looked for (tiles). */
  shade?: number;
  fold?: number;
  /** Leaves the end open (a neck's root lies inside the chest). */
  open?: 'first' | 'last';
}

export class Form {
  private readonly shapes: Shape[];

  constructor(masses: readonly Mass[], soft = 0.01) {
    this.shapes = masses.map((m) => ({
      m,
      s: Math.sin(m.tilt ?? 0),
      c: Math.cos(m.tilt ?? 0),
      soft: m.soft ?? soft,
    }));
  }

  /** How far a point is outside the form (below 0 inside it). */
  far(x: number, y: number, z: number): number {
    let d = 1e3;
    for (const o of this.shapes) {
      const { m } = o;
      let e = m.to ? limb(m, x, y, z) : egg(o, x, y, z);
      if (m.pair) {
        const other = m.to ? limb(m, -x, y, z) : egg(o, -x, y, z);
        e = m.cut ? Math.min(e, other) : join(e, other, o.soft);
      }
      d = m.cut ? -join(-d, e, o.soft) : join(d, e, o.soft);
    }
    return d;
  }

  /** The way the surface faces at a point on it. */
  normal(p: V3, e = 4e-4): V3 {
    const [x, y, z] = p;
    return norm([
      this.far(x + e, y, z) - this.far(x - e, y, z),
      this.far(x, y + e, z) - this.far(x, y - e, z),
      this.far(x, y, z + e) - this.far(x, y, z - e),
    ]);
  }

  /** Where a line from a point inside comes out for the last time within `reach`. */
  out(from: V3, way: V3, reach = 0.2): V3 {
    let t = reach;
    let last = reach;
    // In from outside until the surface is under the point, then between the two.
    for (let k = 0; k < 64 && t > 0; k++) {
      const p = add(from, way, t);
      const d = this.far(p[0], p[1], p[2]);
      if (d < 2e-5) break;
      last = t;
      t -= Math.max(d * 0.8, 2e-4);
    }
    if (t <= 0) return [...from];
    let [a, b] = [t, last];
    for (let k = 0; k < 12; k++) {
      const m = (a + b) / 2;
      const p = add(from, way, m);
      if (this.far(p[0], p[1], p[2]) < 0) a = m;
      else b = m;
    }
    return add(from, way, (a + b) / 2);
  }

  /** Where a line from a point inside first comes out. */
  exit(from: V3, way: V3, reach = 0.2): V3 {
    let [a, b] = [0, 0];
    for (let k = 0; k < 200 && b < reach; k++) {
      const p = add(from, way, b);
      const d = this.far(p[0], p[1], p[2]);
      if (d >= 0) break;
      a = b;
      b += Math.max(-d * 0.7, 1.5e-4);
    }
    for (let k = 0; k < 12; k++) {
      const m = (a + b) / 2;
      const p = add(from, way, m);
      if (this.far(p[0], p[1], p[2]) < 0) a = m;
      else b = m;
    }
    return add(from, way, (a + b) / 2);
  }

  /** How shut in a point of the surface is: 0 in the open, toward 1 deep in a fold. */
  fold(p: V3, n: V3, wide: number): number {
    let s = 0;
    for (const k of [0.35, 1]) {
      const h = wide * k;
      const d = this.far(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h);
      s += Math.min(1, Math.max(0, 1 - d / h)) / 2;
    }
    return s;
  }

  /** Lays the skin along a spine into a `Hide`. */
  skin(h: Hide, o: SkinPlan): Hide {
    const spine = o.spine;
    const reach = o.reach ?? 0.2;
    const out = (from: V3, way: V3): V3 =>
      o.first ? this.exit(from, way, reach) : this.out(from, way, reach);
    const ways = spine.map((_, i) => {
      const a = spine[Math.max(0, i - 1)]!;
      const b = spine[Math.min(spine.length - 1, i + 1)]!;
      return norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    });
    const lastI = spine.length - 1;
    const back: V3 = [-ways[0]![0], -ways[0]![1], -ways[0]![2]];
    const first = o.open === 'first' ? spine[0]! : out(spine[0]!, back);
    const end = o.open === 'last' ? spine[lastI]! : out(spine[lastI]!, ways[lastI]!);
    // The line the rings stand on: from the one end's skin through the spine's points to the other's.
    const line: V3[] = [first, ...spine, end];
    const dirs: V3[] = [ways[0]!, ...ways, ways[lastI]!];
    const run = [0];
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      run.push(run[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    const total = run[run.length - 1]!;
    const at = (s: number): [V3, V3] => {
      const d = s * total;
      let i = 0;
      while (i < line.length - 2 && run[i + 1]! < d) i++;
      const span = run[i + 1]! - run[i]! || 1;
      const t = Math.min(1, Math.max(0, (d - run[i]!) / span));
      const [a, b, m, n] = [line[i]!, line[i + 1]!, dirs[i]!, dirs[i + 1]!];
      // Through the points with their directions, so a bent spine is a curve.
      const [t2, t3] = [t * t, t * t * t];
      const h = (k: number): number =>
        (2 * t3 - 3 * t2 + 1) * a[k]! +
        (t3 - 2 * t2 + t) * span * m[k]! +
        (-2 * t3 + 3 * t2) * b[k]! +
        (t3 - t2) * span * n[k]!;
      return [
        [h(0), h(1), h(2)],
        norm([m[0] + (n[0] - m[0]) * t, m[1] + (n[1] - m[1]) * t, m[2] + (n[2] - m[2]) * t]),
      ];
    };
    const round = o.round ?? 0.6;
    const place = (u: number): number => {
      const [a, b] = [o.open === 'first' ? 0 : round, o.open === 'last' ? 0 : round];
      // As a ball's bands crowd to its poles; toward an open end they stay even.
      const c = 0.5 - 0.5 * Math.cos(Math.PI * u);
      let s = u + (c - u) * (u < 0.5 ? a : b);
      for (const [x, pull] of o.crowd ?? []) {
        const d = s - x;
        s -= pull * d * Math.exp(-(d * d) / 0.02);
      }
      return s;
    };
    const rows: { p: V3; n: V3 }[][] = [];
    const turn = o.turn ?? 0;
    for (let i = 0; i <= o.rings; i++) {
      if (i === 0 && o.open !== 'first') {
        rows.push([{ p: first, n: this.normal(first) }]);
        continue;
      }
      if (i === o.rings && o.open !== 'last') {
        rows.push([{ p: end, n: this.normal(end) }]);
        continue;
      }
      const [c, way] = at(place(i / o.rings));
      const side: V3 = [1, 0, 0];
      const up = norm(cross(way, side));
      const row: { p: V3; n: V3 }[] = [];
      for (let j = 0; j < o.seg; j++) {
        const a = ((j + turn) / o.seg) * Math.PI * 2;
        const [cu, cs] = [Math.cos(a), Math.sin(a)];
        const p = out(c, [up[0] * cu + cs, up[1] * cu, up[2] * cu]);
        row.push({ p, n: this.normal(p) });
      }
      rows.push(row);
    }
    const dark = o.shade ?? 0.5;
    const wide = o.fold ?? 0.02;
    const seen = new Map<V3, number>();
    const paint: Paint = (p, n) => {
      const hex = typeof o.paint === 'number' ? o.paint : o.paint(p, n);
      if (!dark) return hex;
      let f = seen.get(p);
      if (f === undefined) seen.set(p, (f = this.fold(p, n, wide)));
      return shadeOf(hex, dark * f);
    };
    const marks = o.marks?.map((m) => ({
      at: m.at,
      paint: ((p, n) => {
        const hex = typeof m.paint === 'number' ? m.paint : m.paint(p, n);
        return dark ? shadeOf(hex, dark * this.fold(p, n, wide)) : hex;
      }) as Paint,
    }));
    return h.grid(rows, paint, marks);
  }
}

/** A color in the shade of a fold (`k` 0 to 1): darker, and a little cooler, as shade is on the page. */
export function shadeOf(hex: number, k: number): number {
  const c = (at: number, by: number): number => Math.round(((hex >> at) & 255) * (1 - k * by));
  return (c(16, 1) << 16) | (c(8, 1.03) << 8) | c(0, 0.9);
}
