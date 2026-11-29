// P4E: crowns of soft clumps. A crown is a handful of overlapping lumps (a subdivided icosahedron
// each, gently pushed in and out by a smooth noise of its direction so no two are round), and the
// tree kit gives every crown vertex a normal that leans from its own lump toward the whole crown's
// center, so the crown takes the light as one soft ball while its outline stays lumpy. Pure
// geometry helpers: no three, no randomness beyond the seeded streams handed in.
import type { V3 } from './geometry';

export interface IcoMesh {
  verts: V3[];
  faces: [number, number, number][];
}

const ICO_CACHE = new Map<number, IcoMesh>();

/** A unit icosahedron subdivided `detail` times (0: 20 triangles, 1: 80). */
export function ico(detail: number): IcoMesh {
  const hit = ICO_CACHE.get(detail);
  if (hit) return hit;
  const t = (1 + Math.sqrt(5)) / 2;
  const raw: V3[] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ];
  const norm = (p: V3): V3 => {
    const l = Math.hypot(p[0], p[1], p[2]);
    return [p[0] / l, p[1] / l, p[2] / l];
  };
  let verts = raw.map(norm);
  let faces: [number, number, number][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  for (let d = 0; d < detail; d++) {
    const mids = new Map<number, number>();
    const next = verts.slice();
    const mid = (a: number, b: number): number => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      let i = mids.get(key);
      if (i === undefined) {
        const p = verts[a]!;
        const q = verts[b]!;
        i = next.length;
        next.push(norm([p[0] + q[0], p[1] + q[1], p[2] + q[2]]));
        mids.set(key, i);
      }
      return i;
    };
    const out: [number, number, number][] = [];
    for (const [a, b, c] of faces) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      out.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    verts = next;
    faces = out;
  }
  const mesh = { verts, faces };
  ICO_CACHE.set(detail, mesh);
  return mesh;
}

/**
 * A smooth, repeatable bumpiness of a direction: three sine waves across it, in [-1, 1]. The same
 * direction and seed always give the same value, so lump vertices shared by faces move together.
 */
export function lumpNoise(dir: V3, seed: number): number {
  let a = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  const rnd = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let sum = 0;
  const weights = [0.5, 0.3, 0.2];
  for (const w of weights) {
    const fx = (rnd() - 0.5) * 7;
    const fy = (rnd() - 0.5) * 7;
    const fz = (rnd() - 0.5) * 7;
    sum += w * Math.sin(dir[0] * fx + dir[1] * fy + dir[2] * fz + rnd() * 6.283);
  }
  return sum;
}

/** The unit-direction lump of a clump: where its surface lies for a direction (radius multiplier). */
export function lumpRadius(dir: V3, seed: number, amp: number): number {
  return 1 + amp * lumpNoise(dir, seed);
}

export interface ClumpSpec {
  c: V3;
  r: V3;
}

/**
 * Places `n` clumps over the shell of an ellipsoid crown (center `c`, radii `R`), golden-angle
 * round it from the bottom to the top, so they overlap and cover it. `size` is each clump's
 * radii at the middle of the shell; `shell` (0 to 1) is how far out their centers sit (low: a
 * packed crown, high: an airy ring); `top` puts the last clump on the crown's crest.
 */
export function scatterClumps(
  rnd: () => number,
  c: V3,
  R: V3,
  n: number,
  size: V3,
  shell: [number, number],
  top = true,
  low = 0.1,
): ClumpSpec[] {
  const out: ClumpSpec[] = [];
  const golden = 2.399963;
  const turn = rnd() * Math.PI * 2;
  const count = top ? n - 1 : n;
  for (let i = 0; i < count; i++) {
    // From `low` to nearly the top of the crown, the rings narrowing with height.
    const f = count === 1 ? 0.5 : i / (count - 1);
    const h = low + (0.88 - low) * f + (rnd() - 0.5) * 0.12;
    const ring = Math.sqrt(Math.max(0, 1 - (h * 2 - 1) ** 2));
    const a = turn + i * golden + (rnd() - 0.5) * 0.5;
    const s = shell[0] + (shell[1] - shell[0]) * rnd();
    const k = (0.82 + rnd() * 0.36) * (0.8 + 0.2 * ring);
    out.push({
      c: [
        c[0] + Math.cos(a) * R[0] * ring * s,
        c[1] - R[1] + h * 2 * R[1],
        c[2] + Math.sin(a) * R[2] * ring * s,
      ],
      r: [size[0] * k, size[1] * k, size[2] * k],
    });
  }
  if (top)
    out.push({ c: [c[0], c[1] + R[1] * 0.62, c[2]], r: [size[0] * 0.95, size[1] * 0.95, size[2] * 0.95] });
  return out;
}
