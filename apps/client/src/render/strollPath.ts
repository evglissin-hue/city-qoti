// Where two people out for a walk really put their feet (docs/spec/23-two-at-the-table.md, 3). The sim's way
// goes tile by tile and turns at right angles; people round their corners, and go round a lamp post. The
// line starts as a smooth one through the tiles (a cubic B-spline: the way it points turns as gently as the
// place it is at moves), is nudged clear of whatever stands in it, and smoothed again. Beside it walk the
// two of them, one either side. Pure: a function of the way and of what stands there, the same on both
// screens.

export interface OnPath {
  x: number;
  z: number;
  /** The way one faces walking on (radians, 0 is +z). */
  heading: number;
}

/** Something standing in the way that people go round: where, and how wide it is at the foot (tiles). */
export interface InTheWay {
  x: number;
  z: number;
  r: number;
}

const S = 192;
/** Half the space between the two of you, middle to middle (tiles): near enough to talk. */
export const HALF_APART = 0.19;
/** Points of the line to a tile. */
const FINE = 4;
/** How much room two people take either side of the line, and how far off it they will go (tiles). */
const ROOM = HALF_APART + 0.1;
const STRAY = 0.4;
const ROUNDS = 28;

export class StrollPath {
  private readonly xs: Float64Array;
  private readonly zs: Float64Array;
  /** The last step. */
  readonly end: number;
  /** The steps at which the way turns on its heel and goes back the way it came. */
  readonly turns: readonly number[];

  constructor(way: readonly number[], round: readonly InTheWay[] = []) {
    const tx = Float64Array.from(way, (t) => (t % S) + 0.5);
    const tz = Float64Array.from(way, (t) => Math.floor(t / S) + 0.5);
    this.end = Math.max(0, way.length - 1);
    this.turns = [...way.keys()].filter((i) => i > 0 && i < this.end && way[i - 1] === way[i + 1]);
    keepRight(way, tx, tz);
    const n = way.length === 0 ? 0 : this.end * FINE + 1;
    this.xs = new Float64Array(n);
    this.zs = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      this.xs[j] = spline(tx, j / FINE, 0);
      this.zs[j] = spline(tz, j / FINE, 0);
    }
    if (n > 2 && round.length > 0) this.goRound(round);
  }

  /** Nudges the line clear of what stands in it, a little at a time, keeping it smooth and near where it was. */
  private goRound(round: readonly InTheWay[]): void {
    const n = this.xs.length;
    const bx = this.xs.slice();
    const bz = this.zs.slice();
    // Which side each is passed on: the side it is not on, for the whole of the time it is passed.
    const side = round.map((o) => {
      let best = -1;
      let far = Infinity;
      for (let j = 0; j < n; j++) {
        const d = (bx[j]! - o.x) ** 2 + (bz[j]! - o.z) ** 2;
        if (d < far) {
          far = d;
          best = j;
        }
      }
      const a = Math.max(0, best - 1);
      const b = Math.min(n - 1, best + 1);
      const dx = bx[b]! - bx[a]!;
      const dz = bz[b]! - bz[a]!;
      // Right of the way one goes is (-dz, dx); a thing dead ahead is passed on the left of it, as a cart is.
      const right = -(o.x - bx[best]!) * dz + (o.z - bz[best]!) * dx;
      return right > 0.02 * Math.hypot(dx, dz) ? -1 : 1;
    });
    const mx = new Float64Array(n);
    const mz = new Float64Array(n);
    for (let k = 0; k < ROUNDS; k++) {
      mx.fill(0);
      mz.fill(0);
      for (const [i, o] of round.entries()) {
        const need = o.r + ROOM;
        for (let j = 0; j < n; j++) {
          const dx = this.xs[j]! - o.x;
          const dz = this.zs[j]! - o.z;
          const d2 = dx * dx + dz * dz;
          if (d2 >= need * need) continue;
          const a = Math.max(0, j - 1);
          const b = Math.min(n - 1, j + 1);
          let rx = -(bz[b]! - bz[a]!);
          let rz = bx[b]! - bx[a]!;
          const l = Math.hypot(rx, rz) || 1;
          rx /= l;
          rz /= l;
          const push = (need - Math.sqrt(d2)) * 0.5 * side[i]!;
          mx[j]! += rx * push;
          mz[j]! += rz * push;
        }
      }
      for (let j = 0; j < n; j++) {
        let x = this.xs[j]! + mx[j]!;
        let z = this.zs[j]! + mz[j]!;
        const ox = x - bx[j]!;
        const oz = z - bz[j]!;
        const off = Math.hypot(ox, oz);
        if (off > STRAY) {
          x = bx[j]! + (ox * STRAY) / off;
          z = bz[j]! + (oz * STRAY) / off;
        }
        mx[j] = x;
        mz[j] = z;
      }
      // Smooth what was nudged, and draw it gently back to the middle of the road.
      for (let j = 0; j < n; j++) {
        const a = Math.max(0, j - 1);
        const b = Math.min(n - 1, j + 1);
        const back = 0.03;
        this.xs[j] = mx[j]! + ((mx[a]! + mx[b]!) / 2 - mx[j]!) * 0.6 + (bx[j]! - mx[j]!) * back;
        this.zs[j] = mz[j]! + ((mz[a]! + mz[b]!) / 2 - mz[j]!) * 0.6 + (bz[j]! - mz[j]!) * back;
      }
    }
  }

  /** The line at a step (parts of one allowed; before the first and past the last it stands still). */
  at(step: number, out: OnPath = { x: 0, z: 0, heading: 0 }): OnPath {
    if (this.xs.length === 0) return out;
    const s = Math.min(this.end, Math.max(0, step)) * FINE;
    out.x = spline(this.xs, s, 0);
    out.z = spline(this.zs, s, 0);
    const dx = spline(this.xs, s, 1);
    const dz = spline(this.zs, s, 1);
    if (Math.abs(dx) + Math.abs(dz) > 1e-6) out.heading = Math.atan2(dx, dz);
    return out;
  }

  /** The line at a step, `side` tiles off it to the walkers' right (negative to their left). */
  beside(step: number, side: number, out: OnPath = { x: 0, z: 0, heading: 0 }): OnPath {
    this.at(step, out);
    // Right of the way one faces: heading 0 is +z, and a person facing +z has -x on their right.
    out.x -= Math.cos(out.heading) * side;
    out.z += Math.sin(out.heading) * side;
    return out;
  }
}

/** How far off the middle a stretch is walked that is walked both ways (tiles). */
const RIGHT = 0.17;

/**
 * Where a way goes down a street and back up it, each time keeps to its own right: so the two of you come
 * back beside the way you went and not along the same line, and turn round in a curve and not on the spot.
 */
function keepRight(way: readonly number[], x: Float64Array, z: Float64Array): void {
  const steps = new Map<number, number[]>();
  for (const [i, t] of way.entries()) {
    const list = steps.get(t);
    if (list) list.push(i);
    else steps.set(t, [i]);
  }
  const go = (i: number): [number, number] => {
    const a = way[Math.max(0, i - 1)]!;
    const b = way[Math.min(way.length - 1, i + 1)]!;
    const p = a === b ? way[Math.min(way.length - 1, i + 1)]! : b;
    const q = a === b ? way[i]! : a;
    return [Math.sign((p % S) - (q % S)), Math.sign(Math.floor(p / S) - Math.floor(q / S))];
  };
  for (const [i, t] of way.entries()) {
    const others = steps.get(t)!;
    const back = way[i - 1] !== undefined && way[i - 1] === way[i + 1];
    if (others.length < 2 && !back) continue;
    const [dx, dz] = go(i);
    if (back) continue;
    const against = others.some((j) => {
      const [ox, oz] = go(j);
      return j !== i && (ox * dx < 0 || oz * dz < 0);
    });
    if (!against) continue;
    x[i]! -= dz * RIGHT;
    z[i]! += dx * RIGHT;
  }
}

/** A uniform cubic B-spline through the points at `s` (its ends held), or the way it goes there (`d` 1). */
function spline(p: Float64Array, s: number, d: 0 | 1): number {
  const n = p.length;
  if (n === 1) return d === 0 ? p[0]! : 0;
  const i = Math.min(n - 2, Math.max(0, Math.floor(s)));
  const u = s - i;
  const v = 1 - u;
  const p0 = p[Math.max(0, i - 1)]!;
  const p1 = p[i]!;
  const p2 = p[i + 1]!;
  const p3 = p[Math.min(n - 1, i + 2)]!;
  if (d === 1) return -v * v * p0 + (3 * u * u - 4 * u) * p1 + (-3 * u * u + 2 * u + 1) * p2 + u * u * p3;
  return (
    (v * v * v * p0 +
      (3 * u * u * u - 6 * u * u + 4) * p1 +
      (-3 * u * u * u + 3 * u * u + 3 * u + 1) * p2 +
      u * u * u * p3) /
    6
  );
}

/** Which side of the way somebody walks: the first of the two on the left, the other on the right. */
export function sideOf(slot: 0 | 1, alone: boolean): number {
  if (alone) return 0;
  return slot === 0 ? -HALF_APART : HALF_APART;
}
