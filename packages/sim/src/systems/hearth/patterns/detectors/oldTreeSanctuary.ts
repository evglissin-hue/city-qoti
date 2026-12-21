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
  /** It makes the page. */
  valid: boolean;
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

/** What a grove needs to make the page. */
export interface GroveNeeds {
  trees: number;
  seats: number;
  flowers: number;
}

/**
 * The groves by the wildflower pieces (and the seat pieces too with `bySeats`, for the closest
 * attempt): each grown tree within `spread` of such a piece heads a grove of the grown trees within
 * `spread` of it. Heads are judged one by one in tile order, each grove on its own, so a grove beside
 * a bigger one (or one too near a house) is still found; a grove that makes the page claims its
 * trees, and later groves sharing one are skipped. Every grove not skipped is returned, `valid` or
 * not, for the closest attempt.
 */
export function groves(
  state: WorldState,
  spread: number,
  clear: number,
  need: GroveNeeds,
  bySeats = false,
): Grove[] {
  const heads = new Set<number>();
  for (const piece of state.decor) {
    if (!isWildflower(piece.def) && !(bySeats && isSeat(piece.def))) continue;
    const t = tileOf(piece);
    const px = t % S;
    for (const head of treesAround(state, px, (t - px) / S, spread)) heads.add(head);
  }
  const out: Grove[] = [];
  const taken = new Set<number>();
  for (const head of [...heads].sort((a, b) => a - b)) {
    if (taken.has(head)) continue;
    const hx = head % S;
    const trees = treesAround(state, hx, (head - hx) / S, spread);
    if (trees.some((x) => taken.has(x))) continue;
    const seats = piecesNear(state, trees, spread, (d) => isSeat(d.def)).map((d) => d.id);
    const flowers = piecesNear(state, trees, spread, (d) => isWildflower(d.def)).map((d) => d.id);
    // The building check reads the most tiles, so a grove too small is never measured for it.
    const built = trees.length >= need.trees ? builtNear(state, trees, clear) : 0;
    const valid =
      trees.length >= need.trees &&
      built === 0 &&
      seats.length >= need.seats &&
      flowers.length >= need.flowers;
    if (valid) for (const x of trees) taken.add(x);
    out.push({ trees, built, seats, flowers, valid });
  }
  return out;
}

export const oldTreeSanctuary: Detector = (state, def) => {
  const need = {
    trees: param(def, 'trees', 3),
    seats: param(def, 'seats', 2),
    flowers: param(def, 'flowers', 3),
  };
  const out: SiteCandidate[] = [];
  for (const g of groves(state, param(def, 'spread', 3), param(def, 'clear', 4), need)) {
    if (g.valid) out.push({ anchor: g.trees[0]!, members: [...g.seats, ...g.flowers], tiles: g.trees });
  }
  return out;
};
