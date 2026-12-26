// The forms of the farm's beasts, made as a sculptor makes them: masses (eggs and limbs) pressed into one another
// until they are one skin. A form is a field, how far any point is from that skin; a part's mesh is thrown over it by
// rays from the part's own spine (`cast`), as many as its make can afford, so the far make is the near one in fewer
// strokes and not another animal.
//
// Two things follow from having the field and not only the mesh. Where two parts meet (a neck and a chest, a thigh
// and a flank) both take their light from the field of the whole beast, so no line shows where the one ends; and a
// hollow knows that it is one, and is painted cooler.
import type { V3 } from '../geometry';
import { add, dot, norm, sub, type Corner, type Hide, type Mark, type Paint } from './coat';

/** How far a point is from a skin: under nought inside it. */
export type Field = (x: number, y: number, z: number) => number;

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
  const least = Math.min(r[0], r[1], r[2]);
  return {
    k,
    d: (x, y, z) => {
      const dx = x - cx;
      const dy = y - cy;
      const dz = z - cz;
      const qx = dx * ct - dz * st;
      const z1 = dx * st + dz * ct;
      const qy = dy * cl + z1 * sl;
      const qz = -dy * sl + z1 * cl;
      const [a, b, e] = [qx * ix, qy * iy, qz * iz];
      const k0 = Math.sqrt(a * a + b * b + e * e);
      const [a2, b2, e2] = [a * ix, b * iy, e * iz];
      const k1 = Math.sqrt(a2 * a2 + b2 * b2 + e2 * e2);
      // (Never deeper than its least half size, or a ray across it from its middle would step through its side.)
      return k1 < 1e-9 ? -least : Math.max(-least, (k0 * (k0 - 1)) / k1);
    },
  };
}

/** A limb from one point to another, a radius at each end; `flat` is its thickness to the side over its depth. */
export function limb(a: V3, b: V3, ra: number, rb: number, k = 0.02, flat = 1): Mass {
  const f = 1 / flat;
  const [ax, ay, az] = [a[0], a[1], a[2]];
  const [bx, by, bz] = [(b[0] - ax) * f, b[1] - ay, b[2] - az];
  const l2 = bx * bx + by * by + bz * bz;
  const least = Math.min(1, flat);
  return {
    k,
    d: (x, y, z) => {
      const px = (x - ax) * f;
      const py = y - ay;
      const pz = z - az;
      const t = clamp((px * bx + py * by + pz * bz) / l2, 0, 1);
      const [dx, dy, dz] = [px - bx * t, py - by * t, pz - bz * t];
      return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t)) * least;
    },
  };
}

/** A mass and its twin on the other side. */
export const both = (m: Mass): Mass => ({ ...m, d: (x, y, z) => m.d(x < 0 ? -x : x, y, z) });
/** A mass taken out of the form. */
export const carve = (m: Mass): Mass => ({ ...m, cut: true });

/** The field of masses pressed together in their order. */
export function form(masses: readonly Mass[]): Field {
  const ds = masses.map((m) => m.d);
  const ks = masses.map((m) => m.k);
  const cuts = masses.map((m) => !!m.cut);
  return (x, y, z) => {
    let d = ds[0]!(x, y, z);
    for (let i = 1; i < ds.length; i++) {
      const k = ks[i]!;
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
}

const hash = (x: number, y: number, z: number, k: number): number => {
  let h =
    (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(k, 2654435)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Wool over a form: puffs pressed together, `size` across and standing up to `deep` off it, with soft creases between them. */
export function woolly(f: Field, size: number, deep: number, seed = 1): Field {
  return (x, y, z) => {
    const d = f(x, y, z);
    // (Only at the skin does it matter what the wool does.)
    if (d > deep * 4 || d < -deep * 4) return d;
    const [qx, qy, qz] = [x / size, y / size, z / size];
    const [ix, iy, iz] = [Math.floor(qx), Math.floor(qy), Math.floor(qz)];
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
}

const E = 0.0016;
/** The way out of a skin at a point. */
export function facing(f: Field, p: Readonly<V3>): V3 {
  const [x, y, z] = p;
  const a = f(x + E, y - E, z - E);
  const b = f(x - E, y - E, z + E);
  const c = f(x - E, y + E, z - E);
  const d = f(x + E, y + E, z + E);
  return norm([a - b - c + d, -a - b + c + d, -a + b - c + d]);
}

/** How deep in a hollow a point of a skin lies, 0 in the open to 1. */
export function hollow(f: Field, p: Readonly<V3>, n: Readonly<V3>): number {
  let s = 0;
  for (const [d, w] of [
    [0.014, 0.34],
    [0.045, 0.4],
    [0.1, 0.26],
  ] as const)
    s += w * clamp(1 - f(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d) / d, 0, 1);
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
export function cast(f: Field, stops: readonly Stop[], o: CastOptions): Skin {
  const light = o.light ?? f;
  const x = o.x ?? 0;
  const deep = o.shade ?? 1;
  return stops.map((s) => {
    const pole = Math.abs(Math.abs(s.tip) - HALF_PI) < 1e-3;
    const [uy, uz] = s.up;
    const [ct, st] = [Math.cos(s.tip), Math.sin(s.tip)];
    const row: Corner[] = [];
    for (let j = 0; j < (pole ? 1 : o.seg); j++) {
      const a = ((j + (o.turn ?? 0)) / o.seg) * Math.PI * 2;
      const [ca, sa] = [Math.cos(a) * ct, Math.sin(a) * ct];
      // (The spine runs square to `up`: (uy, uz) turned back a quarter.)
      const d: V3 = [sa, uy * ca - uz * st, uz * ca + uy * st];
      const from: V3 = [s.at[0] + x, s.at[1], s.at[2]];
      let p = add(from, d, reach(f, from, d, 1));
      const n = facing(light, p);
      if (o.lump) p = add(p, n, o.lump(p, n));
      row.push({ p, n, s: deep ? clamp(hollow(light, p, n) * deep, 0, 1) : 0 });
    }
    return row;
  });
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
