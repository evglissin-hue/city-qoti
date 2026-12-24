// The hill's long broken steps: where its rock breaks the turf in a low face that runs along the contour for
// a dozen tiles, is buried for a few, and comes up again. They are the lines of a height that is the hill's own
// with a slow swell added (so the top of a hill has its steps too), and each line is walked from end to end and
// laid with pieces (kits/land.ts, `ledge`) that follow one another as the rock would: of every size, half of them
// up to their shoulders in turf. Pure: from how the ground rises and how stony it is (sward.ts).
import { LEDGE_HALF } from '@qoti/art';
import { MAP_SIZE } from '@qoti/sim';
import { hash2 } from './coords';

const N = MAP_SIZE;

/** One piece of a step. */
export interface Ledge {
  x: number;
  z: number;
  /** The turn that lays it along the contour with its face down the hill. */
  yaw: number;
  scale: number;
  /** How much of its height is under the turf (0 to 1). */
  sink: number;
  /** The draw of its shape (0 to 1). */
  lot: number;
}

/** The rise between one step and the next, in levels of the height they are lines of. */
const RISE = 0.9;
/** How stony the ground is where a step begins, and where it goes under. */
const STONY = 0.42;
const BURIED = 0.26;
/** Tiles a stride of the walk covers, and the most strides it takes each way. */
const STRIDE = 0.5;
const FARTHEST = 80;
/** Strides a line must have for a step to stand on it. */
const SHORTEST = 5;
/** The smallest piece and how much larger the largest is. */
const LEAST = 0.5;
const MORE = 1.15;

type Point = readonly [number, number];

/**
 * Every ledge of a map, by the tile its middle is on. `rise` is the height the steps are lines of and `stone`
 * how stony the ground is, a tile a value.
 */
export function ledgesOf(rise: Float32Array, stone: Float32Array): Map<number, Ledge[]> {
  const out = new Map<number, Ledge[]>();
  /** The last line walked through each tile, plus one. */
  const walked = new Int32Array(N * N);
  const at = (x: number, z: number): number => {
    const [gx, gz] = [x - 0.5, z - 0.5];
    const [ix, iz] = [Math.floor(gx), Math.floor(gz)];
    const [fx, fz] = [gx - ix, gz - iz];
    const i = iz * N + ix;
    const a = rise[i]! + (rise[i + 1]! - rise[i]!) * fx;
    const b = rise[i + N]! + (rise[i + N + 1]! - rise[i + N]!) * fx;
    return a + (b - a) * fz;
  };
  const slope = (x: number, z: number): Point => [
    (at(x + 0.75, z) - at(x - 0.75, z)) / 1.5,
    (at(x, z + 0.75) - at(x, z - 0.75)) / 1.5,
  ];
  const stony = (x: number, z: number): number =>
    x < 3 || z < 3 || x > N - 3 || z > N - 3 ? 0 : stone[Math.floor(z) * N + Math.floor(x)]!;
  /** Walks a line from a point, up on its left or on its right, until it goes under or meets itself. */
  const walk = (from: Point, line: number, side: number): Point[] => {
    const path: Point[] = [];
    let [x, z] = from;
    for (let k = 0; k < FARTHEST; k++) {
      const [gx, gz] = slope(x, z);
      const steep = Math.hypot(gx, gz);
      if (steep < 0.02) break;
      x += ((-gz * side) / steep) * STRIDE;
      z += ((gx * side) / steep) * STRIDE;
      if (stony(x, z) < BURIED) break;
      // Back onto the line, which has turned a little under the stride.
      const [hx, hz] = slope(x, z);
      const steep2 = Math.max(0.03, hx * hx + hz * hz);
      const off = Math.max(-0.3, Math.min(0.3, (at(x, z) - line * RISE) / steep2));
      x -= hx * off;
      z -= hz * off;
      const i = Math.floor(z) * N + Math.floor(x);
      if (stony(x, z) < BURIED || (walked[i] === line + 1 && k > 3)) break;
      path.push([x, z]);
    }
    for (const [px, pz] of path)
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const i = (Math.floor(pz) + dz) * N + Math.floor(px) + dx;
          walked[i] = line + 1;
        }
    return path;
  };
  for (let z = 4; z < N - 4; z++)
    for (let x = 4; x < N - 4; x++) {
      const i = z * N + x;
      if (stone[i]! < STONY) continue;
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ] as const) {
        const [a, b] = [rise[i]!, rise[i + dz * N + dx]!];
        const line = Math.floor(Math.max(a, b) / RISE);
        if (Math.floor(Math.min(a, b) / RISE) === line || walked[i] === line + 1) continue;
        const t = (line * RISE - a) / (b - a);
        const from: Point = [x + 0.5 + dx * t, z + 0.5 + dz * t];
        const ahead = walk(from, line, 1);
        const path = [...walk(from, line, -1).reverse(), from, ...ahead];
        lay(path, i, (l) => {
          const k = Math.floor(l.z) * N + Math.floor(l.x);
          const here = out.get(k);
          if (here) here.push(l);
          else out.set(k, [l]);
        });
      }
    }
  return out;

  /** Lays a line with pieces, a few end to end and then a stretch of turf. */
  function lay(path: readonly Point[], seed: number, put: (l: Ledge) => void): void {
    if (path.length < SHORTEST) return;
    const long = (path.length - 1) * STRIDE;
    let n = 0;
    const h = (salt: number): number => hash2(seed, n, salt);
    const on = (d: number): Point => {
      const k = Math.min(path.length - 1.001, Math.max(0, d / STRIDE));
      const [p, q] = [path[Math.floor(k)]!, path[Math.floor(k) + 1]!];
      const f = k - Math.floor(k);
      return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    };
    let d = -0.6;
    while (d < long) {
      const run = 1 + Math.floor(h(1131) * 4.4);
      for (let k = 0; k < run && d < long; k++, n++) {
        const scale = LEAST + MORE * h(1132) * (0.35 + 0.65 * h(1133));
        const half = LEDGE_HALF * scale;
        const mid = d + half;
        if (mid > long + 0.4) return;
        const [p, q, m] = [on(mid - half * 0.8), on(mid + half * 0.8), on(mid)];
        const [x, z] = [(p[0] + q[0] + 2 * m[0]) / 4, (p[1] + q[1] + 2 * m[1]) / 4];
        const [ax, az] = [q[0] - p[0], q[1] - p[1]];
        const [gx, gz] = slope(x, z);
        // Its back is up the hill, whichever way the line was walked.
        const up = -az * gx + ax * gz > 0 ? 1 : -1;
        if (ax * ax + az * az > 0.01 && stony(x, z) >= BURIED)
          put({
            x,
            z,
            yaw: Math.atan2(-az * up, ax * up) + (h(1134) - 0.5) * 0.16,
            scale,
            sink: h(1135) < 0.5 ? 0.3 + 0.32 * h(1136) : 0.08 * h(1136),
            lot: h(1137),
          });
        d += half * 2 * 0.84;
      }
      d += 0.6 + 4.6 * h(1138) * h(1139);
      n++;
    }
  }
}
