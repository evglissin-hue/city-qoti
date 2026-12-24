// What one of the fifteen moves is to the sim: where it could be made, what it makes of the ground, and
// how far its answer has come. Its words and weights are its row in content (`wildTurns`, by the same id).
import type { TickCtx, WildMove, WorldState } from '../../../contracts';
import type { TileEdit } from '../change';
import type { Land } from '../land';

/** A piece of ground a move could be made on. */
export interface Ground {
  /** The tiles it changes, sorted, and what becomes of each (`WILD_PARTS`). */
  tiles: number[];
  parts: number[];
  /** The one it is marked at, and named for. */
  tile: number;
  /** The better the ground, the higher: every turn has a scale of its own. */
  score: number;
}

/** As much of a move as its ground needs. */
export type Marked = Pick<WildMove, 'tiles' | 'parts' | 'tile'> & Partial<Pick<WildMove, 'answered'>>;

export interface WildTurn {
  /** A content turn id. */
  id: string;
  /** Where it could be made, the best first: a dozen are plenty, since each is asked if it is safe. */
  grounds(land: Land): Ground[];
  /** What each tile becomes. A gift that has been answered may give more, on the same tiles. */
  edits(state: WorldState, move: Marked): TileEdit[];
  /** What the answer counts, as it stands now: roots along a bank, feet on a path. */
  count(state: WorldState, move: Marked): number;
  /** Whatever it leaves besides the ground: a piece, goods, somebody looking out of the trees. */
  after?(state: WorldState, ctx: TickCtx, move: WildMove): void;
}

/** The best `n` of a list of grounds: by score, and of equals the first on the map. */
export function best(list: Ground[], n = 12): Ground[] {
  return list
    .sort((a, b) => b.score - a.score || a.tile - b.tile || a.tiles.length - b.tiles.length)
    .slice(0, n);
}

/** Tiles with what becomes of them, sorted by tile. */
export function ground(
  parts: readonly (readonly [tile: number, part: number])[],
  tile: number,
  score: number,
): Ground {
  const list = [...parts].sort((a, b) => a[0] - b[0]);
  return { tiles: list.map(([t]) => t), parts: list.map(([, p]) => p), tile, score };
}
