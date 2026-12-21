// Old Tree Sanctuary: a grove of `trees` (3) or more grown trees, each within `spread` (3) tiles of
// one of them, no building within `clear` (4) tiles of any of them, and `seats` (2) or more seat
// pieces and `flowers` (3) or more wildflower pieces within `spread` tiles of the trees. The game
// keeps no tree's age, so grown and left alone is what makes one old (Ruling 43). A grove is looked
// for around the trees by each wildflower piece (forests are large and wildflowers few; a sanctuary
// always has one by its trees), and anchored on its smallest tree tile.
import { MAP_SIZE } from '../../../../constants';
import type { EntityId, WorldState } from '../../../../contracts';
import { type Detector, param, type SiteCandidate, tileOf } from '../shared';
import { grownTreeAt, isSeat, nearTiles, piecesNear, tilesBounds } from './town';

const S = MAP_SIZE;
/** The pieces the page counts as wildflowers. */
const WILDFLOWERS = new Set(['wildflowers', 'wildflower-verge']);

export function isWildflower(defId: string): boolean {
  return WILDFLOWERS.has(defId);
}

/** One grove round a tree, as the page measures it. */
export interface Grove {
  /** Its grown trees' tiles, ascending. */
  trees: number[];
  /** Tiles of buildings standing too near the trees. */
  built: number;
  seats: EntityId[];
  flowers: EntityId[];
}

/** Grown tree tiles within `reach` of (x, z), ascending. */
function treesAround(state: WorldState, x: number, z: number, reach: number): number[] {
  const out: number[] = [];
  const r2 = reach * reach + reach;
  for (let dz = -reach; dz <= reach; dz++) {
    const tz = z + dz;
    if (tz < 0 || tz >= S) continue;
    for (let dx = -reach; dx <= reach; dx++) {
      const tx = x + dx;
      if (tx < 0 || tx >= S || dx * dx + dz * dz > r2) continue;
      if (grownTreeAt(state, tz * S + tx)) out.push(tz * S + tx);
    }
  }
  return out;
}

/** Building tiles within `clear` of the trees. */
function builtNear(state: WorldState, trees: readonly number[], clear: number): number {
  const [x0, z0, x1, z1] = tilesBounds(trees);
  const occupant = state.map.occupant;
  let n = 0;
  for (let z = Math.max(0, z0 - clear); z <= Math.min(S - 1, z1 + clear); z++)
    for (let x = Math.max(0, x0 - clear); x <= Math.min(S - 1, x1 + clear); x++)
      if (occupant[z * S + x] && nearTiles(x, z, trees, clear)) n++;
  return n;
}

/**
 * The groves by the wildflower pieces (and the seat pieces too with `bySeats`, for the closest
 * attempt), whatever they lack: for each piece, each grown tree
 * within `spread` of it heads a grove of the grown trees within `spread` of that tree. The fullest
 * grove by a piece is kept; groves sharing a tree with one kept before are skipped.
 */
export function groves(
  state: WorldState,
  spread: number,
  clear: number,
  needTrees: number,
  bySeats = false,
): Grove[] {
  const out: Grove[] = [];
  const taken = new Set<number>();
  const tried = new Set<number>();
  for (const piece of state.decor) {
    if (!isWildflower(piece.def) && !(bySeats && isSeat(piece.def))) continue;
    const t = tileOf(piece);
    const px = t % S;
    let best: number[] | null = null;
    for (const head of treesAround(state, px, (t - px) / S, spread)) {
      if (tried.has(head) || taken.has(head)) continue;
      tried.add(head);
      const hx = head % S;
      const trees = treesAround(state, hx, (head - hx) / S, spread);
      if (trees.some((x) => taken.has(x))) continue;
      if (!best || trees.length > best.length) best = trees;
    }
    if (!best) continue;
    for (const x of best) taken.add(x);
    const seats = piecesNear(state, best, spread, (d) => isSeat(d.def)).map((d) => d.id);
    const flowers = piecesNear(state, best, spread, (d) => isWildflower(d.def)).map((d) => d.id);
    // The building check reads the most tiles, so a grove too small is never measured for it.
    const built = best.length >= needTrees ? builtNear(state, best, clear) : 0;
    out.push({ trees: best, built, seats, flowers });
  }
  return out;
}

export const oldTreeSanctuary: Detector = (state, def) => {
  const needTrees = param(def, 'trees', 3);
  const needSeats = param(def, 'seats', 2);
  const needFlowers = param(def, 'flowers', 3);
  const out: SiteCandidate[] = [];
  for (const g of groves(state, param(def, 'spread', 3), param(def, 'clear', 4), needTrees)) {
    if (g.trees.length < needTrees || g.built > 0) continue;
    if (g.seats.length < needSeats || g.flowers.length < needFlowers) continue;
    out.push({ anchor: g.trees[0]!, members: [...g.seats, ...g.flowers], tiles: g.trees });
  }
  return out;
};
