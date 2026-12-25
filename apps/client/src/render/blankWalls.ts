// Where a building has a wall with nothing on it: the largest flat, empty rectangle on each side of its model,
// found by looking at the model square on from that side. A sign painter wants to know (wallSigns.ts).
import { AGE_STEP, SURFACE } from '@qoti/art';
import type { BufferGeometry } from 'three';

/** A blank place on a wall, in the model's own space. */
export interface BlankWall {
  /** The way it faces: x or z, and out along it or back. */
  nx: number;
  nz: number;
  /** The middle of it. */
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  /** What the wall is of there (a surface id, its age over it), and its color. */
  surface: number;
  color: [number, number, number];
}

/** How finely a wall is looked at (tiles). */
const CELL = 0.06;
/** The walls one can paint on. */
const PAINTABLE: ReadonlySet<number> = new Set([
  SURFACE.brick,
  SURFACE.plaster,
  SURFACE.stone,
  SURFACE.stucco,
  SURFACE.timber,
]);
/** Two pieces of wall this near one plane are one wall (tiles). */
const FLUSH = 0.006;
/** The least a sign can use. */
export const BLANK_LEAST = { width: 1.14, height: 0.54 } as const;

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** The largest rectangle of cells that hold one value, 0 being none: [column, row, columns, rows], or null. */
function largest(
  cells: Float32Array,
  cols: number,
  rows: number,
  worth: (w: number, h: number) => number,
): [number, number, number, number] | null {
  let best: [number, number, number, number] | null = null;
  let most = 0;
  const high = new Int32Array(cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = cells[r * cols + c]!;
      high[c] = v === 0 ? 0 : r > 0 && Math.abs(cells[(r - 1) * cols + c]! - v) < FLUSH ? high[c]! + 1 : 1;
    }
    for (let c = 0; c < cols; c++) {
      if (!high[c]) continue;
      let h = high[c]!;
      const v = cells[r * cols + c]!;
      for (let e = c; e < cols && high[e] && Math.abs(cells[r * cols + e]! - v) < FLUSH; e++) {
        h = Math.min(h, high[e]!);
        const w = worth((e - c + 1) * CELL, h * CELL);
        if (w > most) {
          most = w;
          best = [c, r - h + 1, e - c + 1, h];
        }
      }
    }
  }
  return best;
}

/** What one sees of a model square on from one side: how far out each cell's front is, and what is there. */
interface Look {
  nx: number;
  nz: number;
  /** Across, to the right as one looks at it. */
  ax: number;
  az: number;
  from: number;
  cols: number;
  deep: Float32Array;
  /** A corner of the piece of paintable, upright wall that is the front there; -1 where it is anything else. */
  whose: Int32Array;
}

/** The blank places of a model, at most one to a side, the best first. */
export function blankWalls(g: BufferGeometry): BlankWall[] {
  const p = g.getAttribute('position');
  const surf = g.getAttribute('surface');
  const col = g.getAttribute('color');
  if (!p || !surf || !col) return [];
  g.computeBoundingBox();
  const box = g.boundingBox!;
  const index = g.index;
  const corners = index ? index.count : p.count;
  const rows = Math.max(1, Math.ceil(Math.min(box.max.y, 4) / CELL));
  const looks = SIDES.map(([nx, nz]): Look => {
    const ax = nz;
    const az = -nx;
    const ends = [box.min.x * ax + box.min.z * az, box.max.x * ax + box.max.z * az];
    const from = Math.min(...ends);
    const cols = Math.max(1, Math.ceil((Math.max(...ends) - from) / CELL));
    const n = cols * rows;
    return {
      nx,
      nz,
      ax,
      az,
      from,
      cols,
      deep: new Float32Array(n).fill(-Infinity),
      whose: new Int32Array(n).fill(-1),
    };
  });
  const v = new Float32Array(9);
  for (let i = 0; i < corners; i += 3) {
    let first = 0;
    for (let k = 0; k < 3; k++) {
      const at = index ? index.getX(i + k) : i + k;
      if (k === 0) first = at;
      v[k * 3] = p.getX(at);
      v[k * 3 + 1] = p.getY(at);
      v[k * 3 + 2] = p.getZ(at);
    }
    // The way it faces, and so the sides it is seen from.
    const fx = (v[4]! - v[1]!) * (v[8]! - v[2]!) - (v[5]! - v[2]!) * (v[7]! - v[1]!);
    const fz = (v[3]! - v[0]!) * (v[7]! - v[1]!) - (v[4]! - v[1]!) * (v[6]! - v[0]!);
    const wall = PAINTABLE.has(surf.getX(first) % AGE_STEP) ? first : -1;
    for (const look of looks) if (fx * look.nx + fz * look.nz > 1e-6) lay(look, rows, v, wall);
  }
  const out: (BlankWall & { worth: number })[] = [];
  for (const { nx, nz, ax, az, from, cols, deep, whose } of looks) {
    const wall = new Float32Array(cols * rows);
    for (let i = 0; i < wall.length; i++) wall[i] = whose[i]! >= 0 ? deep[i]! + 100 : 0;
    const best = largest(wall, cols, rows, (w, h) =>
      w < BLANK_LEAST.width || h < BLANK_LEAST.height ? 0 : w * h,
    );
    if (!best) continue;
    const [k, r, kw, kh] = best;
    const at = (r + (kh >> 1)) * cols + k + (kw >> 1);
    const a = whose[at]!;
    const u = from + (k + kw / 2) * CELL;
    const d = deep[at]!;
    out.push({
      nx,
      nz,
      x: u * ax + d * nx,
      y: (r + kh / 2) * CELL,
      z: u * az + d * nz,
      width: kw * CELL,
      height: kh * CELL,
      surface: surf.getX(a),
      color: [col.getX(a), col.getY(a), col.getZ(a)],
      worth: kw * kh,
    });
  }
  return out.sort((a, b) => b.worth - a.worth).map(({ worth: _, ...w }) => w);
}

/** One triangle (three corners, x, y and z) as it is seen in a look; `wall` is what it says there if it stands upright. */
function lay(look: Look, rows: number, v: Float32Array, wall: number): void {
  const { nx, nz, ax, az, from, cols, deep, whose } = look;
  const ua = v[0]! * ax + v[2]! * az - from;
  const ub = v[3]! * ax + v[5]! * az - from;
  const uc = v[6]! * ax + v[8]! * az - from;
  const va = v[1]!;
  const vb = v[4]!;
  const vc = v[7]!;
  const area = (ub - ua) * (vc - va) - (uc - ua) * (vb - va);
  if (area < 1e-6) return;
  const da = v[0]! * nx + v[2]! * nz;
  const db = v[3]! * nx + v[5]! * nz;
  const dc = v[6]! * nx + v[8]! * nz;
  const says = Math.max(da, db, dc) - Math.min(da, db, dc) < FLUSH / 2 ? wall : -1;
  const c0 = Math.max(0, Math.ceil(Math.min(ua, ub, uc) / CELL - 0.5));
  const c1 = Math.min(cols - 1, Math.floor(Math.max(ua, ub, uc) / CELL - 0.5));
  const r0 = Math.max(0, Math.ceil(Math.min(va, vb, vc) / CELL - 0.5));
  const r1 = Math.min(rows - 1, Math.floor(Math.max(va, vb, vc) / CELL - 0.5));
  for (let r = r0; r <= r1; r++) {
    const y = (r + 0.5) * CELL;
    for (let k = c0; k <= c1; k++) {
      const u = (k + 0.5) * CELL;
      const wa = ((ub - u) * (vc - y) - (uc - u) * (vb - y)) / area;
      const wb = ((uc - u) * (va - y) - (ua - u) * (vc - y)) / area;
      const wc = 1 - wa - wb;
      if (wa < 0 || wb < 0 || wc < 0) continue;
      const d = wa * da + wb * db + wc * dc;
      const at = r * cols + k;
      if (d <= deep[at]!) continue;
      deep[at] = d;
      whose[at] = says;
    }
  }
}
