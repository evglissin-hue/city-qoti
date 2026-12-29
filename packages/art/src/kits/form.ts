// The forms of the farm's beasts, made as a sculptor makes them: masses (eggs and limbs) pressed into one another
// until they are one skin. A form is a field, how far any point is from that skin; a part's mesh is thrown over it by
// rays from the part's own spine (`cast`), as many as its make can afford, so the far make is the near one in fewer
// strokes and not another animal.
//
// Two things follow from having the field and not only the mesh. Where two parts meet (a neck and a chest, a thigh
// and a flank) both take their light from the field of the whole beast, so no line shows where the one ends; and a
// hollow knows that it is one, and is painted cooler.
//
// A skin is some hundreds of rays felt out through a field of thirty masses and more, and that is most of what a beast
// costs to make. So a field knows where it is far off (`Ball`), and is not asked where it could not matter; and a skin is
// thrown a ring at a time (`casting`), for whoever makes a beast in their spare moments (making.ts).
import type { V3 } from '../geometry';
import { finish, type Steps } from '../making';
import { add, dot, norm, sub, type Corner, type Hide, type Mark, type Paint } from './coat';

/** How far a point is from a skin: under nought inside it. */
export interface Field {
  (x: number, y: number, z: number): number;
  ball?: Ball;
}

/**
 * Where a field is sure to be far away: at a point `r + s * d` from the middle or farther, it is `d` or more. (A bound and
 * never a guess: what is left out by it would have changed nothing, so a skin is the same to the last digit.)
 */
export interface Ball {
  x: number;
  y: number;
  z: number;
  r: number;
  s: number;
  /** It has a twin on the other side: read it with the point on its own side. */
  twin: boolean;
}

/** A field with what is known of where it lies. */
const known = (f: Field, ball: Ball | undefined): Field => {
  if (ball) f.ball = ball;
  return f;
};

/** Whether a field is sure to be `d` or more at a point. */
function beyond(b: Ball | undefined, x: number, y: number, z: number, d: number): boolean {
  if (!b) return false;
  const dx = (b.twin && x < 0 ? -x : x) - b.x;
  const dy = y - b.y;
  const dz = z - b.z;
  const far = b.r + b.s * (d > 0 ? d : 0);
  return dx * dx + dy * dy + dz * dz > far * far;
}

/** One mass of a form: its own field, how softly it runs into what is there already (tiles), and whether it is cut out. */
export interface Mass {
  d: Field;
  k: number;
  cut?: boolean;
}

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

/** An egg: its middle and half sizes, tipped by `lean` (rad about x, + the front end down) and turned by `turn` (about y, + the front out to +x). */
export function egg(c: V3, r: V3, k = 0.03, lean = 0, turn = 0): Mass {
  const [cx, cy, cz] = c;
  const [ix, iy, iz] = [1 / r[0], 1 / r[1], 1 / r[2]];
  const [cl, sl, ct, st] = [Math.cos(lean), Math.sin(lean), Math.cos(turn), Math.sin(turn)];
  const [least, most] = [Math.min(r[0], r[1], r[2]), Math.max(r[0], r[1], r[2])];
  const d: Field = (x, y, z) => {
    const dx = x - cx;
    const dy = y - cy;
    const dz = z - cz;
    const qx = dx * ct - dz * st;
    const z1 = dx * st + dz * ct;
    const qy = dy * cl + z1 * sl;
    const qz = -dy * sl + z1 * cl;
    const a = qx * ix;
    const b = qy * iy;
    const e = qz * iz;
    const k0 = Math.sqrt(a * a + b * b + e * e);
    const a2 = a * ix;
    const b2 = b * iy;
    const e2 = e * iz;
    const k1 = Math.sqrt(a2 * a2 + b2 * b2 + e2 * e2);
    // (Never deeper than its least half size, or a ray across it from its middle would step through its side.)
    return k1 < 1e-9 ? -least : Math.max(-least, (k0 * (k0 - 1)) / k1);
  };
  // (What it says of a distance falls short of the truth by no more than its least half size over its most.)
  return { k, d: known(d, { x: cx, y: cy, z: cz, r: most, s: most / least, twin: false }) };
}

/** A limb from one point to another, a radius at each end; `flat` is its thickness to the side over its depth. */
export function limb(a: V3, b: V3, ra: number, rb: number, k = 0.02, flat = 1): Mass {
  const f = 1 / flat;
  const [ax, ay, az] = [a[0], a[1], a[2]];
  const [bx, by, bz] = [(b[0] - ax) * f, b[1] - ay, b[2] - az];
  const l2 = bx * bx + by * by + bz * bz;
  const least = Math.min(1, flat);
  const d: Field = (x, y, z) => {
    const px = (x - ax) * f;
    const py = y - ay;
    const pz = z - az;
    const t = clamp((px * bx + py * by + pz * bz) / l2, 0, 1);
    const dx = px - bx * t;
    const dy = py - by * t;
    const dz = pz - bz * t;
    return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t)) * least;
  };
  const [wide, reach] = [Math.max(1, flat), Math.sqrt(l2) / 2 + Math.max(ra, rb)];
  const mid = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2 };
  return { k, d: known(d, { ...mid, r: reach * wide, s: wide / least, twin: false }) };
}

/** A mass and its twin on the other side. */
export const both = (m: Mass): Mass => ({
  ...m,
  d: known((x, y, z) => m.d(x < 0 ? -x : x, y, z), m.d.ball && { ...m.d.ball, twin: true }),
});
/** A mass taken out of the form. */
export const carve = (m: Mass): Mass => ({ ...m, cut: true });

/** A ball round all of them, whose field is no deeper than theirs pressed together with these softnesses. */
function ballRound(masses: readonly Mass[]): Ball | undefined {
  const own = masses.filter((m) => !m.cut);
  if (own.some((m) => !m.d.ball)) return undefined;
  const balls = own.map((m) => m.d.ball!);
  const middle = (k: 'x' | 'y' | 'z'): number => {
    const all = balls.map((b) => (k === 'x' && b.twin ? 0 : b[k]));
    return (Math.min(...all) + Math.max(...all)) / 2;
  };
  const at = { x: middle('x'), y: middle('y'), z: middle('z') };
  const s = Math.max(...balls.map((b) => b.s));
  const r = Math.max(
    ...balls.map((b) => {
      const far = (x: number): number => Math.hypot(x - at.x, b.y - at.y, b.z - at.z) + b.r;
      return b.twin ? Math.max(far(b.x), far(-b.x)) : far(b.x);
    }),
  );
  // (Where two run into each other the form swells, by a quarter of the softness at most.)
  return { ...at, r: r + s * own.reduce((sum, m) => sum + m.k / 4, 0), s, twin: false };
}

/** The field of masses pressed together in their order. */
export function form(masses: readonly Mass[]): Field {
  const ds = masses.map((m) => m.d);
  const ks = masses.map((m) => m.k);
  const cuts = masses.map((m) => !!m.cut);
  const balls = ds.map((d) => d.ball);
  const all: Field = (x, y, z) => {
    let d = ds[0]!(x, y, z);
    for (let i = 1; i < ds.length; i++) {
      const k = ks[i]!;
      // Too far off to have a say in it.
      if (beyond(balls[i], x, y, z, cuts[i] ? k - d : d + k)) continue;
      let e = ds[i]!(x, y, z);
      if (cuts[i]) {
        e = -e;
        const h = k - Math.abs(d - e);
        d = (d > e ? d : e) + (h > 0 ? (h * h) / (4 * k) : 0);
      } else {
        const h = k - Math.abs(d - e);
        d = (d < e ? d : e) - (h > 0 ? (h * h) / (4 * k) : 0);
      }
    }
    return d;
  };
  return known(all, ballRound(masses));
}

/** The nearer of two fields, neither running into the other. */
export function nearer(a: Field, b: Field): Field {
  return (x, y, z) => {
    const d = a(x, y, z);
    if (beyond(b.ball, x, y, z, d)) return d;
    const e = b(x, y, z);
    return d < e ? d : e;
  };
}

/** A field made at `from`, set at `to`, `k` times as large. */
export function moved(f: Field, k: number, from: V3, to: V3): Field {
  const [ox, oy, oz] = [from[0] - to[0] / k, from[1] - to[1] / k, from[2] - to[2] / k];
  const b = f.ball;
  return known(
    (x, y, z) => f(x / k + ox, y / k + oy, z / k + oz) * k,
    // (A twin is the other side of the middle, which only stays where it is if the middle does.)
    b && (!b.twin || ox === 0)
      ? { ...b, x: (b.x - ox) * k, y: (b.y - oy) * k, z: (b.z - oz) * k, r: b.r * k }
      : undefined,
  );
}

/** A field that hangs at `at`, turned about x by the angle whose cosine and sine these are (a bone's frame in the body's). */
export function hung(f: Field, at: V3, c: number, n: number): Field {
  const [px, py, pz] = at;
  const b = f.ball;
  return known(
    (x, y, z) => f(x - px, (y - py) * c - (z - pz) * n, (y - py) * n + (z - pz) * c),
    b && (!b.twin || px === 0)
      ? { ...b, x: b.x + px, y: py + b.y * c + b.z * n, z: pz - b.y * n + b.z * c }
      : undefined,
  );
}

/** The other way about: a field of the body's read from the frame of a bone that hangs there, the same on both sides of the bone. */
export function fromBone(f: Field, at: V3, c: number, n: number): Field {
  const [px, py, pz] = at;
  const b = f.ball;
  const [by, bz] = b ? [b.y - py, b.z - pz] : [0, 0];
  return known(
    (x, y, z) => f(px + (x < 0 ? -x : x), py + y * c + z * n, pz - y * n + z * c),
    b && (!b.twin || px >= 0)
      ? { ...b, x: b.x - px, y: by * c - bz * n, z: by * n + bz * c, twin: true }
      : undefined,
  );
}

const hash = (x: number, y: number, z: number, k: number): number => {
  let h =
    (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(k, 2654435)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Wool over a form: puffs pressed together, `size` across and standing up to `deep` off it, with soft creases between them. */
export function woolly(f: Field, size: number, deep: number, seed = 1): Field {
  const wool: Field = (x, y, z) => {
    const d = f(x, y, z);
    // (Only at the skin does it matter what the wool does.)
    if (d > deep * 4 || d < -deep * 4) return d;
    const qx = x / size;
    const qy = y / size;
    const qz = z / size;
    const ix = Math.floor(qx);
    const iy = Math.floor(qy);
    const iz = Math.floor(qz);
    let near = 9;
    for (let a = ix - 1; a <= ix + 1; a++)
      for (let b = iy - 1; b <= iy + 1; b++)
        for (let c = iz - 1; c <= iz + 1; c++) {
          const dx = a + 0.15 + 0.7 * hash(a, b, c, seed) - qx;
          const dy = b + 0.15 + 0.7 * hash(a, b, c, seed + 1) - qy;
          const dz = c + 0.15 + 0.7 * hash(a, b, c, seed + 2) - qz;
          const e = dx * dx + dy * dy + dz * dz;
          if (e < near) near = e;
        }
    return d - deep * (0.62 - 1.5 * Math.min(near, 0.75));
  };
  const b = f.ball;
  return known(wool, b && { ...b, r: b.r + b.s * 0.62 * deep });
}

const E = 0.0016;
/** The way out of a skin at a point. */
export function facing(f: Field, p: Readonly<V3>): V3 {
  const x = p[0];
  const y = p[1];
  const z = p[2];
  const a = f(x + E, y - E, z - E);
  const b = f(x - E, y - E, z + E);
  const c = f(x - E, y + E, z - E);
  const d = f(x + E, y + E, z + E);
  return norm([a - b - c + d, -a - b + c + d, -a + b - c + d]);
}

/** How far off a skin its hollows are felt for (tiles), and how much each says. */
const FELT = [0.014, 0.045, 0.1] as const;
const SAYS = [0.34, 0.4, 0.26] as const;
/** How deep in a hollow a point of a skin lies, 0 in the open to 1. */
export function hollow(f: Field, p: Readonly<V3>, n: Readonly<V3>): number {
  let s = 0;
  for (let i = 0; i < 3; i++) {
    const d = FELT[i]!;
    s += SAYS[i]! * clamp(1 - f(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d) / d, 0, 1);
  }
  return s;
}

/** How far a ray from inside a form goes before it is out of it. */
function reach(f: Field, o: V3, d: V3, most: number): number {
  let t = 0;
  for (let i = 0; i < 64; i++) {
    const v = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
    if (v > -1.5e-4) break;
    t += Math.max(3e-4, -v * 0.88);
    if (t > most) return most;
  }
  return t;
}

/** The point of a skin a ray from inside it comes out at, `lift` off it, and the way out there: where a strap or a nostril goes. */
export function touch(f: Field, from: V3, way: V3, lift = 0, light: Field = f): [V3, V3] {
  const d = norm(way);
  const p = add(from, d, reach(f, from, d, 1));
  const n = facing(light, p);
  return [add(p, n, lift), n];
}

/** One ring of rays: from a point of the spine, square to it or leaning along it by `tip` (rad; a quarter turn is the end of a form). */
export interface Stop {
  at: V3;
  /** The way slice 0 goes, in the plane of the spine (y, z), and the way the spine runs. */
  up: [number, number];
  tip: number;
}

const HALF_PI = Math.PI / 2;

/**
 * The rays' starts along a spine in the middle plane. The ends are closed by fans: `back` and `front` say how far each
 * extra ring leans out past the first and the last point (rad, up to a quarter turn, which is the pole).
 */
export function spine(path: readonly V3[], back: readonly number[], front: readonly number[]): Stop[] {
  const n = path.length;
  const ups = path.map((_, i): [number, number] => {
    const t = sub(path[Math.min(n - 1, i + 1)]!, path[Math.max(0, i - 1)]!);
    const l = Math.hypot(t[1], t[2]) || 1;
    return [t[2] / l, -t[1] / l];
  });
  const out: Stop[] = [];
  for (const a of [...back].sort((p, q) => q - p)) out.push({ at: path[0]!, up: ups[0]!, tip: -a });
  path.forEach((at, i) => out.push({ at, up: ups[i]!, tip: 0 }));
  for (const a of [...front].sort((p, q) => p - q)) out.push({ at: path[n - 1]!, up: ups[n - 1]!, tip: a });
  return out;
}

/** A skin as it comes off a form: rings of corners, a pole being one corner. */
export type Skin = Corner[][];

export interface CastOptions {
  /** Slices round it, slice 0 at the top; `turn` turns them (in slices). */
  seg: number;
  turn?: number;
  /** What the light falls on (the whole beast), where that is more than this part. */
  light?: Field;
  /** How dark its hollows are painted (1 as they come, 0 not at all). */
  shade?: number;
  /** Moves a point once it is on the skin, along the way out: wool's lumps, a wrinkle. Tiles. */
  lump?: (p: V3, n: V3) => number;
  /** The side the spine stands on (tiles, a leg's), for a form that is not in the middle. */
  x?: number;
}

/** Throws a skin over a form from its spine. */
export const cast = (f: Field, stops: readonly Stop[], o: CastOptions): Skin => finish(casting(f, stops, o));

/** The same, a ring at a time. */
export function* casting(f: Field, stops: readonly Stop[], o: CastOptions): Steps<Skin> {
  const light = o.light ?? f;
  const x = o.x ?? 0;
  const deep = o.shade ?? 1;
  const skin: Skin = [];
  for (const s of stops) {
    if (skin.length) yield;
    const pole = Math.abs(Math.abs(s.tip) - HALF_PI) < 1e-3;
    const [uy, uz] = s.up;
    const [ct, st] = [Math.cos(s.tip), Math.sin(s.tip)];
    const row: Corner[] = [];
    for (let j = 0; j < (pole ? 1 : o.seg); j++) {
      const a = ((j + (o.turn ?? 0)) / o.seg) * Math.PI * 2;
      const ca = Math.cos(a) * ct;
      const sa = Math.sin(a) * ct;
      // (The spine runs square to `up`: (uy, uz) turned back a quarter.)
      const d: V3 = [sa, uy * ca - uz * st, uz * ca + uy * st];
      const from: V3 = [s.at[0] + x, s.at[1], s.at[2]];
      let p = add(from, d, reach(f, from, d, 1));
      const n = facing(light, p);
      if (o.lump) p = add(p, n, o.lump(p, n));
      row.push({ p, n, s: deep ? clamp(hollow(light, p, n) * deep, 0, 1) : 0 });
    }
    skin.push(row);
  }
  return skin;
}

/**
 * Lays a skin on a part, its markings cut into it; `skip` leaves out a face whose every corner it is true of, and
 * `dress` may change the coat before each face, by a corner of it.
 */
export function lay(
  h: Hide,
  skin: Skin,
  paint: Paint,
  marks?: readonly Mark[],
  skip?: (p: V3) => boolean,
  dress?: (p: V3) => void,
): void {
  const tri = (a: Corner, b: Corner, c: Corner): void => {
    if (skip && skip(a.p) && skip(b.p) && skip(c.p)) return;
    dress?.(a.p);
    h.facet(a, b, c, paint, marks);
  };
  for (let i = 0; i < skin.length - 1; i++) {
    const [r, q] = [skin[i]!, skin[i + 1]!];
    const seg = Math.max(r.length, q.length);
    for (let j = 0; j < seg; j++) {
      const j1 = (j + 1) % seg;
      if (r.length === 1) tri(r[0]!, q[j1]!, q[j]!);
      else if (q.length === 1) tri(r[j]!, r[j1]!, q[0]!);
      else {
        // Along the shorter diagonal, so a skin that turns folds the way cloth would.
        const [a, b, c, d] = [r[j]!, r[j1]!, q[j1]!, q[j]!];
        const ac = sub(a.p, c.p);
        const bd = sub(b.p, d.p);
        if (dot(ac, ac) <= dot(bd, bd)) {
          tri(a, b, c);
          tri(a, c, d);
        } else {
          tri(a, b, d);
          tri(b, c, d);
        }
      }
    }
  }
}

/** The same a few bands at a time (one, where markings are cut: a face with a map on it is ten times the work of a plain one). */
export function* laying(...[h, skin, ...rest]: Parameters<typeof lay>): Steps<void> {
  const most = rest[1]?.length ? 24 : 160;
  let faces = 0;
  for (let i = 0; i < skin.length - 1; i++) {
    if (faces > most) {
      faces = 0;
      yield;
    }
    lay(h, [skin[i]!, skin[i + 1]!], ...rest);
    faces += skin[i]!.length + skin[i + 1]!.length;
  }
}

/** A band of a skin's markings with a soft edge: the skin is cut `soft` either side of it, and `paint` turns between. */
export function softly(at: (p: V3, n: V3) => number, soft: number, paint: Paint): Mark[] {
  return [
    { at: (p, n) => at(p, n) + soft, paint },
    { at: (p, n) => at(p, n) - soft, paint },
  ];
}

const kept = new Map<string, unknown>();
/** What is worked out once and painted many times (a breed's coat goes on the same skin as the next one's). */
export function once<T>(key: string, make: () => T): T {
  let v = kept.get(key) as T | undefined;
  if (v === undefined) kept.set(key, (v = make()));
  return v;
}
