// The brushes the beasts are painted with. A beast is masses first and then a coat: this builder lays
// the masses as smooth skins with few triangles, cuts its markings along a clean line instead of letting
// them run between corners, and sets hair on it: curls of wool, locks of a mane, tufts at a cheek.
//
// Everything comes out as the kit's own attributes (position, normal, color, glow, surface), plain
// surface, so a part joins the pools the beasts were always drawn in.
import { BufferGeometry, Color, Float32BufferAttribute, SRGBColorSpace, Uint8BufferAttribute } from 'three';
import { MOVER } from '../flex';
import type { V3 } from '../geometry';
import { COAT, type CoatKind } from '../surface';

/** A paint at a point of a skin: one color, or one by the place and the way it faces. */
export type Paint = number | ((p: V3, n: V3) => number);

/** A marking: the skin where `at` is above zero, in its own paint. Its edge is cut into the skin. */
export interface Mark {
  at: (p: V3, n: V3) => number;
  paint: Paint;
}

/** One ring of a skin: its middle on the spine and its half sizes to the side and up. */
export interface Ring {
  p: V3;
  rx: number;
  ry: number;
}

export interface SkinOptions {
  /** Along the spine; a ring with both radii 0 is a pole, and an end without one is left open. */
  rings: Ring[];
  /** Slices round it; slice 0 at the top. */
  seg: number;
  /** The way every ring's `rx` runs (unit); +x by default, a spine in the middle plane. */
  side?: V3;
  /** The way every ring's `ry` runs, for rings that lie level whatever the spine does (a hoof's sole); else square to it. */
  up?: V3;
  /** The radius at `u` along the rings (0 to 1) and the angle from the top (0 to two pi), as a factor. */
  shape?: (u: number, a: number) => number;
  /** Moves a point once it is on its ring (a brow, a hip bone, a hollow flank). */
  warp?: (p: V3) => V3;
  paint: Paint;
  marks?: readonly Mark[];
  /** Leaves out the faces where it says so (what lies hidden inside another mass). */
  skip?: (u: number, a: number) => boolean;
  /** Turns the slices, in slices (0.5 puts a flat on top). */
  turn?: number;
  /** A paint of its own for the faces between ring `i` and the next (a band the shears left, a stripe). */
  band?: (i: number) => Paint | undefined;
}

export interface LockOptions {
  /** The root and the tip. */
  from: V3;
  to: V3;
  /** Away from the skin it lies on. */
  out: V3;
  /** Half its width at the widest. */
  w: number;
  /** How far its middle stands off the straight line from root to tip, along `out` (tiles). */
  belly?: number;
  /** The width at the root, a share of `w`. */
  root?: number;
  /** Its paint at the root and at the tip. */
  paint: number;
  tip?: number;
  /** A back to it, for hair seen from both sides. */
  both?: boolean;
  /** The tip bends this far to the side (tiles, toward `out` x along). */
  sweep?: number;
  /** How far its sides turn from the light (default 1.1, a thick lock of a mane; 0.4 is soft fur that lies close). */
  round?: number;
}

/** The step of a surface id a pied hide has over its coat (flex.ts, `qFlexSurf`, and coatPaint.ts). */
export const PIED = 64;

const TAU = Math.PI * 2;
const c0 = new Color();
/** Each of the 256 steps of a hex color as light (a beast is some fifty thousand mixed colors: this is most of them). */
const LIGHT = Float64Array.from({ length: 256 }, (_, i) => c0.setRGB(i / 255, 0, 0, SRGBColorSpace).r);
const hexOf = (c: number): number => {
  const s = c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055;
  return Math.round(Math.min(1, Math.max(0, s)) * 255);
};

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (v: V3): V3 => {
  const l = Math.sqrt(dot(v, v)) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** 0 below `a`, 1 above `b` (either way round), smooth between. */
export const step = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 1 at `at`, falling away to 0 a `w` either side. */
export const bump = (x: number, at: number, w: number): number => {
  const t = Math.min(1, Math.abs(x - at) / w);
  return (1 - t * t) * (1 - t * t);
};

/** A color some of the way to another, as light mixes (for paints that turn over a form). */
export function tone(a: number, b: number, t: number): number {
  if (t <= 0 || a === b) return a;
  if (t >= 1) return b;
  const mix = (s: number): number => {
    const [x, y] = [LIGHT[(a >> s) & 255]!, LIGHT[(b >> s) & 255]!];
    return hexOf(x + (y - x) * t) << s;
  };
  return mix(16) | mix(8) | mix(0);
}

/** A smooth value in space, about -1 to 1: where a patch lies on a hide. Its own by `seed`. */
export function blots(seed: number, scale: number): (p: V3) => number {
  const h = (k: number): number => {
    const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return (s - Math.floor(s)) * TAU;
  };
  const dirs: [V3, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = h(i);
    const y = Math.cos(h(i + 10));
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const k = scale * (0.75 + 0.11 * i);
    dirs.push([[Math.cos(a) * r * k, y * k, Math.sin(a) * r * k], h(i + 20)]);
  }
  return (p) => {
    let s = 0;
    for (const [d, ph] of dirs) s += Math.sin(dot(d, p) + ph);
    return s / 2.6;
  };
}

/** Rings read at `n` even steps along z, rounded at the ends as the list's own (a finer or a coarser cut of one form). */
export function ringsAt(rings: readonly Ring[], n: number): Ring[] {
  const last = rings.length - 1;
  const z0 = rings[0]!.p[2];
  const z1 = rings[last]!.p[2];
  return Array.from({ length: n }, (_, k) => {
    if (k === 0) return rings[0]!;
    if (k === n - 1) return rings[last]!;
    const z = z0 + ((z1 - z0) * k) / (n - 1);
    let i = 0;
    while (i < last - 1 && rings[i + 1]!.p[2] < z) i++;
    const [r, q] = [rings[i]!, rings[i + 1]!];
    const t = (z - r.p[2]) / (q.p[2] - r.p[2]);
    // Toward a pole a form rounds off; between two rings it runs straight.
    const f = r.rx === 0 ? Math.sqrt(1 - (1 - t) * (1 - t)) : q.rx === 0 ? Math.sqrt(1 - t * t) : t;
    const [g, h] = r.rx === 0 ? [0, f] : q.rx === 0 ? [f, 0] : [1 - t, t];
    return {
      p: lerp3(r.p, q.p, t),
      rx: r.rx * g + q.rx * h,
      ry: r.ry * g + q.ry * h,
    };
  });
}

/** A corner of a skin: where it is, the way it faces, and how deep in a hollow it lies (0 in the open to 1). */
export interface Corner {
  p: V3;
  n: V3;
  s?: number;
}

/** What a hollow does to a color: cooler and a little violet, as shade is everywhere in the valley. */
const HOLLOW: V3 = [0.52, 0.46, 0.6];

/** A part of a beast while it is painted. */
export class Hide {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly worn: number[] = [];
  private kind: number = COAT.warm;
  private far: ((p: V3) => number) | null = null;

  /**
   * What is laid from here on wears this coat (coatPaint.ts paints it): bare until it says so. A `pied` one has the
   * islands of a map on it, laid by the shader from where each pixel lies on the beast.
   */
  wear(kind: CoatKind, pied = false): this {
    this.kind = COAT[kind] + (pied ? PIED : 0);
    return this;
  }

  /**
   * What `draw` lays moves of itself on a neck's part (flex.ts, `MOVER`): an ear, a jaw. `far` says how much at a
   * place: 0 not at all, 0.5 half way, 1 all the way.
   */
  moving(far: (p: V3) => number, draw: () => void): this {
    this.far = far;
    draw();
    this.far = null;
    return this;
  }

  /** The step of a surface id a corner of what moves has over its coat. */
  private step(p: V3): number {
    const k = this.far?.(p) ?? 0;
    return k < 0.25 ? 0 : (k < 0.75 ? 2 : 3) * MOVER;
  }

  /**
   * `ground` is how far a part's own zero stands above the ground, and `height` the beast's: what is
   * near the grass takes a little of its shade (the baked occlusion every figure has).
   */
  constructor(
    private readonly height = 0.3,
    private readonly ground = 0,
  ) {}

  get triangles(): number {
    return this.pos.length / 9;
  }

  /** Where things are drawn now: `k` times their size, with `from` on `to`. */
  private put: { k: number; from: V3; to: V3 } | null = null;

  /**
   * Draws at another size and place: `k` times as large, what was at `from` now at `to` (a lamb's face is a
   * sheep's). Paints and markings still read the places they were written for.
   */
  within(k: number, from: V3, to: V3, draw: () => void): this {
    const was = this.put;
    this.put = { k, from, to };
    draw();
    this.put = was;
    return this;
  }

  private corner(p: V3, way: V3, paint: Paint, s = 0): void {
    const n = norm(way);
    const hex = typeof paint === 'number' ? paint : paint(p, n);
    const r = LIGHT[(hex >> 16) & 255]! * (1 + (HOLLOW[0] - 1) * s);
    const g = LIGHT[(hex >> 8) & 255]! * (1 + (HOLLOW[1] - 1) * s);
    const b = LIGHT[hex & 255]! * (1 + (HOLLOW[2] - 1) * s);
    this.worn.push(this.kind + this.step(p));
    if (this.put) p = add(this.put.to, sub(p, this.put.from), this.put.k);
    const y = p[1] + this.ground;
    let k = 0.84 + 0.16 * Math.min(1, Math.max(0, y / (this.height * 0.45)));
    k *= 1 + 0.035 * step(0.3, 0.9, n[1]) - 0.13 * step(-0.25, -0.9, n[1]);
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.col.push(Math.min(1, r * k), Math.min(1, g * k), Math.min(1, b * k));
  }

  /** One triangle of a skin made elsewhere (form.ts), a normal and a shade at each corner, `marks` cut into it. */
  facet(a: Corner, b: Corner, c: Corner, paint: Paint, marks?: readonly Mark[]): this {
    this.face(a, b, c, paint, marks);
    return this;
  }

  /** One triangle, wound so that it faces the way its normals point; `marks` cut it. */
  protected face(a: Corner, b: Corner, c: Corner, paint: Paint, marks?: readonly Mark[], m = 0): void {
    if (marks && m < marks.length) {
      const mark = marks[m]!;
      const f = [a, b, c].map((q) => mark.at(q.p, q.n));
      const inside = f.filter((v) => v > 0).length;
      if (inside === 3) return this.face(a, b, c, mark.paint, marks, m + 1);
      if (inside === 0) return this.face(a, b, c, paint, marks, m + 1);
      // The corner alone on its side of the edge, and the two edges the marking crosses.
      const odd = f.findIndex((v) => v > 0 === (inside === 1));
      const [p, q, r] = [
        [a, b, c],
        [b, c, a],
        [c, a, b],
      ][odd]! as [Corner, Corner, Corner];
      const pq = cutAt(p, q, mark);
      const pr = cutAt(p, r, mark);
      const [own, rest] = inside === 1 ? [mark.paint, paint] : [paint, mark.paint];
      this.face(p, pq, pr, own, marks, m + 1);
      this.face(pq, q, r, rest, marks, m + 1);
      this.face(pq, r, pr, rest, marks, m + 1);
      return;
    }
    const g = cross(sub(b.p, a.p), sub(c.p, a.p));
    if (dot(g, g) < 1e-16) return;
    const flip = dot(g, a.n) + dot(g, b.n) + dot(g, c.n) < 0;
    for (const q of flip ? [a, c, b] : [a, b, c]) this.corner(q.p, q.n, paint, q.s);
  }

  /** A flat triangle facing `out` (its own normal). */
  tri(a: V3, b: V3, c: V3, paint: Paint, out: V3): this {
    let n = norm(cross(sub(b, a), sub(c, a)));
    if (dot(n, out) < 0) n = [-n[0], -n[1], -n[2]];
    this.face({ p: a, n }, { p: b, n }, { p: c, n }, paint);
    return this;
  }

  /** A triangle with a normal at each corner (a leaf that shades as part of a round thing). */
  tri3(a: V3, na: V3, b: V3, nb: V3, c: V3, nc: V3, paint: Paint): this {
    this.face({ p: a, n: na }, { p: b, n: nb }, { p: c, n: nc }, paint);
    return this;
  }

  /** A smooth skin over rings along a spine, sculpted, its markings cut into it. */
  skin(o: SkinOptions): this {
    const { rings, seg } = o;
    const side = o.side ?? [1, 0, 0];
    const n = rings.length;
    const turn = ((o.turn ?? 0) / seg) * TAU;
    const at: V3[][] = rings.map((r, i) => {
      const q = rings[Math.min(n - 1, i + 1)]!.p;
      const b = rings[Math.max(0, i - 1)]!.p;
      const up = o.up ?? norm(cross(norm(sub(q, b)), side));
      const row: V3[] = [];
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * TAU + turn;
        const f = r.rx || r.ry ? (o.shape?.(i / (n - 1 || 1), a % TAU) ?? 1) : 0;
        const cu = Math.cos(a) * r.ry * f;
        const cs = Math.sin(a) * r.rx * f;
        const p: V3 = [
          r.p[0] + up[0] * cu + side[0] * cs,
          r.p[1] + up[1] * cu + side[1] * cs,
          r.p[2] + up[2] * cu + side[2] * cs,
        ];
        row.push(o.warp ? o.warp(p) : p);
      }
      return row;
    });
    const pole = (i: number): boolean => rings[i]!.rx === 0 && rings[i]!.ry === 0;
    // Smooth normals: each corner the sum of the faces round it (a pole's are all one point).
    const sums: V3[][] = at.map((row) => row.map(() => [0, 0, 0] as V3));
    const put = (i: number, j: number, v: V3): void => {
      const s = sums[i]![pole(i) ? 0 : j % seg]!;
      s[0] += v[0];
      s[1] += v[1];
      s[2] += v[2];
    };
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const [a, b, c, d] = [at[i]![j]!, at[i]![j1]!, at[i + 1]![j1]!, at[i + 1]![j]!];
        let f = cross(sub(c, a), sub(d, b));
        const mid = lerp3(rings[i]!.p, rings[i + 1]!.p, 0.5);
        const out: V3 = [
          (a[0] + b[0] + c[0] + d[0]) / 4 - mid[0],
          (a[1] + b[1] + c[1] + d[1]) / 4 - mid[1],
          (a[2] + b[2] + c[2] + d[2]) / 4 - mid[2],
        ];
        if (dot(f, out) < 0) f = [-f[0], -f[1], -f[2]];
        put(i, j, f);
        put(i, j1, f);
        put(i + 1, j1, f);
        put(i + 1, j, f);
      }
    const corner = (i: number, j: number): Corner => ({
      p: at[i]![j % seg]!,
      n: norm(sums[i]![pole(i) ? 0 : j % seg]!),
    });
    for (let i = 0; i < n - 1; i++) {
      const paint = o.band?.(i) ?? o.paint;
      for (let j = 0; j < seg; j++) {
        if (o.skip?.((i + 0.5) / (n - 1), (((j + 0.5) / seg) * TAU + turn) % TAU)) continue;
        const [a, b, c, d] = [corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j)];
        if (pole(i)) this.face(a, c, d, paint, o.marks);
        else if (pole(i + 1)) this.face(a, b, c, paint, o.marks);
        else {
          // Along the shorter diagonal, so a twisted skin folds the way cloth would.
          const ac = sub(a.p, c.p);
          const bd = sub(b.p, d.p);
          if (dot(ac, ac) <= dot(bd, bd)) {
            this.face(a, b, c, paint, o.marks);
            this.face(a, c, d, paint, o.marks);
          } else {
            this.face(a, b, d, paint, o.marks);
            this.face(b, c, d, paint, o.marks);
          }
        }
      }
    }
    return this;
  }

  /**
   * A skin whose corners were found already (sculpt.ts finds them on a form): rows of them round a spine, each with
   * its normal; a row of one is a pole. Its markings are cut into it as `skin`'s are.
   */
  grid(rows: readonly (readonly { p: V3; n: V3 }[])[], paint: Paint, marks?: readonly Mark[]): this {
    for (let i = 0; i < rows.length - 1; i++) {
      const [r, q] = [rows[i]!, rows[i + 1]!];
      const n = Math.max(r.length, q.length);
      for (let j = 0; j < n; j++) {
        const [a, b] = [r[j % r.length]!, r[(j + 1) % r.length]!];
        const [d, c] = [q[j % q.length]!, q[(j + 1) % q.length]!];
        if (r.length === 1) this.face(a, c, d, paint, marks);
        else if (q.length === 1) this.face(a, b, c, paint, marks);
        else {
          const ac = sub(a.p, c.p);
          const bd = sub(b.p, d.p);
          if (dot(ac, ac) <= dot(bd, bd)) {
            this.face(a, b, c, paint, marks);
            this.face(a, c, d, paint, marks);
          } else {
            this.face(a, b, d, paint, marks);
            this.face(b, c, d, paint, marks);
          }
        }
      }
    }
    return this;
  }

  /** A rounded mass: an ellipsoid along z, `rings` bands and `seg` slices. */
  ball(
    c: V3,
    r: V3,
    seg: number,
    rings: number,
    paint: Paint,
    more: Partial<Omit<SkinOptions, 'rings' | 'seg' | 'paint'>> = {},
  ): this {
    const list: Ring[] = [];
    for (let i = 0; i <= rings; i++) {
      const t = (i / rings) * Math.PI;
      const k = i === 0 || i === rings ? 0 : Math.sin(t);
      list.push({ p: [c[0], c[1], c[2] - Math.cos(t) * r[2]], rx: r[0] * k, ry: r[1] * k });
    }
    return this.skin({ ...more, rings: list, seg, paint });
  }

  /** A round bar along points (a horn, a strap's end, a bill), `n` sides, a radius at each point. */
  bar(points: V3[], radii: number[], n: number, paint: Paint): this {
    // Any side direction square to the whole run will do; taken from its longest way.
    const run = norm(sub(points[points.length - 1]!, points[0]!));
    const side = norm(cross(run, Math.abs(run[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    return this.skin({
      rings: points.map((p, i) => ({ p, rx: radii[i]!, ry: radii[i]! })),
      seg: n,
      side,
      paint,
    });
  }

  /**
   * A curl of wool: a soft lump sunk in the skin at `c`, standing `h` along `out`, `r` across and `long` times that
   * along `lie`, the way the wool falls, where it is fuller. Its light is mostly the body's (`own`, how much
   * of it is the curl's own roundness), so a fleece is one mass with a broken edge and not a heap of
   * stones. `n` sides, three triangles each.
   */
  curl(o: {
    at: V3;
    out: V3;
    lie: V3;
    r: number;
    h: number;
    long?: number;
    n?: number;
    own?: number;
    crown: Paint;
    foot: Paint;
    /** Turns the curl on itself, so neighbors never line up. */
    spin?: number;
  }): this {
    const { at: c, out, lie, r, h, crown, foot } = o;
    const n = o.n ?? 5;
    const long = o.long ?? 1.15;
    const own = o.own ?? 0.4;
    const v = norm(sub(lie, [out[0] * dot(lie, out), out[1] * dot(lie, out), out[2] * dot(lie, out)]));
    const u = cross(out, v);
    const at = (k: number, up: number, i: number, slip: number): V3 => {
      const a = ((i + (o.spin ?? 0)) / n) * TAU;
      const [x, z] = [Math.cos(a) * r * k, Math.sin(a) * r * k * long + slip];
      return [
        c[0] + u[0] * x + v[0] * z + out[0] * up,
        c[1] + u[1] * x + v[1] * z + out[1] * up,
        c[2] + u[2] * x + v[2] * z + out[2] * up,
      ];
    };
    const top = add(add(c, out, h), v, r * 0.2);
    const seat = add(c, out, h * 0.1);
    const nrm = (p: V3): V3 => norm(lerp3(out, norm(sub(p, seat)), own));
    // Shade lies under its lower edge alone; its upper one runs into the curl it hangs from.
    const rim: Paint = (p, m) => {
      const down = dot(norm(sub(p, c)), v);
      const [top, low] = [crown, foot].map((q) => (typeof q === 'number' ? q : q(p, m)));
      return tone(top!, low!, 0.22 + 0.78 * step(-0.35, 0.75, down));
    };
    for (let i = 0; i < n; i++) {
      const [a, b] = [at(1, -h * 0.4, i, 0), at(1, -h * 0.4, i + 1, 0)];
      const [d, e] = [at(0.72, h * 0.7, i, r * 0.12), at(0.72, h * 0.7, i + 1, r * 0.12)];
      const [na, nb, nd, ne] = [nrm(a), nrm(b), nrm(d), nrm(e)];
      this.two(a, na, rim, b, nb, rim, d, nd, crown);
      this.two(b, nb, rim, e, ne, crown, d, nd, crown);
      this.tri3(d, nd, e, ne, top, out, crown);
    }
    return this;
  }

  /** One stroke of a brush on a skin: thick in the middle, drawn out to a point at both ends, bowed by `bow` (tiles). Six triangles. */
  stroke(from: V3, to: V3, out: V3, w: number, bow: number, paint: Paint): this {
    const o = norm(out);
    const u = norm(cross(norm(sub(to, from)), o));
    const mid = lerp3(from, to, 0.5);
    const a = lerp3(from, to, 0.28);
    const b = lerp3(from, to, 0.72);
    const [ai, ao] = [add(a, u, bow * 0.8 - w * 0.4), add(a, u, bow * 0.8 + w * 0.4)];
    const [bi, bo] = [add(b, u, bow * 0.8 - w * 0.4), add(b, u, bow * 0.8 + w * 0.4)];
    const [mi, mo] = [add(mid, u, bow - w * 0.5), add(mid, u, bow + w * 0.5)];
    for (const [p, q, r] of [
      [from, ai, ao],
      [ai, mi, mo],
      [ai, mo, ao],
      [mi, bi, bo],
      [mi, bo, mo],
      [bi, to, bo],
    ] as const)
      this.tri3(p, o, q, o, r, o, paint);
    return this;
  }

  /** A triangle whose corners each have a paint of their own (a curl's crown and its foot). */
  two(a: V3, na: V3, pa: Paint, b: V3, nb: V3, pb: Paint, c: V3, nc: V3, pc: Paint): this {
    const g = cross(sub(b, a), sub(c, a));
    if (dot(g, g) < 1e-16) return this;
    const flip = dot(g, na) + dot(g, nb) + dot(g, nc) < 0;
    this.corner(a, na, pa);
    if (flip) {
      this.corner(c, nc, pc);
      this.corner(b, nb, pb);
    } else {
      this.corner(b, nb, pb);
      this.corner(c, nc, pc);
    }
    return this;
  }

  /** A lock of hair: a leaf with a ridge down it, from its root to its tip, laid on the skin (six triangles, nine with a back). */
  lock(o: LockOptions): this {
    const { from, to, w } = o;
    const run = norm(sub(to, from));
    const out = norm(o.out);
    const u = norm(cross(run, out));
    const len = Math.sqrt(dot(sub(to, from), sub(to, from)));
    const belly = o.belly ?? len * 0.12;
    const root = o.root ?? 0.6;
    const mid = add(add(lerp3(from, to, 0.48), out, belly), u, (o.sweep ?? 0) * -0.35);
    const tip = add(to, u, o.sweep ?? 0);
    const tipPaint = o.tip ?? o.paint;
    const ridge = w * 0.55;
    const a0 = add(from, u, w * root);
    const a1 = add(from, out, ridge * root);
    const a2 = add(from, u, -w * root);
    const b0 = add(mid, u, w);
    const b1 = add(mid, out, ridge);
    const b2 = add(mid, u, -w);
    const nl = norm(add(out, u, o.round ?? 1.1));
    const nr = norm(add(out, u, -(o.round ?? 1.1)));
    const nt = norm(add(out, run, 0.4));
    const m = o.paint;
    this.two(a0, nl, m, a1, out, m, b1, out, m);
    this.two(a0, nl, m, b1, out, m, b0, nl, m);
    this.two(a1, out, m, a2, nr, m, b2, nr, m);
    this.two(a1, out, m, b2, nr, m, b1, out, m);
    this.two(b0, nl, m, b1, out, m, tip, nt, tipPaint);
    this.two(b1, out, m, b2, nr, m, tip, nt, tipPaint);
    if (o.both) {
      const back: V3 = [-out[0], -out[1], -out[2]];
      this.two(a0, back, m, a2, back, m, b2, back, m);
      this.two(a0, back, m, b2, back, m, b0, back, m);
      this.two(b0, back, m, b2, back, m, tip, back, tipPaint);
    }
    return this;
  }

  /** A dab of paint lying flat on a skin (a dapple, a fawn's spot), lit as the skin under it. `n` sides, two triangles fewer. */
  dab(c: V3, out: V3, r: number, n: number, paint: Paint, wide = 1): this {
    const o = norm(out);
    const u = norm(cross(Math.abs(o[1]) < 0.95 ? [0, 1, 0] : [0, 0, 1], o));
    const v = cross(o, u);
    const at = (i: number): V3 => {
      const a = (i / n) * TAU + 0.3;
      return add(add(c, u, Math.cos(a) * r * wide), v, Math.sin(a) * r);
    };
    for (let i = 1; i < n - 1; i++) this.tri3(at(0), o, at(i), o, at(i + 1), o, paint);
    return this;
  }

  /** A flat round on a surface (an eye, a nostril, a rosette): a low dome of `n` slices facing `out`. */
  spot(c: V3, out: V3, r: number, h: number, n: number, paint: Paint, wide = 1, lean = 0): this {
    const o = norm(out);
    const ref: V3 = Math.abs(o[1]) < 0.95 ? [0, 1, 0] : [0, 0, 1];
    const u0 = norm(cross(ref, o));
    const v0 = cross(o, u0);
    const [cs, sn] = [Math.cos(lean), Math.sin(lean)];
    const u: V3 = add([u0[0] * cs, u0[1] * cs, u0[2] * cs], v0, sn);
    const v: V3 = add([v0[0] * cs, v0[1] * cs, v0[2] * cs], u0, -sn);
    const top = add(c, o, h);
    const rim = (i: number): [V3, V3] => {
      const a = (i / n) * TAU;
      const d = add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], v, Math.sin(a));
      const p = add(add(c, u, Math.cos(a) * r * wide), v, Math.sin(a) * r);
      return [p, norm(add(o, d, 0.7))];
    };
    for (let i = 0; i < n; i++) {
      const [p, np] = rim(i);
      const [q, nq] = rim(i + 1);
      this.tri3(top, o, p, np, q, nq, paint);
    }
    return this;
  }

  /**
   * An eye: a round of `iris` with its pupil, a glint in its upper front, and a lid laid over its top, which is
   * what makes a beast look mild (`lid` 0 wide open, 1 half shut). `slit` lies the pupil across it.
   */
  eye(o: {
    at: V3;
    out: V3;
    r: number;
    iris: number;
    pupil?: number;
    slit?: boolean;
    lid?: number;
    lidPaint?: number;
    /** A paler or darker ring round it. */
    ring?: number;
  }): this {
    const out = norm(o.out);
    const { r } = o;
    const ahead = norm(cross([0, 1, 0], out));
    const up = cross(out, ahead);
    // The way it looks lies along the head: + is toward the muzzle whichever side it is on.
    const fore = ahead[2] < 0 ? -1 : 1;
    if (o.ring !== undefined) this.spot(add(o.at, out, -r * 0.1), out, r * 1.42, r * 0.22, 7, o.ring, 1.12);
    this.spot(o.at, out, r, r * 0.46, 7, o.iris, 1.12);
    if (o.pupil !== undefined)
      this.spot(
        add(o.at, out, r * 0.4),
        out,
        r * (o.slit ? 0.3 : 0.52),
        r * 0.1,
        4,
        o.pupil,
        o.slit ? 2.1 : 1,
      );
    const g = add(add(add(o.at, out, r * 0.46), up, r * 0.34), ahead, r * 0.3 * fore);
    this.spot(g, out, r * 0.24, r * 0.05, 4, 0xfdfaf2);
    if (o.lid) {
      const at = add(add(o.at, out, r * 0.34), up, r * (1.02 - 0.42 * o.lid));
      const [a, b] = [add(at, ahead, -r * 1.3), add(at, ahead, r * 1.3)];
      this.stroke(
        add(a, up, -r * 0.42),
        add(b, up, -r * 0.42),
        out,
        r * 0.85,
        -r * 0.5,
        o.lidPaint ?? 0x1c1614,
      );
    }
    return this;
  }

  /** Takes in a part built before, as it is (a fringe goes onto a leg that is already there). */
  take(g: BufferGeometry): this {
    for (const [to, name] of [
      [this.pos, 'position'],
      [this.nor, 'normal'],
      [this.col, 'color'],
    ] as const)
      for (const v of g.getAttribute(name).array) to.push(v);
    for (const v of g.getAttribute('surface').array) this.worn.push(v);
    return this;
  }

  /** The part, with the kit's attributes: warm to the snow (surface.ts), or `cold` for a thing that is not alive. */
  build(cold = false): BufferGeometry {
    const g = new BufferGeometry();
    const n = this.pos.length / 3;
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.setAttribute('glow', new Float32BufferAttribute(new Float32Array(n), 1));
    g.setAttribute(
      'surface',
      new Uint8BufferAttribute(cold ? new Uint8Array(n) : Uint8Array.from(this.worn), 1),
    );
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Where a marking's edge crosses the line between two corners (the same point from either side). */
function cutAt(a: Corner, b: Corner, mark: Mark): Corner {
  // Always from the same end, so the two faces that share an edge meet in one point.
  const first = a.p[0] - b.p[0] || a.p[1] - b.p[1] || a.p[2] - b.p[2];
  const [s, e] = first < 0 ? [a, b] : [b, a];
  const inS = mark.at(s.p, s.n) > 0;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 9; i++) {
    const t = (lo + hi) / 2;
    if (mark.at(lerp3(s.p, e.p, t), norm(lerp3(s.n, e.n, t))) > 0 === inS) lo = t;
    else hi = t;
  }
  const t = (lo + hi) / 2;
  const shade = (s.s ?? 0) + ((e.s ?? 0) - (s.s ?? 0)) * t;
  return { p: lerp3(s.p, e.p, t), n: norm(lerp3(s.n, e.n, t)), s: shade };
}
