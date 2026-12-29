// The brushes for a body with a coat on it (the dogs, the wolf, the cats, the birds), over those of kits/coat.ts.
//
// A form is a skin through a few sections drawn by eye: each says where it is, how wide, and how far it reaches up and
// down from its widest place; a smooth curve runs through them all, so an outline drawn with ten numbers has no
// corner in it, and the same drawing serves both makes, cut finely near and coarsely far. A leaf is an ear or a
// feather: a sheet along a curve, cupped. Long hair is a swelling of the form and locks that grow out of it and break its
// edge: they take the light of the form they lie on, so they never look like paper.
import type { V3 } from '../geometry';
import { finish, type Steps } from '../making';
import { add, cross, dot, Hide, lerp3, norm, sub, tone, type Corner, type Mark, type Paint } from './coat';

/** A section of a form. Every number is in the same units as the form's own. */
export interface Section {
  /** The widest place of it: its height and its place along (and `x` to the side, 0 by default). */
  y: number;
  z: number;
  x?: number;
  /** Half its width, and how far it reaches from there: up (or forward, on a form that runs down) and down (or back). */
  w: number;
  up: number;
  down: number;
  /** How much narrower its lower half is than its upper (0 not at all): a deep chest. */
  keel?: number;
  /** 0 round, to 1 square: a muzzle. */
  square?: number;
  /** How its plane leans, for a form whose sections say so (`plumb: 'lean'`): rad, 0 level, + its front up (a leg whose lower end goes forward). */
  lean?: number;
}

/** Which way a form's sections reach up: one way for all of them, or each as it leans; else square to the form's own line. */
export type Plumb = V3 | 'lean';

type Num = Required<Section>;
const FIELDS = ['y', 'z', 'x', 'w', 'up', 'down', 'keel', 'square', 'lean'] as const;
const whole = (s: Section): Num => ({
  ...s,
  x: s.x ?? 0,
  keel: s.keel ?? 0,
  square: s.square ?? 0,
  lean: s.lean ?? 0,
});
const reach = (s: Num, plumb: Plumb | undefined, t: V3): V3 =>
  plumb === 'lean' ? [0, Math.sin(s.lean), Math.cos(s.lean)] : (plumb ?? norm([0, t[2], -t[1]]));

/** Sections from rows of numbers: along, top, bottom, the height of its widest place, half its width, and how keeled or square it is. */
export const trunk = (
  rows: readonly (readonly [
    z: number,
    top: number,
    low: number,
    mid: number,
    w: number,
    keel?: number,
    square?: number,
  ])[],
  k = 1,
): Section[] =>
  rows.map(([z, top, low, mid, w, keel, square]) => ({
    z: z * k,
    y: mid * k,
    w: w * k,
    up: (top - mid) * k,
    down: (mid - low) * k,
    keel,
    square,
  }));

/** A drawing's sections made ready once, however many places on it are asked for: the sections whole, how far along the curve each is, and each number's slope there. */
interface Curve {
  k: Num[];
  t: number[];
  slope: Num[];
}
const curves = new WeakMap<readonly Section[], Curve>();

function curveOf(keys: readonly Section[]): Curve {
  let c = curves.get(keys);
  if (c) return c;
  const k = keys.map(whole);
  const last = k.length - 1;
  const t = [0];
  for (let i = 1; i <= last; i++) {
    const [a, b] = [k[i - 1]!, k[i]!];
    t.push(t[i - 1]! + Math.max(1e-6, Math.hypot(b.y - a.y, b.z - a.z, b.x - a.x)));
  }
  const slope = k.map((_, i) => {
    const out = {} as Num;
    for (const f of FIELDS) {
      const step = (j: number): number => (k[j + 1]![f] - k[j]![f]) / (t[j + 1]! - t[j]!);
      if (i === 0) out[f] = step(0);
      else if (i === last) out[f] = step(last - 1);
      else {
        const [h0, h1] = [t[i]! - t[i - 1]!, t[i + 1]! - t[i]!];
        out[f] = (step(i - 1) * h1 + step(i) * h0) / (h0 + h1);
      }
    }
    return out;
  });
  c = { k, t, slope };
  curves.set(keys, c);
  return c;
}

/**
 * A curve through sections, read at `n` places evenly along it (or at the places `at`, in sections: 1.5 is halfway from the
 * second to the third).
 */
export function through(keys: readonly Section[], n: number | readonly number[]): Num[] {
  const { k, t, slope } = curveOf(keys);
  const last = k.length - 1;
  const read = (at: number): Num => {
    const i = Math.min(last - 1, Math.max(0, Math.floor(at)));
    const u = at - i;
    const h = t[i + 1]! - t[i]!;
    const [u2, u3] = [u * u, u * u * u];
    const [a, b, c, d] = [2 * u3 - 3 * u2 + 1, (u3 - 2 * u2 + u) * h, -2 * u3 + 3 * u2, (u3 - u2) * h];
    const [p, q, m, w] = [k[i]!, k[i + 1]!, slope[i]!, slope[i + 1]!];
    const out = {} as Num;
    for (const f of FIELDS) out[f] = a * p[f] + b * m[f] + c * q[f] + d * w[f];
    for (const f of ['w', 'up', 'down'] as const) out[f] = Math.max(0, out[f]);
    return out;
  };
  if (typeof n !== 'number') return n.map(read);
  return Array.from({ length: n }, (_, j) => {
    const d = (t[last]! * j) / (n - 1);
    let i = 0;
    while (i < last - 1 && t[i + 1]! < d) i++;
    return read(i + (d - t[i]!) / (t[i + 1]! - t[i]!));
  });
}

export interface NetOptions {
  paint: Paint;
  marks?: readonly Mark[];
  /** The points of a row do not run round to the first again. */
  open?: boolean;
  /** Which way is out, for an open sheet: one way, or from a place in the band after row `i`. */
  out?: V3 | ((p: V3, i: number) => V3);
  /** The rows its light is read from, where the hair stands off the form (as many points as `rows` has). */
  light?: readonly (readonly V3[])[];
  /** Its back is drawn too, in this paint. */
  back?: Paint;
  /** Faces left out, by row and place in it. */
  skip?: (i: number, j: number) => boolean;
  /** A paint of its own for the band from row `i` to the next. */
  band?: (i: number) => Paint | undefined;
}

export interface FormOptions extends Omit<NetOptions, 'light' | 'out' | 'open'> {
  /** How many sections, or where (`through`), and slices round. */
  rings: number | readonly number[];
  seg: number;
  /** How far the round ends stand out past the first and the last section (0 leaves an end open), and in how many bands. */
  ends?: readonly [first: number, last: number];
  bands?: number;
  /** The ends are hidden inside another part, which goes on where this one stops. */
  apart?: boolean;
  plumb?: Plumb;
  /** Moves a point once it is on its section. */
  warp?: (p: V3, along: number, round: number) => V3;
  turn?: number;
}

export interface LeafOptions {
  /** The line down its middle, from the root to the tip, and half its width at each point of it. */
  line: readonly V3[];
  wide: readonly number[];
  /** The way it is wide at its root and at its tip, and the way its outer face looks. */
  side: V3 | readonly [V3, V3];
  out: V3 | readonly [V3, V3];
  /** How far its edges stand forward of its middle, a share of its width: one, or one at each even step along it. */
  cup?: number | readonly number[];
  /** Half its thickness at the middle. */
  thick?: number;
  /** Cuts across it and along it. */
  cuts: readonly [across: number, along: number];
  outer: Paint;
  inner?: Paint;
  marks?: readonly Mark[];
}

/** A coat over a part: a ground and the markings on it. */
export interface Painting {
  ground: Paint;
  marks: Mark[];
}

/** What a place is painted, its markings read in turn (a lock takes the color of the skin it grows from). */
export const painted = ({ ground, marks }: Painting): ((p: V3, n: V3) => number) => {
  const own = (q: Paint, p: V3, n: V3): number => (typeof q === 'number' ? q : q(p, n));
  return (p, n) => {
    let c = own(ground, p, n);
    for (const m of marks) if (m.at(p, n) > 0) c = own(m.paint, p, n);
    return c;
  };
};

/** The same for far off: only the markings from `cut` on keep an edge of their own, the ones before it are washed from corner to corner. */
export const washed = ({ ground, marks }: Painting, cut = marks.length): Painting => ({
  ground: painted({ ground, marks: marks.slice(0, cut) }),
  marks: marks.slice(cut),
});

/** Where a lock grows: the place, which way is out there, and which way the hair lies. */
export interface Place {
  p: V3;
  n: V3;
  way: V3;
}

/** A row of locks: how long and half how wide each is, about, how far it stands off, how much it curls. */
export interface LockRow {
  /** Its half width from the root to just before the tip, as shares of `w` (a short tuft by default; more numbers, a longer curve). */
  shape?: readonly number[];
  long: number;
  w: number;
  lift?: number;
  curl?: number;
  paint: Paint;
  tip?: (own: number) => number;
  /** Leans the light it takes this way (hair that hangs free is lit from above like the rest). */
  light?: V3;
  /** Seen from behind too. */
  both?: boolean;
  salt?: number;
}

const TAU = Math.PI * 2;

/** How wide a tuft is down its length, and a drawn stroke (a lid, a mouth's line). */
const TUFT = [1, 0.72];
const STROKE = [0.42, 1, 0.74];

/** The points round a section: `up` the way it reaches up, `grow` its size, turned by `turn` slices. */
function ringOf(s: Num, up: V3, seg: number, grow = 1, turn = 0): V3[] {
  return Array.from({ length: seg }, (_, j) => roundAt(s, up, ((j + turn) / seg) * TAU, grow));
}

function roundAt(s: Num, up: V3, a: number, grow = 1): V3 {
  const [c, d] = [Math.cos(a), Math.sin(a)];
  // Squarer sides: the round drawn out toward its corners. Keeled: its lower half drawn in.
  const q = 1 + s.square * 0.3 * Math.sin(2 * a) ** 2;
  const narrow = 1 - s.keel * Math.max(0, -c) ** 1.4;
  const r = (c > 0 ? s.up : s.down) * c * q * grow;
  return [s.x + s.w * d * q * narrow * grow, s.y + up[1] * r, s.z + up[2] * r];
}

/**
 * A place on a form's skin: at `at` along it (in sections, as `through` has it) and round it by `a` from its top (rad, + to its
 * left), `lift` off it. `way` runs along the skin toward the form's last section.
 */
export function onForm(keys: readonly Section[], at: number, a: number, lift = 0, plumb?: Plumb): Place {
  const e = 0.02;
  const [r, s, q] = through(keys, [Math.max(0, at - e), at, Math.min(keys.length - 1, at + e)]) as [
    Num,
    Num,
    Num,
  ];
  const up = reach(s, plumb, norm([0, q.y - r.y, q.z - r.z]));
  const p = roundAt(s, up, a);
  const way = norm(sub(roundAt(q, up, a), roundAt(r, up, a)));
  let n = norm(cross(way, norm(sub(roundAt(s, up, a + e), roundAt(s, up, a - e)))));
  if (dot(n, sub(p, [s.x, s.y, s.z])) < 0) n = [-n[0], -n[1], -n[2]];
  return { p: add(p, n, lift), n, way };
}

/** A number of its own for each place, 0 to 1 (a tuft's length, a feather's slant). */
export const chance = (i: number, salt = 0): number => {
  const s = Math.sin(i * 127.1 + salt * 311.7 + 11.3) * 43758.5453;
  return s - Math.floor(s);
};

/** A point on a curve through points, `u` 0 to 1 along them. */
export function along(line: readonly V3[], u: number): V3 {
  const last = line.length - 1;
  const at = Math.min(last - 1e-6, Math.max(0, u * last));
  const i = Math.floor(at);
  const f = at - i;
  const [a, b] = [line[i]!, line[i + 1]!];
  const [p, q] = [line[Math.max(0, i - 1)]!, line[Math.min(last, i + 2)]!];
  const [f2, f3] = [f * f, f * f * f];
  return [0, 1, 2].map((k) => {
    const [m0, m1] = [
      i ? (b[k]! - p[k]!) / 2 : b[k]! - a[k]!,
      i < last - 1 ? (q[k]! - a[k]!) / 2 : b[k]! - a[k]!,
    ];
    return (
      (2 * f3 - 3 * f2 + 1) * a[k]! + (f3 - 2 * f2 + f) * m0 + (-2 * f3 + 3 * f2) * b[k]! + (f3 - f2) * m1
    );
  }) as V3;
}

/** A number on a curve through numbers, `u` 0 to 1 along them. */
export const read = (list: readonly number[], u: number): number =>
  along(
    list.map((v) => [v, 0, 0] as V3),
    u,
  )[0];

export class Pelt extends Hide {
  /** A skin over rows of points, smooth, its markings cut into it. A row of one place is a pole. */
  net(rows: readonly (readonly V3[])[], o: NetOptions): this {
    return finish(this.netting(rows, o));
  }

  /** The same a few rows at a time (making.ts). */
  *netting(rows: readonly (readonly V3[])[], o: NetOptions): Steps<this> {
    const n = rows.length;
    const m = rows[0]!.length;
    const lit = o.light ?? rows;
    const pole = rows.map((r) => r.every((p) => dot(sub(p, r[0]!), sub(p, r[0]!)) < 1e-14));
    const mid = lit.map((r): V3 => {
      let s: V3 = [0, 0, 0];
      for (const p of r) s = add(s, p, 1 / r.length);
      return s;
    });
    const sums = lit.map((r) => r.map(() => [0, 0, 0] as V3));
    const wide = o.open ? m - 1 : m;
    const put = (i: number, j: number, v: V3): void => {
      const s = sums[i]![pole[i] ? 0 : j % m]!;
      for (const k of [0, 1, 2] as const) s[k] += v[k];
    };
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < wide; j++) {
        const [a, b] = [lit[i]![j]!, lit[i]![(j + 1) % m]!];
        const [d, c] = [lit[i + 1]![j]!, lit[i + 1]![(j + 1) % m]!];
        let f = cross(sub(c, a), sub(d, b));
        const p = lerp3(lerp3(a, c, 0.5), lerp3(b, d, 0.5), 0.5);
        const out = o.out
          ? typeof o.out === 'function'
            ? o.out(p, i)
            : o.out
          : sub(p, lerp3(mid[i]!, mid[i + 1]!, 0.5));
        if (dot(f, out) < 0) f = [-f[0], -f[1], -f[2]];
        put(i, j, f);
        put(i, j + 1, f);
        put(i + 1, j, f);
        put(i + 1, j + 1, f);
      }
    const made = (back: boolean): Corner[][] =>
      rows.map((r, i) =>
        r.map((p, j): Corner => {
          const v = norm(sums[i]![pole[i] ? 0 : j]!);
          return { p: p as V3, n: back ? [-v[0], -v[1], -v[2]] : v };
        }),
      );
    const [front, behind] = [made(false), o.back === undefined ? null : made(true)];
    const corner = (i: number, j: number, flip = false): Corner => (flip ? behind! : front)[i]![j % m]!;
    const quad = (i: number, j: number, paint: Paint, flip: boolean): void => {
      const [a, b] = [corner(i, j, flip), corner(i, j + 1, flip)];
      const [d, c] = [corner(i + 1, j, flip), corner(i + 1, j + 1, flip)];
      const marks = flip ? undefined : o.marks;
      if (pole[i]) return this.face(a, c, d, paint, marks);
      if (pole[i + 1]) return this.face(a, b, c, paint, marks);
      const [ac, bd] = [sub(a.p, c.p), sub(b.p, d.p)];
      if (dot(ac, ac) <= dot(bd, bd)) {
        this.face(a, b, c, paint, marks);
        this.face(a, c, d, paint, marks);
      } else {
        this.face(a, b, d, paint, marks);
        this.face(b, c, d, paint, marks);
      }
    };
    let faces = 0;
    for (let i = 0; i < n - 1; i++) {
      if (faces > 40) {
        faces = 0;
        yield;
      }
      faces += wide;
      for (let j = 0; j < wide; j++) {
        if (o.skip?.(i, j)) continue;
        quad(i, j, o.band?.(i) ?? o.paint, false);
        if (o.back !== undefined) quad(i, j, o.back, true);
      }
    }
    return this;
  }

  /** The rows of a form's skin, and those of the round ends that close it. */
  private rows(keys: readonly Section[], o: FormOptions): { skin: V3[][]; first: V3[][]; last: V3[][] } {
    const list = through(keys, o.rings);
    const n = list.length;
    const ring = (s: Num, t: V3, grow: number, i: number): V3[] => {
      const list = ringOf(s, reach(s, o.plumb, t), o.seg, grow, o.turn);
      return o.warp ? list.map((p, j) => o.warp!(p, i / (n - 1), (j / o.seg) * TAU)) : list;
    };
    const way = (i: number): V3 => {
      const [a, b] = [list[Math.max(0, i - 1)]!, list[Math.min(n - 1, i + 1)]!];
      return norm([0, b.y - a.y, b.z - a.z]);
    };
    const out = list.map((s, i) => ring(s, way(i), 1, i));
    const bands = o.bands ?? 2;
    const cap = (i: number, far: number, sign: number): V3[][] =>
      Array.from({ length: bands }, (_, k) => {
        const a = ((k + 1) / bands) * (Math.PI / 2);
        const [s, t] = [list[i]!, way(i)];
        const on = far * Math.sin(a) * sign;
        const at = { ...s, y: s.y + t[1] * on, z: s.z + t[2] * on };
        return k === bands - 1
          ? Array.from({ length: o.seg }, () => [at.x, at.y, at.z] as V3)
          : ring(at, t, Math.cos(a), i);
      });
    const [first, last] = o.ends ?? [0, 0];
    return {
      skin: out,
      first: first ? cap(0, first, -1).reverse() : [],
      last: last ? cap(n - 1, last, 1) : [],
    };
  }

  /** A form through its sections, closed with round ends. */
  form(keys: readonly Section[], o: FormOptions): this {
    return finish(this.forming(keys, o));
  }

  /** The same a few rings at a time. */
  *forming(keys: readonly Section[], o: FormOptions): Steps<this> {
    const { skin, first, last } = this.rows(keys, o);
    const { band } = o;
    yield;
    if (!o.apart)
      return yield* this.netting([...first, ...skin, ...last], {
        ...o,
        band: band && ((i) => band(i - first.length)),
      });
    // The ends by themselves, so that the skin's own light runs straight on into the part it meets.
    yield* this.netting(skin, o);
    if (first.length) this.net([...first, skin[0]!], { ...o, band: undefined });
    if (last.length) this.net([skin[skin.length - 1]!, ...last], { ...o, band: undefined });
    return this;
  }

  /** An ear, a feather, a fold of skin: a sheet along a line, with two faces that meet at its edges. */
  leaf(o: LeafOptions): this {
    const [across, length] = o.cuts;
    const pair = (v: V3 | readonly [V3, V3]): [V3, V3] =>
      Array.isArray(v[0]) ? [(v as [V3, V3])[0], (v as [V3, V3])[1]] : [v as V3, v as V3];
    const [s0, s1] = pair(o.side);
    const [o0, o1] = pair(o.out);
    const cuts = Array.from({ length: length + 1 }, (_, i) => {
      const v = i / length;
      const w = Math.max(0, read(o.wide, v));
      const cup = typeof o.cup === 'object' ? read(o.cup, v) : (o.cup ?? 0);
      const out = norm(lerp3(o0, o1, v));
      const side = lerp3(s0, s1, v);
      // (Square to each other, or the cup folds flat into the sheet and an ear seen along it is a wire.)
      return { v, c: along(o.line, v), w, cup, side: norm(add(side, out, -dot(side, out))), out };
    });
    const face = (sign: number): V3[][] =>
      cuts.map(({ v, c, w, cup, side, out }) =>
        Array.from({ length: across + 1 }, (_, j) => {
          const u = (j / across) * 2 - 1;
          const bow = 1 - u * u;
          const thick = (o.thick ?? 0) * bow * Math.sqrt(Math.max(0, 1 - v * v * v));
          return add(add(c, side, u * w), out, sign * thick - cup * w * (1 - bow));
        }),
      );
    // Its outer face looks away from the hollow of its own cut: the sides of a deep cup stand across `out`.
    const hollow = cuts.map(({ c, w, cup, out }) => add(c, out, -(cup + 0.3) * w));
    const looks =
      (sign: number) =>
      (p: V3, i: number): V3 =>
        add([0, 0, 0], sub(p, lerp3(hollow[i]!, hollow[i + 1]!, 0.5)), sign);
    this.net(face(1), { paint: o.outer, marks: o.marks, open: true, out: looks(1) });
    this.net(face(-1), { paint: o.inner ?? o.outer, open: true, out: looks(-1) });
    return this;
  }

  /**
   * Hair growing from places on a skin: a tuft from each, no two of a length nor lying quite alike, as wide as it gets where it
   * grows (one that is narrow there looks stuck on, like a leaf) and drawn out to a tip. What it is painted is the skin's
   * own color there, a little lighter or darker.
   */
  locks(places: readonly Place[], o: LockRow): this {
    const salt = o.salt ?? 1;
    places.forEach(({ p, n, way }, i) => {
      const [r, q, t] = [chance(i, salt), chance(i, salt + 3), chance(i, salt + 7)];
      const l = o.long * (0.7 + 0.6 * r);
      const side = norm(cross(n, way));
      const curl = (o.curl ?? 0.5) * (q - 0.5) * l;
      const lift = o.lift ?? 0;
      const at = (k: number, up: number, aside: number): V3 =>
        add(add(add(p, way, k * l), n, up), side, aside * curl);
      const own = typeof o.paint === 'number' ? o.paint : o.paint(p, n);
      const ink = tone(own, t < 0.5 ? 0x000000 : 0xffffff, 0.06 * Math.abs(t - 0.5));
      this.wisp(
        [at(-0.12, -0.3 * o.w, 0), at(0.35, lift, 0.2), at(0.7, lift * 0.8, 0.65), at(1, lift * 0.25, 1.1)],
        o.w * (0.8 + 0.4 * q),
        o.light ? norm(lerp3(n, o.light, 0.6)) : n,
        ink,
        o.tip ? o.tip(ink) : ink,
        o.both,
        o.shape ?? TUFT,
      );
    });
    return this;
  }

  /**
   * Long hair hanging from a line of places: one sheet, solid where it grows, its hem in a few broad tufts that lean the way the
   * line runs, no two of a length. `drop` is how far and which way each place's hair falls; it takes its light from `lit`, the
   * same all over.
   */
  fringe(
    roots: readonly V3[],
    drop: (u: number) => V3,
    o: {
      tufts: number;
      lit: V3;
      paint: number;
      tip?: number;
      ragged?: number;
      salt?: number;
      swell?: number;
      /** How much of its length hangs in one sheet before it parts into tufts (0.42 unless said). */
      hem?: number;
      /** One face to a tuft, for far off. */
      plain?: boolean;
    },
  ): this {
    const n = o.tufts;
    const lit = norm(o.lit);
    const [salt, ragged, swell] = [o.salt ?? 1, o.ragged ?? 0.5, o.swell ?? 0];
    const tip = o.tip ?? o.paint;
    const back: V3 = [-lit[0], lit[1], lit[2]];
    const two = (a: V3, pa: number, b: V3, pb: number, c: V3, pc: number): void => {
      this.two(a, lit, pa, b, lit, pb, c, lit, pc);
      const g = cross(sub(b, a), sub(c, a));
      // (Its back is the same hair, wound the other way.)
      const away: V3 = dot(g, lit) > 0 ? [-g[0], -g[1], -g[2]] : g;
      const m = norm(add(norm(away), back, 0.8));
      this.two(a, m, pa, b, m, pb, c, m, pc);
    };
    const at = (i: number, k: number): V3 => {
      const u = i / n;
      return add(
        add(along(roots, u), drop(Math.min(1, u)), k),
        lit,
        swell * Math.sin(Math.PI * Math.min(1, k)),
      );
    };
    const hem = o.hem ?? 0.42;
    // No two tufts are as wide as each other: a row of even ones is bunting.
    const knot = (i: number): number => (i <= 0 || i >= n ? i : i + 0.44 * (chance(i, salt + 9) - 0.5));
    for (let i = 0; i < n; i++) {
      const [r, q] = [chance(i, salt), chance(i, salt + 5)];
      const [i0, i1] = [knot(i), knot(i + 1)];
      const on = (k: number): number => i0 + (i1 - i0) * k;
      const [a, b] = [at(i0, 0), at(i1, 0)];
      const [d, c] = [at(i0, hem), at(i1, hem)];
      two(a, o.paint, b, o.paint, c, o.paint);
      two(a, o.paint, c, o.paint, d, o.paint);
      // A tuft from this place to the next, hooked over the way the line runs.
      const t = at(on(0.72 + 0.4 * q), 1 + ragged * (r - 0.4));
      if (o.plain) {
        two(d, o.paint, c, o.paint, t, tip);
        continue;
      }
      const [e, f] = [at(on(0.3), hem + 0.55 * (1 - hem)), at(on(0.98), hem + 0.52 * (1 - hem))];
      two(d, o.paint, c, o.paint, f, o.paint);
      two(d, o.paint, f, o.paint, e, o.paint);
      two(e, o.paint, f, o.paint, t, tip);
    }
    return this;
  }

  /** A stroke along a line: a strip `shape` wide along it (shares of `w`) and drawn out to a tip, lit as what it lies on. */
  wisp(
    line: readonly V3[],
    w: number,
    out: V3,
    paint: number,
    tip = paint,
    both = false,
    shape: readonly number[] = STROKE,
  ): this {
    const n = shape.length;
    const o = norm(out);
    const at = (u: number): V3 => along(line, u);
    const row = (i: number): [V3, V3] => {
      const u = i / n;
      const p = at(u);
      const run = norm(sub(at(Math.min(1, u + 0.05)), at(Math.max(0, u - 0.05))));
      const side = norm(cross(run, o));
      const k = w * (shape[i] ?? 0);
      return [add(p, side, k), add(p, side, -k)];
    };
    const back: V3 = [-o[0], -o[1], -o[2]];
    for (let i = 0; i < n; i++) {
      const [[a, b], [d, c]] = [row(i), row(i + 1)];
      const [p, q] = [i ? tip : paint, i >= n - 2 ? tip : paint];
      if (i === n - 1) {
        const t = at(1);
        this.two(a, o, p, b, o, p, t, o, tip);
        if (both) this.two(a, back, p, b, back, p, t, back, tip);
        continue;
      }
      this.two(a, o, p, b, o, p, c, o, q);
      this.two(a, o, p, c, o, q, d, o, q);
      if (both) {
        this.two(a, back, p, b, back, p, c, back, q);
        this.two(a, back, p, c, back, q, d, back, q);
      }
    }
    return this;
  }
}
