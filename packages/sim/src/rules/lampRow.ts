// The lamps along one straight road, in the order somebody walking it comes to them (a thing that takes two:
// systems/duets/acts/lamps.ts). The sim lights by it and the screens leave dark by it, so it reads nothing but
// the pieces themselves.
import { content, LAMPS } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '../constants';

/** What of a piece it reads (a `Decor` and a `DecorView` both fit). */
export interface LampPiece {
  id: number;
  def: string;
  fx: number;
  fz: number;
}

export interface LampRow<T extends LampPiece = LampPiece> {
  /** The lamps, in order along the road. */
  lamps: T[];
  /** The road runs along x, or along z. */
  axis: 0 | 1;
  /** The row of tiles it runs in: the z of a road along x, the x of one along z. */
  row: number;
}

/** How far along its road a piece stands, and how far to the side of its middle, in tiles. */
export const alongOf = (d: Pick<LampPiece, 'fx' | 'fz'>, axis: 0 | 1): number =>
  (axis === 0 ? d.fx : d.fz) / TILE_FP;
export const asideOf = (d: Pick<LampPiece, 'fx' | 'fz'>, axis: 0 | 1, row: number): number =>
  (axis === 0 ? d.fz : d.fx) / TILE_FP - row - 0.5;

export const isLantern = (d: Pick<LampPiece, 'def'>): boolean =>
  content.decorById.get(d.def)?.tags.includes('lantern') === true;

/** The road tile abreast of a lamp. */
export function abreast(d: Pick<LampPiece, 'fx' | 'fz'>, axis: 0 | 1, row: number): number {
  const u = Math.floor(alongOf(d, axis));
  return axis === 0 ? row * MAP_SIZE + u : u * MAP_SIZE + row;
}

/** Two that stand together are one lamp to somebody walking by: of the two, the one across from the last. */
export function lampsApart<T extends LampPiece>(lamps: readonly T[], axis: 0 | 1, row: number): T[] {
  const out: T[] = [];
  const left = (d: T): boolean => asideOf(d, axis, row) < 0;
  for (const d of lamps) {
    const last = out[out.length - 1];
    if (!last || alongOf(d, axis) - alongOf(last, axis) >= LAMPS.nearest) {
      out.push(d);
      continue;
    }
    const before = out[out.length - 2];
    if (!before || left(before) !== left(last) || left(d) === left(last)) continue;
    if (alongOf(d, axis) - alongOf(before, axis) <= LAMPS.farthest) out[out.length - 1] = d;
  }
  return out;
}

/** The lamps from abreast of `tile` to the piece `last`, or null while there is no such row of them. */
export function lampRow<T extends LampPiece>(
  pieces: Iterable<T>,
  tile: number,
  last: number,
): LampRow<T> | null {
  const lanterns = [...pieces].filter(isLantern);
  const end = lanterns.find((d) => d.id === last);
  if (!end) return null;
  const x = tile % MAP_SIZE;
  const z = (tile - x) / MAP_SIZE;
  const axis = Math.abs(end.fx / TILE_FP - x - 0.5) >= Math.abs(end.fz / TILE_FP - z - 0.5) ? 0 : 1;
  const row = axis === 0 ? z : x;
  const from = axis === 0 ? x : z;
  const to = alongOf(end, axis);
  const beside = lanterns
    .filter((d) => {
      const u = alongOf(d, axis);
      return u >= from - 0.01 && u <= to + 0.001 && Math.abs(asideOf(d, axis, row)) <= LAMPS.beside;
    })
    .sort((a, b) => alongOf(a, axis) - alongOf(b, axis) || a.id - b.id);
  const lamps = lampsApart(beside, axis, row);
  return lamps.length >= LAMPS.least ? { lamps, axis, row } : null;
}
