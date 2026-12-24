// What the joiner, the mason and the smith have on their benches: the handful of shapes every made
// thing out of doors is put together from. A turned piece, a bent iron, a sawn bar with its edges worn
// round, a laid stone, a cloth that hangs. Each is a little more than the primitive it stands in for (a
// cylinder, a beam, a box, a panel) in the one way that shows from two tiles off: an edge the light
// catches, a bow, a lean, an end with its grain in it.
//
// These draw at whatever level they are called for. Call them from the near half of
// `ShapeBuilder.levels`; the far half is `decorFar.ts`'s.
import { ShapeUtils, Vector2 } from 'three';
import { mixHex, type ShapeBuilder, type V3 } from '../geometry';

const TAU = Math.PI * 2;

/** What a worn edge goes toward: the light, a little warm. */
export const WORN = 0xfff1d8;
/** What a shaded side or a gap goes toward: the pen's own plum, never black. */
export const SHADED = 0x3a2a3c;

export function unit(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** The point `t` of the way from a to b. */
export function along(a: V3, b: V3, t: number): V3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** `p` moved by `k` along `n`. */
export function off(p: V3, n: V3, k: number): V3 {
  return [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];
}

/** A color a share of the way to the light (a worn edge) or, below 0, into the shade. */
export function tone(hex: number, k: number): number {
  return k >= 0 ? mixHex(hex, WORN, k) : mixHex(hex, SHADED, -k);
}

// --- Turned -------------------------------------------------------------------------------------

/** A point of a turned profile: its radius, its height and its color. */
export type Turn = readonly [r: number, y: number, hex: number];

export interface LatheOptions {
  /** The axis (the origin's by default). */
  x?: number;
  z?: number;
  /** The first side's angle. */
  turn?: number;
  /** Flat sides with an edge between them (a square foot, a four-sided roof), not a round one. */
  flat?: boolean;
  /** How far the axis leans, in tiles a tile of height, along x and z. */
  lean?: readonly [number, number];
}

/**
 * A turned piece: `points` from its foot to its last point swept round `sides` sides, the color
 * running from point to point. Going up is an outside, going down again an inside, a level run a floor
 * or a rim. A point of radius 0 closes it.
 */
export function lathe(s: ShapeBuilder, points: readonly Turn[], sides: number, o: LatheOptions = {}): void {
  const { x = 0, z = 0, turn = 0, flat = false, lean } = o;
  const [lx, lz] = lean ?? [0, 0];
  const angle = (j: number): number => turn + (j / sides) * TAU;
  const at = (j: number, r: number, y: number): V3 => [
    x + lx * y + Math.cos(angle(j)) * r,
    y,
    z + lz * y + Math.sin(angle(j)) * r,
  ];
  for (let k = 0; k + 1 < points.length; k++) {
    const [r0, y0, h0] = points[k]!;
    const [r1, y1, h1] = points[k + 1]!;
    if (r0 <= 0 && r1 <= 0) continue;
    const out = y1 - y0;
    const up = r0 - r1;
    const facing = (a: number): V3 => unit([Math.cos(a) * out, up, Math.sin(a) * out]);
    for (let j = 0; j < sides; j++) {
      const mid = facing((angle(j) + angle(j + 1)) / 2);
      const na = flat ? mid : facing(angle(j));
      const nb = flat ? mid : facing(angle(j + 1));
      const a0 = at(j, r0, y0);
      const b0 = at((j + 1) % sides, r0, y0);
      const a1 = at(j, r1, y1);
      const b1 = at((j + 1) % sides, r1, y1);
      if (r0 > 0) s.triNv(a0, b0, r1 > 0 ? b1 : a1, na, nb, r1 > 0 ? nb : mid, h0, h0, h1, mid);
      if (r1 > 0) s.triNv(a0, b1, a1, r0 > 0 ? na : mid, nb, na, h0, h1, h1, mid);
    }
  }
}

/**
 * A round thing lying in a heap (an apple, a cabbage, a beet) about (x, y, z): `r` across, `k` as high,
 * smooth, its crown in `top`. 5 triangles a side, 3 `buried` to its middle among the others.
 */
export function globe(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  k: number,
  hex: number,
  top: number,
  sides = 6,
  buried = false,
): void {
  const h = r * k;
  lathe(
    s,
    [
      ...(buried ? [] : [[r * 0.6, y - h * 0.72, tone(hex, -0.16)] as const]),
      [r, y + h * 0.08, hex],
      [r * 0.6, y + h * 0.8, mixHex(hex, top, 0.6)],
      [0, y + h * 0.98, top],
    ],
    sides,
    { x, z, turn: x * 37 + z * 53 },
  );
}

// --- Bent ---------------------------------------------------------------------------------------

export interface RodOptions {
  /** Sides of its section (4 reads as square iron, 5 and up as round). */
  sides?: number;
  /** The radius at its far end, as a share of the near end's. */
  taper?: number;
  /** The color at its far end. */
  tip?: number;
  /** Close its ends (left open by default: an end usually runs into something). */
  caps?: boolean;
}

/**
 * A rod through `path`: a smith's scroll, a crook, a handle, a rope. The section is carried along the
 * path without twisting and mitred at each bend, and shades round.
 */
export function rod(s: ShapeBuilder, path: readonly V3[], r: number, hex: number, o: RodOptions = {}): void {
  const { sides = 4, taper = 1, tip = hex, caps = false } = o;
  const n = path.length;
  if (n < 2 || s.silent) return;
  const dirs: V3[] = [];
  for (let i = 0; i + 1 < n; i++) {
    const [a, b] = [path[i]!, path[i + 1]!];
    dirs.push(unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]));
  }
  // The first section's axes, then each carried to the next bend's plane.
  const d0 = dirs[0]!;
  let u = unit(cross(d0, Math.abs(d0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const rings: { p: V3; u: V3; v: V3; r: number; hex: number }[] = [];
  for (let i = 0; i < n; i++) {
    const d = i === 0 ? d0 : i === n - 1 ? dirs[n - 2]! : unit(off(dirs[i - 1]!, dirs[i]!, 1));
    // Take out of the carried axis whatever runs along the path here.
    const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
    u = unit(off(u, d, -k));
    const t = i / (n - 1);
    rings.push({
      p: path[i]!,
      u,
      v: cross(d, u),
      r: r * (1 + (taper - 1) * t),
      hex: tip === hex ? hex : mixHex(hex, tip, t),
    });
  }
  const dir = (q: (typeof rings)[number], j: number): V3 => {
    const a = ((j + 0.5) / sides) * TAU;
    const [c, w] = [Math.cos(a), Math.sin(a)];
    return [q.u[0] * c + q.v[0] * w, q.u[1] * c + q.v[1] * w, q.u[2] * c + q.v[2] * w];
  };
  for (let i = 0; i + 1 < n; i++) {
    const [p, q] = [rings[i]!, rings[i + 1]!];
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const [n0, n1, m0, m1] = [dir(p, j), dir(p, k), dir(q, j), dir(q, k)];
      const [a, b] = [off(p.p, n0, p.r), off(p.p, n1, p.r)];
      const [c, d] = [off(q.p, m1, q.r), off(q.p, m0, q.r)];
      s.triNv(a, b, c, n0, n1, m1, p.hex, p.hex, q.hex);
      if (q.r > 0) s.triNv(a, c, d, n0, m1, m0, p.hex, q.hex, q.hex);
    }
  }
  if (!caps) return;
  for (const [q, d, sign] of [
    [rings[0]!, dirs[0]!, -1],
    [rings[n - 1]!, dirs[n - 2]!, 1],
  ] as const) {
    if (q.r <= 0) continue;
    const face: V3 = [d[0] * sign, d[1] * sign, d[2] * sign];
    for (let j = 1; j + 1 < sides; j++)
      s.triN(off(q.p, dir(q, 0), q.r), off(q.p, dir(q, j), q.r), off(q.p, dir(q, j + 1), q.r), face, q.hex);
  }
}

/** Points along a curl: from `from` round to `to` (radians, 0 toward `u`), the radius going r0 to r1. */
export function curl(
  c: V3,
  u: V3,
  v: V3,
  r0: number,
  r1: number,
  from: number,
  to: number,
  steps: number,
): V3[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const a = from + (to - from) * t;
    const r = r0 + (r1 - r0) * t;
    return off(off(c, u, Math.cos(a) * r), v, Math.sin(a) * r);
  });
}

/** Points along something that hangs from a to b: a rope, a chain, a net's hem. `sag` in tiles. */
export function hang(a: V3, b: V3, sag: number, steps: number): V3[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const p = along(a, b, t);
    p[1] -= sag * 4 * t * (1 - t);
    return p;
  });
}

// --- Sawn ---------------------------------------------------------------------------------------

export interface BarOptions {
  /** Width and height of its section (height along `up`). */
  w: number;
  h: number;
  /** Which way its height runs (up, unless it stands or says otherwise). */
  up?: V3;
  /** How far its edges are worn round: a share of the shorter side, 0 for square edges. */
  soft?: number;
  /** Which edges are worn: the two on top, or all four. */
  edges?: 'top' | 'all';
  /** How far its middle stands off the straight line, along its height (below 0 it sags). */
  bow?: number;
  /** The section at its far end as a share of the near end's. */
  taper?: number;
  /** The color of its cut ends (the end grain), its body's by default. */
  end?: number;
  /** How much paler a worn edge is than its face, 0 to 1. */
  wear?: number;
  /** Ends that run into something and need no face: 'a', 'b' or 'ab'. */
  open?: '' | 'a' | 'b' | 'ab';
  /** The face underneath is never seen: leave it out. */
  noBase?: boolean;
}

/**
 * A sawn bar from a to b: a plank, a rail, a post, a slat. Its edges are worn round and paler than its
 * faces, its top catches the light, and its ends show their grain. 12 to 28 triangles a straight one.
 */
export function bar(s: ShapeBuilder, a: V3, b: V3, hex: number, o: BarOptions): void {
  if (s.silent) return;
  const { w, h, soft = 0.28, edges = 'top', bow = 0, taper = 1, wear = 0.2, open = '', noBase } = o;
  const f = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const hint: V3 = o.up ?? (Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);
  const side = unit(cross(f, hint));
  const up = cross(side, f);
  const [W, H] = [w / 2, h / 2];
  const c = soft * Math.min(W, H);
  // The section, clockwise from the top's left end, with the shade each face is laid in.
  const ring: [number, number][] = [];
  const shade: number[] = [];
  const top = tone(hex, 0.07);
  const worn = tone(hex, wear);
  if (c <= 0) {
    ring.push([-W, H], [W, H], [W, -H], [-W, -H]);
    shade.push(top, hex, hex, hex);
  } else if (edges === 'top') {
    ring.push([-W + c, H], [W - c, H], [W, H - c], [W, -H], [-W, -H], [-W, H - c]);
    shade.push(top, worn, hex, hex, hex, worn);
  } else {
    ring.push([-W + c, H], [W - c, H], [W, H - c], [W, -H + c]);
    ring.push([W - c, -H], [-W + c, -H], [-W, -H + c], [-W, H - c]);
    shade.push(top, worn, hex, worn, hex, worn, hex, worn);
  }
  const m = ring.length;
  const steps = bow ? 4 : 1;
  const at = (t: number, k: number): V3 => {
    const p = off(along(a, b, t), up, bow * 4 * t * (1 - t));
    const g = 1 + (taper - 1) * t;
    const [x, y] = ring[k]!;
    return off(off(p, side, x * g), up, y * g);
  };
  for (let i = 0; i < steps; i++) {
    const [t0, t1] = [i / steps, (i + 1) / steps];
    for (let k = 0; k < m; k++) {
      const j = (k + 1) % m;
      const [x, y] = [ring[k]![0] + ring[j]![0], ring[k]![1] + ring[j]![1]];
      const flatDown = ring[k]![1] <= -H && ring[j]![1] <= -H;
      if (noBase && flatDown) continue;
      // Straight out of its own edge (not from the middle: a wide flat plank's edges lean the other way).
      const [ex, ey] = [ring[j]![0] - ring[k]![0], ring[j]![1] - ring[k]![1]];
      const outX = -ey;
      const outY = ex;
      const sign = outX * x + outY * y >= 0 ? 1 : -1;
      const n: V3 = [
        side[0] * outX * sign + up[0] * outY * sign,
        side[1] * outX * sign + up[1] * outY * sign,
        side[2] * outX * sign + up[2] * outY * sign,
      ];
      s.quad(at(t0, k), at(t0, j), at(t1, j), at(t1, k), shade[k]!, n);
    }
  }
  const end = o.end ?? hex;
  for (const [t, sign, tag] of [
    [0, -1, 'a'],
    [1, 1, 'b'],
  ] as const) {
    if (open.includes(tag)) continue;
    const n: V3 = [f[0] * sign, f[1] * sign, f[2] * sign];
    for (let k = 1; k + 1 < m; k++) s.tri(at(t, 0), at(t, k), at(t, k + 1), end, n);
  }
}

// --- Cut ----------------------------------------------------------------------------------------

export interface CutOptions {
  /** The color of its cut edge (paler than its face by default). */
  edge?: number;
  /** The color of its back (its face's by default). */
  back?: number;
  /** Leave out the edge: a sheet too thin to have one. */
  noEdge?: boolean;
}

/**
 * A board, or a sheet of iron, cut to an outline: `outline` is in the board's own plane, `[u, v]`
 * measured from `o` along the unit axes `u` and `v`, either way round; `thick` is its thickness, half to
 * each side of the plane.
 */
export function cut(
  s: ShapeBuilder,
  outline: readonly (readonly [number, number])[],
  o: V3,
  u: V3,
  v: V3,
  thick: number,
  hex: number,
  { edge = tone(hex, 0.3), back = hex, noEdge = false }: CutOptions = {},
): void {
  if (s.silent) return;
  const n = cross(u, v);
  const at = (i: number, k: number): V3 => {
    const [a, b] = outline[i % outline.length]!;
    return off(off(off(o, u, a), v, b), n, k * thick * 0.5);
  };
  const away: V3 = [-n[0], -n[1], -n[2]];
  const flat = outline.map(([a, b]) => new Vector2(a, b));
  for (const t of ShapeUtils.triangulateShape(flat, [])) {
    const [a, b, c] = t as [number, number, number];
    s.tri(at(a, 1), at(b, 1), at(c, 1), hex, n);
    s.tri(at(a, -1), at(b, -1), at(c, -1), back, away);
  }
  if (noEdge) return;
  // Which way round it was given says which side of an edge is out.
  const round = ShapeUtils.area(flat) >= 0 ? 1 : -1;
  for (let i = 0; i < outline.length; i++) {
    const [p, q] = [outline[i]!, outline[(i + 1) % outline.length]!];
    const [a, b] = [(q[1] - p[1]) * round, -(q[0] - p[0]) * round];
    const out: V3 = [u[0] * a + v[0] * b, u[1] * a + v[1] * b, u[2] * a + v[2] * b];
    s.quad(at(i, 1), at(i + 1, 1), at(i + 1, -1), at(i, -1), edge, out);
  }
}

// --- Laid ---------------------------------------------------------------------------------------

export interface BlockOptions {
  /** How far its edges are worn round, in tiles. */
  soft?: number;
  /** Turned about its own upright axis, radians. */
  turn?: number;
  /** Its top tipped: how much higher its +x and its +z edges stand. */
  tip?: readonly [number, number];
  /** A hand's unevenness: each corner moves by up to this, in tiles. */
  rough?: number;
  /** How much paler its worn edges are. */
  wear?: number;
  /** It lies on something: no face underneath. */
  noBase?: boolean;
  /** Its top as a share of its foot (a battered stone, a weathered cap). */
  batter?: number;
}

/**
 * A laid stone, or any block with its edges worn round: `c` its middle, `half` half its size. The four
 * upright edges and the four on top are cut off and paler. 30 triangles without a base.
 */
export function block(
  s: ShapeBuilder,
  c: V3,
  half: V3,
  hex: number,
  rnd: () => number,
  o: BlockOptions = {},
): void {
  const { soft = 0.012, turn = 0, tip = [0, 0], rough = 0, wear = 0.12, noBase = true, batter = 1 } = o;
  const b = Math.min(soft, half[0] * 0.7, half[2] * 0.7, half[1] * 0.9);
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  const wob = Array.from({ length: 4 }, (): V3 => [
    (rnd() - 0.5) * 2 * rough,
    (rnd() - 0.5) * 2 * rough,
    (rnd() - 0.5) * 2 * rough,
  ]);
  /** Corner `q` (0 to 3 round the plan), moved in from the full size by `ix` and `iz`, at height `y`. */
  const at = (q: number, ix: number, iz: number, y: number, k: number): V3 => {
    const sx = q === 0 || q === 3 ? -1 : 1;
    const sz = q < 2 ? -1 : 1;
    const x = sx * (half[0] - ix) * k + wob[q]![0];
    const z = sz * (half[2] - iz) * k + wob[q]![2];
    const lift = y > 0 ? wob[q]![1] + (tip[0] * x) / (half[0] * 2) + (tip[1] * z) / (half[2] * 2) : 0;
    return [c[0] + x * ct - z * st, c[1] + y + lift, c[2] + x * st + z * ct];
  };
  const turned = (x: number, y: number, z: number): V3 => [x * ct - z * st, y, x * st + z * ct];
  const [lo, hi] = [-half[1], half[1]];
  const worn = tone(hex, wear);
  const top = tone(hex, wear * 0.55);
  // Round the plan: each side between two corners, and the cut corner after it.
  const sides: readonly { n: V3; cut: readonly [number, number] }[] = [
    { n: turned(0, 0, -1), cut: [b, 0] },
    { n: turned(1, 0, 0), cut: [0, b] },
    { n: turned(0, 0, 1), cut: [b, 0] },
    { n: turned(-1, 0, 0), cut: [0, b] },
  ];
  for (let q = 0; q < 4; q++) {
    const r = (q + 1) % 4;
    const side = sides[q]!;
    const next = sides[r]!;
    const [a0, b0] = [at(q, ...side.cut, lo, 1), at(r, ...side.cut, lo, 1)];
    const [a1, b1] = [at(q, ...side.cut, hi - b, batter), at(r, ...side.cut, hi - b, batter)];
    s.quad(a0, b0, b1, a1, hex, side.n);
    // The edge along the top.
    const [a2, b2] = [at(q, b, b, hi, batter), at(r, b, b, hi, batter)];
    s.quad(a1, b1, b2, a2, worn, [side.n[0], 1, side.n[2]]);
    // The upright edge after this side, and the corner above it.
    const c0 = at(r, ...next.cut, lo, 1);
    const c1 = at(r, ...next.cut, hi - b, batter);
    const cn: V3 = [side.n[0] + next.n[0], 0, side.n[2] + next.n[2]];
    s.quad(b0, c0, c1, b1, worn, cn);
    s.tri(b1, c1, b2, worn, [cn[0], 1, cn[2]]);
  }
  s.quad(
    at(0, b, b, hi, batter),
    at(1, b, b, hi, batter),
    at(2, b, b, hi, batter),
    at(3, b, b, hi, batter),
    top,
    [0, 1, 0],
  );
  if (!noBase)
    s.quad(at(0, b, b, lo, 1), at(1, b, b, lo, 1), at(2, b, b, lo, 1), at(3, b, b, lo, 1), hex, [0, -1, 0]);
}

/**
 * A field stone lying on the ground at (x, z): a low rounded lump, wider than it is high and never the
 * same twice, its crown paler than its foot. 24 triangles.
 */
export function cobble(
  s: ShapeBuilder,
  x: number,
  z: number,
  r: number,
  h: number,
  hex: number,
  rnd: () => number,
): void {
  const n = 6;
  const a0 = rnd() * TAU;
  const squash = 0.72 + rnd() * 0.28;
  const [cx, cz] = [(rnd() - 0.5) * r * 0.5, (rnd() - 0.5) * r * 0.5];
  const reach = Array.from({ length: n }, () => 0.86 + rnd() * 0.28);
  const at = (j: number, k: number, y: number): V3 => {
    const a = (j / n) * TAU;
    const [px, pz] = [Math.cos(a) * r * reach[j % n]! * k, Math.sin(a) * r * reach[j % n]! * k * squash];
    const [c, d] = [Math.cos(a0), Math.sin(a0)];
    const slip = (1 - k) * 1.2;
    return [x + px * c - pz * d + cx * slip, y, z + px * d + pz * c + cz * slip];
  };
  const crown = tone(hex, 0.16);
  const top: V3 = [x + cx * 0.9, h, z + cz * 0.9];
  const normal = (p: V3, y: number): V3 => unit([p[0] - x, y, p[2] - z]);
  for (let j = 0; j < n; j++) {
    const [a, b] = [at(j, 1, 0), at(j + 1, 1, 0)];
    const [c, d] = [at(j, 0.8, h * 0.66), at(j + 1, 0.8, h * 0.66)];
    s.triNv(a, b, d, normal(a, r * 0.3), normal(b, r * 0.3), normal(d, r * 0.9), hex, hex, crown);
    s.triNv(a, d, c, normal(a, r * 0.3), normal(d, r * 0.9), normal(c, r * 0.9), hex, crown, crown);
    s.triNv(c, d, top, normal(c, r * 0.9), normal(d, r * 0.9), [0, 1, 0], crown, crown, crown);
  }
}

// --- Hung ---------------------------------------------------------------------------------------

export interface SheetOptions {
  /** Seen from one side only (the way its normals point), for a cloth that lies on something. */
  single?: boolean;
  /** The back's color for a point of the front (its own, a little into the shade, by default). */
  back?: (hex: number) => number;
}

/**
 * A cloth: `at(u, v)` for u and v 0 to 1 over a grid, each point shaded by the fold it is in, and its
 * color from `hex(u, v)`. Both faces are drawn.
 */
export function sheet(
  s: ShapeBuilder,
  nu: number,
  nv: number,
  at: (u: number, v: number) => V3,
  hex: (u: number, v: number) => number,
  o: SheetOptions = {},
): void {
  if (s.silent) return;
  const { single = false, back = (h) => tone(h, -0.16) } = o;
  const P: V3[][] = [];
  const N: V3[][] = [];
  for (let i = 0; i <= nu; i++) {
    P.push([]);
    N.push([]);
    for (let j = 0; j <= nv; j++) {
      const [u, v] = [i / nu, j / nv];
      const e = 0.02;
      const p = at(u, v);
      const [a, b] = [at(Math.min(1, u + e), v), at(Math.max(0, u - e), v)];
      const [c, d] = [at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e))];
      P[i]!.push(p);
      N[i]!.push(
        unit(cross([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]])),
      );
    }
  }
  const neg = (n: V3): V3 => [-n[0], -n[1], -n[2]];
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const h = hex((i + 0.5) / nu, (j + 0.5) / nv);
      const q: [V3, V3][] = [
        [P[i]![j]!, N[i]![j]!],
        [P[i + 1]![j]!, N[i + 1]![j]!],
        [P[i + 1]![j + 1]!, N[i + 1]![j + 1]!],
        [P[i]![j + 1]!, N[i]![j + 1]!],
      ];
      for (const [a, b, c] of [
        [0, 1, 2],
        [0, 2, 3],
      ] as const) {
        s.triNv(q[a]![0], q[b]![0], q[c]![0], q[a]![1], q[b]![1], q[c]![1], h);
        if (!single)
          s.triNv(q[a]![0], q[b]![0], q[c]![0], neg(q[a]![1]), neg(q[b]![1]), neg(q[c]![1]), back(h));
      }
    }
}

/**
 * A net hung over the surface `at(u, v)`: its lines both ways as thin ribbons facing out of the surface and
 * back, a heavier one round the hem. One sees what is behind it.
 */
export function net(
  s: ShapeBuilder,
  nu: number,
  nv: number,
  at: (u: number, v: number) => V3,
  hex: number,
  wide = 0.0024,
): void {
  if (s.silent) return;
  const strip = (a: V3, b: V3, n: V3, w: number, c: number): void => {
    const f = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const e = unit(cross(f, n));
    const q: [V3, V3, V3, V3] = [off(a, e, -w), off(a, e, w), off(b, e, w), off(b, e, -w)];
    s.quad(...q, c, n);
    s.quad(...q, tone(c, -0.18), [-n[0], -n[1], -n[2]]);
  };
  const grid = Array.from({ length: nu + 1 }, (_, i) =>
    Array.from({ length: nv + 1 }, (_, j) => at(i / nu, j / nv)),
  );
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const p = grid[i]![j]!;
      const [a, b] = [grid[Math.min(nu, i + 1)]![j]!, grid[Math.max(0, i - 1)]![j]!];
      const [c, d] = [grid[i]![Math.min(nv, j + 1)]!, grid[i]![Math.max(0, j - 1)]!];
      const n = unit(cross([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]]));
      const hem = (edge: boolean): readonly [number, number] =>
        edge ? [wide * 1.9, tone(hex, -0.24)] : [wide, hex];
      if (i < nu) strip(p, grid[i + 1]![j]!, n, ...hem(j === 0 || j === nv));
      if (j < nv) strip(p, grid[i]![j + 1]!, n, ...hem(i === 0 || i === nu));
    }
}

/** A ring of a lofted body: its middle, and half its width across and up. */
export type Ring = readonly [p: V3, across: number, up: number];

/**
 * A body swelled along a spine: a bird, a loaf, a carved beast. Each ring stands square to the way the
 * spine runs, round shaded; `hex` gives a point its color from how far along it is (0 to 1) and how far up
 * its side faces (-1 the belly, 1 the back).
 */
export function loft(
  s: ShapeBuilder,
  rings: readonly Ring[],
  sides: number,
  hex: (along: number, up: number) => number,
): void {
  if (s.silent) return;
  const n = rings.length;
  const frames = rings.map(([p], i) => {
    const [a, b] = [rings[Math.max(0, i - 1)]![0], rings[Math.min(n - 1, i + 1)]![0]];
    const f = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const side = unit(cross(f, Math.abs(f[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]));
    return { p, side, up: cross(side, f) };
  });
  const at = (i: number, j: number): { p: V3; n: V3; c: number } => {
    const { p, side, up } = frames[i]!;
    const a = (j / sides) * TAU;
    const [c, w] = [Math.cos(a), Math.sin(a)];
    const [, x, y] = rings[i]!;
    const [k, m] = [Math.max(x, 1e-4), Math.max(y, 1e-4)];
    const nn = unit(off(off([0, 0, 0], side, c / k), up, w / m));
    return { p: off(off(p, side, c * x), up, w * y), n: nn, c: hex(n > 1 ? i / (n - 1) : 0, nn[1]) };
  };
  for (let i = 0; i + 1 < n; i++)
    for (let j = 0; j < sides; j++) {
      const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      s.triNv(a.p, b.p, c.p, a.n, b.n, c.n, a.c, b.c, c.c);
      s.triNv(a.p, c.p, d.p, a.n, c.n, d.n, a.c, c.c, d.c);
    }
}

/** Where a ring of masonry stands: its middle, its two radii, the height it is laid from and to. */
export interface Ringed {
  x: number;
  z: number;
  r0: number;
  r1: number;
  y0: number;
  y1: number;
}

export interface WedgeOptions {
  /** How far its edges are cut back, in tiles. */
  soft?: number;
  /** Its top's own color (moss, wear). */
  top?: number;
  /** Draw its inner face too, for a ring one looks into. */
  inside?: boolean;
  /** Draw its top. */
  lid?: boolean;
  /** How far the middle of its face stands out past its edges: a field stone, not a sawn one. */
  swell?: number;
  /** Moves each corner of its face by up to this, in tiles, off the draws of `rnd`. */
  rough?: number;
}

/**
 * A stone laid in a ring, from angle a0 to a1: a face that swells a little and shades round to its worn
 * edges, no two corners quite square, its top and, if asked, its inner face.
 */
export function wedge(
  s: ShapeBuilder,
  q: Ringed,
  a0: number,
  a1: number,
  hex: number,
  rnd: () => number,
  o: WedgeOptions = {},
): void {
  const { soft = 0.012, top = tone(hex, 0.12), inside = false, lid = true, swell = 0, rough = 0 } = o;
  const { x, z, r0, r1, y0, y1 } = q;
  const e = soft / r1;
  const at = (a: number, r: number, y: number): V3 => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
  const m = (a0 + a1) / 2;
  const back = r1 - soft;
  const j = (): number => (rnd() - 0.5) * 2 * rough;
  const [lo, hi] = [y0 + soft, y1 - soft];
  // The face's corners, clockwise from the lower left, and the edge they are cut back to.
  const f: V3[] = [
    [a0 + e, lo],
    [a1 - e, lo],
    [a1 - e, hi],
    [a0 + e, hi],
  ].map(([a, y]) => at(a! + j() / r1, r1 - Math.abs(j()) * 0.5, y! + j())) as V3[];
  const g: V3[] = [at(a0, back, y0), at(a1, back, y0), at(a1, back, y1), at(a0, back, y1)];
  const lean = (a: number, k: number, up: number): V3 =>
    unit([Math.cos(a) - Math.sin(a) * k, up, Math.sin(a) + Math.cos(a) * k]);
  // How each corner shades: turned away from the face's middle, further at the cut edge than at the face.
  const turn = (k: number): V3[] => [lean(a0, -k, -k), lean(a1, k, -k), lean(a1, k, k), lean(a0, -k, k)];
  const [near, far] = [turn(0.32), turn(1.05)];
  const worn = tone(hex, 0.16);
  const mid = at(m, r1 + swell, (lo + hi) / 2 + j());
  const out: V3 = [Math.cos(m), 0, Math.sin(m)];
  const shade = [tone(hex, -0.22), tone(hex, -0.05), mixHex(worn, top, 0.45), tone(hex, 0.04)];
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    s.triNv(f[i]!, f[k]!, mid, near[i]!, near[k]!, out, hex, hex, tone(hex, 0.05), out);
    s.triNv(g[i]!, g[k]!, f[k]!, far[i]!, far[k]!, near[k]!, shade[i]!, shade[i]!, hex, out);
    s.triNv(g[i]!, f[k]!, f[i]!, far[i]!, near[k]!, near[i]!, shade[i]!, hex, hex, out);
  }
  if (lid) s.quad(g[3]!, g[2]!, at(a1, r0, y1), at(a0, r0, y1), top, [0, 1, 0]);
  if (inside)
    s.quad(at(a0, r0, y0), at(a1, r0, y0), at(a1, r0, y1), at(a0, r0, y1), tone(hex, -0.18), [
      -out[0],
      0,
      -out[2],
    ]);
}
