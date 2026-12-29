// The small things of a farm beast's face, up close: an eye under a lid with its lashes, an ear like a leaf with a
// hollow in it, and what is drawn on the skin with a fine brush (the line of a mouth, a strap). Laid on a part with
// kits/coat.ts' brushes, on the skin a form has (kits/form.ts).
import type { V3 } from '../geometry';
import type { Steps } from '../making';
import { add, cross, dot, lerp3, norm, step, sub, tone, type Hide, type Paint } from './coat';

const at3 = (o: V3, a: V3, x: number, b: V3, y: number, c: V3, z: number): V3 => [
  o[0] + a[0] * x + b[0] * y + c[0] * z,
  o[1] + a[1] * x + b[1] * y + c[1] * z,
  o[2] + a[2] * x + b[2] * y + c[2] * z,
];

export interface EyeOptions {
  /** Its middle on the skin, the way it looks, and its half height. */
  at: V3;
  out: V3;
  r: number;
  /** The iris, and its lighter part below, where the light comes through. */
  iris: number;
  low?: number;
  /** A pupil of its own (a sheep's, a goat's: `slit`, lying level). */
  pupil?: number;
  slit?: boolean;
  /** How far the upper lid is down: 0 wide awake, 1 half asleep. */
  lid: number;
  lidPaint: number;
  /** The dark line along the lid, and how many lashes stand on it. */
  line?: number;
  lashes?: number;
  /** How long they are (default 1, a cow's). */
  lash?: number;
  /** How far the fore corner lies lower than the other (rad). */
  slant?: number;
}

/** An eye: a round wet ball with the light in it, under a lid that makes it mild. */
export function mildEye(h: Hide, o: EyeOptions): void {
  const out = norm(o.out);
  const u0 = norm(sub([0, 1, 0], [out[0] * out[1], out[1] * out[1], out[2] * out[1]]));
  const f0 = cross(u0, out);
  // Ahead is toward the muzzle, whichever side it is on.
  const fore0: V3 = f0[2] < 0 ? [-f0[0], -f0[1], -f0[2]] : f0;
  const [cs, sn] = [Math.cos(o.slant ?? 0), Math.sin(o.slant ?? 0)];
  const fore = at3([0, 0, 0], fore0, cs, u0, -sn, out, 0);
  const up = at3([0, 0, 0], u0, cs, fore0, sn, out, 0);
  const { r } = o;
  const wide = 1.24;
  const swell = (x: number, y: number): number => {
    const k = (x / (r * wide)) ** 2 + (y / r) ** 2;
    return r * 0.62 * Math.sqrt(Math.max(0, 1 - k));
  };
  const put = (x: number, y: number, z: number): V3 => at3(o.at, fore, x, up, y, out, z);
  const face = (x: number, y: number, z: number): V3 => norm(at3([0, 0, 0], fore, x, up, y, out, z));
  const line = o.line ?? 0x1d1413;
  const low = o.low ?? tone(o.iris, 0xc98a56, 0.4);
  const n = 12;
  const ball = (k: number, i: number): [V3, V3] => {
    const a = (i / n) * Math.PI * 2;
    const [x, y] = [Math.cos(a) * r * wide * k, Math.sin(a) * r * k];
    return [put(x, y, swell(x, y) - (k > 0.99 ? r * 0.06 : 0)), face((x / r) * 0.8, (y / r) * 0.8, 0.75)];
  };
  // Dark over the middle, a warm light in the lower half of it, and the wet edge dark again.
  const paint = (k: number, i: number): number => {
    const y = Math.sin((i / n) * Math.PI * 2) * k;
    return k > 0.99 ? line : tone(o.iris, low, Math.max(0, -y) * 1.5);
  };
  const c: [V3, V3] = [put(0, 0, r * 0.62), out];
  for (let i = 0; i < n; i++) {
    const rows = [0.62, 1].map((k) => [ball(k, i), ball(k, i + 1), paint(k, i), paint(k, i + 1)] as const);
    const [[p, q, pc, qc], [s, t, sc, tc]] = rows as [(typeof rows)[0], (typeof rows)[0]];
    h.two(c[0], c[1], o.iris, p[0], p[1], pc, q[0], q[1], qc);
    h.two(p[0], p[1], pc, s[0], s[1], sc, t[0], t[1], tc);
    h.two(p[0], p[1], pc, t[0], t[1], tc, q[0], q[1], qc);
  }
  if (o.pupil !== undefined)
    h.spot(put(0, 0, r * 0.62), out, r * (o.slit ? 0.33 : 0.46), r * 0.03, 8, o.pupil, o.slit ? 1.9 : 1);
  h.spot(put(r * 0.34, r * 0.3, swell(r * 0.34, r * 0.3) + r * 0.02), out, r * 0.22, r * 0.03, 6, 0xfffcf4);
  h.spot(
    put(-r * 0.42, -r * 0.34, swell(r * 0.42, r * 0.34) + r * 0.01),
    out,
    r * 0.1,
    r * 0.02,
    5,
    0xe9cdb0,
  );
  // The lids: the upper one a fold standing over the ball, its edge dark; the lower a thin pale rim.
  const steps = 8;
  const arch = (x: number): number => Math.sqrt(Math.max(0, 1 - (x / (r * wide * 1.06)) ** 2));
  const edge = (x: number): number => arch(x) * r * (0.88 - 0.55 * o.lid);
  type Rail = (i: number) => [V3, V3];
  const across = (i: number): number => ((i / steps) * 2 - 1) * r * wide * 1.05;
  const strip = (a: Rail, b: Rail, pa: Paint, pb: Paint): void => {
    for (let i = 0; i < steps; i++) {
      const [[p, np], [q, nq], [s, ns], [t, nt]] = [a(i), a(i + 1), b(i), b(i + 1)];
      h.two(p, np, pa, q, nq, pa, t, nt, pb);
      h.two(p, np, pa, t, nt, pb, s, ns, pb);
    }
  };
  const lidLow: Rail = (i) => {
    const x = across(i);
    return [put(x, edge(x), swell(x, edge(x)) + r * 0.1), face(0, -0.1, 1)];
  };
  const lidMid: Rail = (i) => {
    const x = across(i);
    const y = edge(x) + arch(x) * r * (0.24 + 0.26 * o.lid);
    return [put(x * 1.02, y, swell(x, Math.min(y, r)) + arch(x) * r * 0.17), face(x / r / 3, 0.5, 0.9)];
  };
  const lidTop: Rail = (i) => {
    const x = across(i);
    return [put(x * 1.12, arch(x) * r * 1.42 + r * 0.06, -r * 0.08), face(x / r / 3, 0.85, 0.7)];
  };
  strip(lidLow, lidMid, tone(o.lidPaint, line, 0.45), o.lidPaint);
  strip(lidMid, lidTop, o.lidPaint, tone(o.lidPaint, line, 0.12));
  const hem: Rail = (i) => {
    const x = across(i);
    const y = edge(x) - arch(x) * r * 0.15;
    return [put(x, y, swell(x, y) + r * 0.06), out];
  };
  strip(hem, lidLow, line, line);
  const under: Rail = (i) => {
    const x = across(i);
    return [put(x, -arch(x) * r * 0.86, swell(x, r * 0.86) + r * 0.04), face(0, -0.3, 1)];
  };
  const below: Rail = (i) => {
    const x = across(i);
    return [put(x * 1.08, -arch(x) * r * 1.2 - r * 0.03, -r * 0.06), face(0, -0.6, 0.8)];
  };
  strip(under, below, tone(o.lidPaint, line, 0.55), o.lidPaint);
  for (let i = 0; i < (o.lashes ?? 0); i++) {
    // A few, long, out and a little back: they are what makes her a lady.
    const x = r * (-0.95 + (1.75 * i) / Math.max(1, (o.lashes ?? 1) - 1));
    const y = edge(x);
    const root = put(x, y, swell(x, y) + r * 0.1);
    const tip = put(
      x * 1.2 - r * 0.1,
      y + r * 0.04,
      swell(x, y) + r * (0.1 + (0.52 - 0.12 * Math.abs(x / r)) * (o.lash ?? 1)),
    );
    const [a, b] = [add(root, fore, r * 0.09), add(root, fore, -r * 0.09)];
    h.two(a, up, line, b, up, line, tip, up, line);
    h.two(a, [-up[0], -up[1], -up[2]], line, b, [-up[0], -up[1], -up[2]], line, tip, up, line);
  }
}

export interface EarOptions {
  root: V3;
  tip: V3;
  /** The way its hollow looks. */
  face: V3;
  /** Half its width at the widest, where along it that is (0 to 1), and its root's share of it. */
  w: number;
  widest?: number;
  root0?: number;
  /** How deep the hollow is (a share of the half width), and how far it hangs in the middle of its length (tiles, down). */
  cup?: number;
  sag?: number;
  outer: number;
  inner: number;
  /** The tip's own paint, if it has one. */
  tipPaint?: number;
  /** Rows along it and across it (6 and 4). */
  rows?: number;
  cols?: number;
  /** Whether it can flick (on a part that bends as a neck: flex.ts). */
  flicks?: boolean;
}

/** An ear: a leaf with a hollow in it, furred behind and pink within, rolled together at its root. */
export function hollowEar(h: Hide, o: EarOptions): void {
  const [rows, cols] = [o.rows ?? 6, o.cols ?? 4];
  const run = norm(sub(o.tip, o.root));
  const f0 = norm(o.face);
  const face = norm(sub(f0, [run[0] * dot(f0, run), run[1] * dot(f0, run), run[2] * dot(f0, run)]));
  const side = cross(run, face);
  const widest = o.widest ?? 0.42;
  const root0 = o.root0 ?? 0.5;
  const width = (u: number): number =>
    o.w *
    (u < widest
      ? root0 + (1 - root0) * Math.sin(((u / widest) * Math.PI) / 2)
      : Math.sqrt(Math.max(0, 1 - ((u - widest) / (1 - widest)) ** 2.1)));
  const cup = o.cup ?? 0.6;
  const place = (u: number, v: number, back: number): V3 => {
    const w = width(u);
    // Rolled at the root, open at the middle, and nearly flat at the tip: its edges stand up from the line of it.
    const deep = back - cup * w * v * v * (1.25 - 0.8 * u);
    const p = lerp3(o.root, o.tip, u);
    p[1] -= (o.sag ?? 0) * Math.sin(Math.PI * u);
    return at3(p, side, w * v, face, -deep, run, 0);
  };
  const thick = o.w * 0.14;
  const paintAt = (u: number, base: number): number =>
    o.tipPaint === undefined ? base : tone(base, o.tipPaint, Math.max(0, (u - 0.55) / 0.35));
  const far = (p: V3): number => {
    const u = dot(sub(p, o.root), run) / Math.sqrt(dot(sub(o.tip, o.root), sub(o.tip, o.root)));
    return u < 0.16 ? 0 : u < 0.56 ? 0.5 : 1;
  };
  const draw = (): void => {
    for (const back of [false, true]) {
      const grid = Array.from({ length: rows + 1 }, (_, i) =>
        Array.from({ length: cols + 1 }, (_, j) => {
          const [u, v] = [i / rows, (j / cols) * 2 - 1];
          const t = back ? thick * (1 - v * v) * (width(u) / o.w) : 0;
          // (At the tip it has no width to be square to: it faces as it does just before.)
          const [e, q] = [0.02, Math.min(u, 0.94)];
          const du = sub(place(q + e, v, t), place(Math.max(0, q - e), v, t));
          const dv = sub(place(q, Math.min(1, v + e), t), place(q, Math.max(-1, v - e), t));
          let n = norm(cross(du, dv));
          if (dot(n, face) < 0 !== back) n = [-n[0], -n[1], -n[2]];
          // (Seen edge on it is one leaf: its rims share a light.)
          return { p: place(u, v, t), n: norm(add(n, side, v * (back ? 0.9 : -0.25))), u, v };
        }),
      );
      const color = (g: { u: number; v: number }): number =>
        back
          ? paintAt(g.u, o.outer)
          : paintAt(g.u, tone(o.inner, o.outer, Math.min(1, 0.12 + 0.7 * g.v ** 4 + 0.35 * (1 - g.u) ** 3)));
      for (let i = 0; i < rows; i++)
        for (let j = 0; j < cols; j++) {
          const [a, b, c, d] = [grid[i]![j]!, grid[i]![j + 1]!, grid[i + 1]![j + 1]!, grid[i + 1]![j]!];
          h.two(a.p, a.n, color(a), b.p, b.n, color(b), c.p, c.n, color(c));
          if (i < rows - 1) h.two(a.p, a.n, color(a), c.p, c.n, color(c), d.p, d.n, color(d));
        }
    }
  };
  if (o.flicks) h.moving(far, draw);
  else draw();
}

/** A line drawn on a skin with a fine brush: through points with their ways out, `w` wide along it (0 to 1). */
export function brushLine(
  h: Hide,
  points: readonly (readonly [V3, V3])[],
  w: (t: number) => number,
  paint: Paint,
): void {
  const n = points.length;
  const rail = points.map(([p, o], i) => {
    const run = sub(points[Math.min(n - 1, i + 1)]![0], points[Math.max(0, i - 1)]![0]);
    const u = norm(cross(run, o));
    const k = w(i / (n - 1)) / 2;
    return [add(p, u, k), add(p, u, -k), o] as const;
  });
  for (let i = 0; i < n - 1; i++) {
    const [[a, b, na], [c, d, nc]] = [rail[i]!, rail[i + 1]!];
    h.tri3(a, na, b, na, d, nc, paint);
    h.tri3(a, na, d, nc, c, nc, paint);
  }
}

/** A horn, or anything round that runs along points: smooth between them, `n` sides, `k` rings from one to the next. */
export function curved(
  h: Hide,
  points: readonly V3[],
  radii: readonly number[],
  n: number,
  k: number,
  paint: Paint,
): void {
  const at = <T>(list: readonly T[], i: number): T => list[Math.min(list.length - 1, Math.max(0, i))]!;
  const pts: V3[] = [];
  const rs: number[] = [];
  const spline = (a: number, b: number, c: number, d: number, t: number): number =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < points.length - 1; i++)
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const [a, b, c, d] = [at(points, i - 1), at(points, i), at(points, i + 1), at(points, i + 2)];
      pts.push([0, 1, 2].map((q) => spline(a[q]!, b[q]!, c[q]!, d[q]!, t)) as V3);
      rs.push(Math.max(0, spline(at(radii, i - 1), at(radii, i), at(radii, i + 1), at(radii, i + 2), t)));
    }
  pts.push(at(points, points.length - 1));
  rs.push(at(radii, radii.length - 1));
  h.bar(pts, rs, n, paint);
}

/** A place on the middle of a face (y, z). */
type OnFace = readonly [y: number, z: number];

/**
 * Draws a head's skin so that its jaw can work (kits/coat.ts, `moving`): what lies under a line from the lip back to
 * the hinge goes with it, all the way at the chin and not at all at the hinge.
 */
export const jawed = (h: Hide, lip: OnFace, hinge: OnFace, draw: Steps<unknown>): Steps<void> => {
  const [dy, dz] = [lip[0] - hinge[0], lip[1] - hinge[1]];
  const long = Math.hypot(dy, dz);
  return h.stirring((p) => {
    const [y, z] = [p[1] - hinge[0], p[2] - hinge[1]];
    const under = (z * dy - y * dz) / long;
    return step(0.05, 0.6, (y * dy + z * dz) / (long * long)) * step(-0.02, 0.05, under / long);
  }, draw);
};
