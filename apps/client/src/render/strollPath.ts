// Where two people out for a walk really put their feet (docs/spec/23-two-at-the-table.md, 3). The sim's way
// goes tile by tile and turns at right angles; people round their corners. A smooth line through the tiles
// (a cubic B-spline: the way it points turns as gently as the place it is at moves), and beside it the two
// of them, one either side. Pure: a function of the way and the step, the same on both screens.

export interface OnPath {
  x: number;
  z: number;
  /** The way one faces walking on (radians, 0 is +z). */
  heading: number;
}

const S = 192;

export class StrollPath {
  private readonly xs: Float64Array;
  private readonly zs: Float64Array;
  /** The last step. */
  readonly end: number;

  constructor(way: readonly number[]) {
    this.xs = Float64Array.from(way, (t) => (t % S) + 0.5);
    this.zs = Float64Array.from(way, (t) => Math.floor(t / S) + 0.5);
    this.end = Math.max(0, way.length - 1);
  }

  /** The line at a step (parts of one allowed; before the first and past the last it stands still). */
  at(step: number, out: OnPath = { x: 0, z: 0, heading: 0 }): OnPath {
    const n = this.xs.length;
    if (n === 0) return out;
    const s = Math.min(this.end, Math.max(0, step));
    const i = Math.min(Math.max(0, n - 2), Math.floor(s));
    const u = s - i;
    const a = Math.max(0, i - 1);
    const c = Math.min(n - 1, i + 1);
    const d = Math.min(n - 1, i + 2);
    const v = 1 - u;
    const w0 = (v * v * v) / 6;
    const w1 = (3 * u * u * u - 6 * u * u + 4) / 6;
    const w2 = (-3 * u * u * u + 3 * u * u + 3 * u + 1) / 6;
    const w3 = (u * u * u) / 6;
    out.x = this.xs[a]! * w0 + this.xs[i]! * w1 + this.xs[c]! * w2 + this.xs[d]! * w3;
    out.z = this.zs[a]! * w0 + this.zs[i]! * w1 + this.zs[c]! * w2 + this.zs[d]! * w3;
    const d0 = -v * v;
    const d1 = 3 * u * u - 4 * u;
    const d2 = -3 * u * u + 2 * u + 1;
    const d3 = u * u;
    const dx = this.xs[a]! * d0 + this.xs[i]! * d1 + this.xs[c]! * d2 + this.xs[d]! * d3;
    const dz = this.zs[a]! * d0 + this.zs[i]! * d1 + this.zs[c]! * d2 + this.zs[d]! * d3;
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

/** Half the space between the two of you, middle to middle (tiles): near enough to talk. */
export const HALF_APART = 0.19;

/** Which side of the way somebody walks: the first of the two on the left, the other on the right. */
export function sideOf(slot: 0 | 1, alone: boolean): number {
  if (alone) return 0;
  return slot === 0 ? -HALF_APART : HALF_APART;
}
