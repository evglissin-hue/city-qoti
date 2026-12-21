// Festival Ground: an open lawn `lawn` (6) tiles square or more (no building, road, water or field
// on it) holding `kept` (2) or more festival pieces a seat chose to keep, with `seats` (4) or more
// seat pieces on it or at its edge (1 tile out). Each kept piece looks for the lawn around it that
// holds the most kept pieces and seats; overlapping lawns count once. Anchored on the lawn's
// north-west tile.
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
  /** Where the piece stands. */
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

function lawnAt(
  state: WorldState,
  x0: number,
  z0: number,
  size: number,
  near: readonly Near[],
): FestivalLawn | null {
  const x1 = x0 + size - 1;
  const z1 = z0 + size - 1;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (!openGround(state, x, z)) return null;
  const kept: EntityId[] = [];
  const seats: EntityId[] = [];
  for (const { d, x, z } of near) {
    if (x < x0 - 1 || x > x1 + 1 || z < z0 - 1 || z > z1 + 1) continue;
    const on = x >= x0 && x <= x1 && z >= z0 && z <= z1;
    if (on && d.festival?.kept) kept.push(d.id);
    if (isSeat(d.def)) seats.push(d.id);
  }
  return { rect: [x0, z0, x1, z1], x: x0, z: z0, kept, seats };
}

/**
 * The fullest open lawn of `size` tiles square holding a piece, skipping squares that overlap
 * `taken`: most kept pieces, then most seats (up to `needSeats`), then the smallest anchor.
 */
export function lawnAround(
  state: WorldState,
  piece: Decor,
  size: number,
  needSeats: number,
  taken: readonly Rect[] = [],
): FestivalLawn {
  const t = tileOf(piece);
  const px = t % S;
  const pz = (t - px) / S;
  const near: Near[] = decorInRect(state, [px - size, pz - size, px + size, pz + size])
    .filter((d) => d.festival?.kept || isSeat(d.def))
    .sort((a, b) => a.id - b.id)
    .map((d) => {
      const dt = tileOf(d);
      return { d, x: dt % S, z: (dt - (dt % S)) / S };
    });
  let best: FestivalLawn | null = null;
  let bestScore = -1;
  for (let z0 = pz - size + 1; z0 <= pz; z0++) {
    for (let x0 = px - size + 1; x0 <= px; x0++) {
      if (x0 < 0 || z0 < 0 || x0 + size > S || z0 + size > S) continue;
      const r: Rect = [x0, z0, x0 + size - 1, z0 + size - 1];
      if (taken.some((o) => r[0] <= o[2] && r[2] >= o[0] && r[1] <= o[3] && r[3] >= o[1])) continue;
      const lawn = lawnAt(state, x0, z0, size, near);
      if (!lawn) continue;
      const score = lawn.kept.length * 100 + Math.min(lawn.seats.length, needSeats);
      if (score > bestScore) {
        best = lawn;
        bestScore = score;
      }
    }
  }
  return best ?? { rect: null, x: px, z: pz, kept: [piece.id], seats: [] };
}

export const festivalGround: Detector = (state, def) => {
  const size = param(def, 'lawn', 6);
  const needKept = param(def, 'kept', 2);
  const needSeats = param(def, 'seats', 4);
  const out: SiteCandidate[] = [];
  const kept = keptPieces(state);
  if (kept.length < needKept) return out;
  const taken: Rect[] = [];
  for (const piece of kept) {
    const lawn = lawnAround(state, piece, size, needSeats, taken);
    if (!lawn.rect || lawn.kept.length < needKept || lawn.seats.length < needSeats) continue;
    const [x0, z0, x1, z1] = lawn.rect;
    taken.push(lawn.rect);
    const tiles: number[] = [];
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) tiles.push(z * S + x);
    out.push({ anchor: z0 * S + x0, members: [...lawn.kept, ...lawn.seats], tiles });
  }
  return out;
};
