// Festival Ground: an open lawn `lawn` (6) tiles square or more, up to `maxLawn` (10) (no building,
// road, water or field on it), holding `kept` (2) or more festival pieces a seat chose to keep, with
// `seats` (4) or more seat pieces on it or at its edge (1 tile out). Each kept piece looks at the
// open squares around it; of those that make the page, the smallest is the site (then the one with
// the smallest north-west tile), so a ground that gains a piece keeps its square and its anchor.
// Overlapping lawns count once. Anchored on the lawn's north-west tile.
import { MAP_SIZE } from '../../../../constants';
import type { Decor, EntityId, Rect, WorldState } from '../../../../contracts';
import { decorInRect } from '../../../../conditions/geo';
import { type Detector, param, type SiteCandidate, tileOf } from '../shared';
import { openGround } from './village';
import { isSeat } from './town';

const S = MAP_SIZE;

/** The best lawn around one kept piece, as the page measures it. */
export interface FestivalLawn {
  /** The lawn's square, or null when no open square of the size holds the piece. */
  rect: Rect | null;
  /** Its north-west tile, or where the piece stands without one. */
  x: number;
  z: number;
  kept: EntityId[];
  seats: EntityId[];
}

/** Festival pieces kept as decor, by id. */
export function keptPieces(state: WorldState): Decor[] {
  return state.decor.filter((d) => d.festival?.kept === true);
}

/** A decor piece's tile, worked out once for the squares around one kept piece. */
interface Near {
  d: Decor;
  x: number;
  z: number;
}

/**
 * The open squares of `minSize` to `maxSize` tiles holding a kept piece, skipping those overlapping
 * `taken`: the first that makes the page (the smallest, then the smallest north-west tile), else the
 * fullest (most kept pieces, then most seats up to `needSeats`), for the closest attempt.
 */
export function lawnAround(
  state: WorldState,
  piece: Decor,
  minSize: number,
  maxSize: number,
  needKept: number,
  needSeats: number,
  taken: readonly Rect[] = [],
): { lawn: FestivalLawn; valid: boolean } {
  const t = tileOf(piece);
  const px = t % S;
  const pz = (t - px) / S;
  // Blocked ground in the box any square can reach, as a prefix sum: a square is open when its sum is 0.
  const bx = Math.max(0, px - maxSize + 1);
  const bz = Math.max(0, pz - maxSize + 1);
  const ex = Math.min(S - 1, px + maxSize - 1);
  const ez = Math.min(S - 1, pz + maxSize - 1);
  const w = ex - bx + 2;
  const sum = new Int32Array(w * (ez - bz + 2));
  for (let z = bz; z <= ez; z++) {
    let row = 0;
    for (let x = bx; x <= ex; x++) {
      if (!openGround(state, x, z)) row++;
      sum[(z - bz + 1) * w + (x - bx + 1)] = sum[(z - bz) * w + (x - bx + 1)]! + row;
    }
  }
  const blocked = (x0: number, z0: number, x1: number, z1: number) =>
    sum[(z1 - bz + 1) * w + (x1 - bx + 1)]! -
    sum[(z0 - bz) * w + (x1 - bx + 1)]! -
    sum[(z1 - bz + 1) * w + (x0 - bx)]! +
    sum[(z0 - bz) * w + (x0 - bx)]!;
  const near: Near[] = decorInRect(state, [px - maxSize, pz - maxSize, px + maxSize, pz + maxSize])
    .filter((d) => d.festival?.kept || isSeat(d.def))
    .sort((a, b) => a.id - b.id)
    .map((d) => {
      const dt = tileOf(d);
      return { d, x: dt % S, z: (dt - (dt % S)) / S };
    });
  let found: FestivalLawn | null = null;
  let fullest: FestivalLawn | null = null;
  let fullestScore = -1;
  for (let size = minSize; size <= maxSize && !found; size++) {
    for (let z0 = pz - size + 1; z0 <= pz && !found; z0++) {
      for (let x0 = px - size + 1; x0 <= px && !found; x0++) {
        const x1 = x0 + size - 1;
        const z1 = z0 + size - 1;
        if (x0 < 0 || z0 < 0 || x1 >= S || z1 >= S || x1 < px || z1 < pz) continue;
        if (taken.some((o) => x0 <= o[2] && x1 >= o[0] && z0 <= o[3] && z1 >= o[1])) continue;
        if (blocked(x0, z0, x1, z1) > 0) continue;
        const kept: EntityId[] = [];
        const seats: EntityId[] = [];
        for (const { d, x, z } of near) {
          if (x < x0 - 1 || x > x1 + 1 || z < z0 - 1 || z > z1 + 1) continue;
          if (d.festival?.kept && x >= x0 && x <= x1 && z >= z0 && z <= z1) kept.push(d.id);
          if (isSeat(d.def)) seats.push(d.id);
        }
        const lawn: FestivalLawn = { rect: [x0, z0, x1, z1], x: x0, z: z0, kept, seats };
        if (kept.length >= needKept && seats.length >= needSeats) found = lawn;
        const score = kept.length * 100 + Math.min(seats.length, needSeats);
        if (score > fullestScore) {
          fullest = lawn;
          fullestScore = score;
        }
      }
    }
  }
  if (found) return { lawn: found, valid: true };
  return { lawn: fullest ?? { rect: null, x: px, z: pz, kept: [piece.id], seats: [] }, valid: false };
}

export const festivalGround: Detector = (state, def) => {
  const size = param(def, 'lawn', 6);
  const maxSize = Math.max(size, param(def, 'maxLawn', 10));
  const needKept = param(def, 'kept', 2);
  const needSeats = param(def, 'seats', 4);
  const out: SiteCandidate[] = [];
  const kept = keptPieces(state);
  if (kept.length < needKept) return out;
  const taken: Rect[] = [];
  for (const piece of kept) {
    const { lawn, valid } = lawnAround(state, piece, size, maxSize, needKept, needSeats, taken);
    if (!valid || !lawn.rect) continue;
    const [x0, z0, x1, z1] = lawn.rect;
    taken.push(lawn.rect);
    const tiles: number[] = [];
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) tiles.push(z * S + x);
    out.push({ anchor: z0 * S + x0, members: [...lawn.kept, ...lawn.seats], tiles });
  }
  return out;
};
