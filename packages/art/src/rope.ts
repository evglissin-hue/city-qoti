// Rope: a round tube along a line, laid in strands that wind about it. `ropeRun` draws one into a kit's
// builder; `ropeTube` works out the same rings for one that moves (the client writes them each frame).
import type { ShapeBuilder, V3 } from './geometry';

export const ROPE_HEX = 0xdcc68f;
export const ROPE_DARK = 0xb1945e;
export const ROPE_SIDES = 6;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** The strand a face of the tube belongs to: the lay goes once round in `ROPE_SIDES` rings. */
export const ropeHex = (ring: number, side: number): number =>
  (ring + side) % 3 === 0 ? ROPE_DARK : ROPE_HEX;

/** The rings of a tube along `line`: each ring's normals (the points are the line's plus these times `r`). */
export function ropeTube(line: readonly V3[], sides = ROPE_SIDES): V3[][] {
  const out: V3[][] = [];
  let u: V3 = [0, 0, 0];
  for (let i = 0; i < line.length; i++) {
    const t = norm(sub(line[Math.min(line.length - 1, i + 1)]!, line[Math.max(0, i - 1)]!));
    // Carried along the line, so it never twists where the line bends.
    const from: V3 = i === 0 ? (Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]) : u;
    const w = norm(cross(t, from));
    u = norm(cross(w, t));
    out.push(
      Array.from({ length: sides }, (_, k): V3 => {
        const a = (k / sides) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        return [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s];
      }),
    );
  }
  return out;
}

/** A length of rope along a line of points. */
export function ropeRun(s: ShapeBuilder, line: readonly V3[], r: number, sides = ROPE_SIDES): void {
  const rings = ropeTube(line, sides);
  const at = (i: number, k: number): V3 => {
    const n = rings[i]![k % sides]!;
    const p = line[i]!;
    return [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r];
  };
  for (let i = 0; i + 1 < line.length; i++)
    for (let k = 0; k < sides; k++) {
      const hex = ropeHex(i, k);
      const [na, nb, nc, nd] = [
        rings[i]![k]!,
        rings[i]![(k + 1) % sides]!,
        rings[i + 1]![(k + 1) % sides]!,
        rings[i + 1]![k]!,
      ];
      s.triNv(at(i, k), at(i, k + 1), at(i + 1, k + 1), na, nb, nc, hex);
      s.triNv(at(i, k), at(i + 1, k + 1), at(i + 1, k), na, nc, nd, hex);
    }
}

/** Points along a hanging line from a to b: `sag` tiles below the straight at its middle. */
export function hang(a: V3, b: V3, sag: number, n = 12): V3[] {
  return Array.from({ length: n + 1 }, (_, i): V3 => {
    const t = i / n;
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
      a[2] + (b[2] - a[2]) * t,
    ];
  });
}

/** A turn (or part of one) about `c`, square to an axis. */
export function turnOf(
  c: V3,
  r: number,
  axis: 'x' | 'y' | 'z',
  from = 0,
  to = 1,
  squash = 1,
  climb = 0,
): V3[] {
  const n = Math.max(4, Math.round(18 * Math.abs(to - from)));
  return Array.from({ length: n + 1 }, (_, k): V3 => {
    const a = (from + ((to - from) * k) / n) * Math.PI * 2;
    const u = Math.cos(a) * r;
    const v = Math.sin(a) * r * squash;
    const up = (climb * k) / n;
    return axis === 'y'
      ? [c[0] + u, c[1] + up, c[2] + v]
      : axis === 'z'
        ? [c[0] + u, c[1] + v, c[2] + up]
        : [c[0] + up, c[1] + v, c[2] + u];
  });
}
