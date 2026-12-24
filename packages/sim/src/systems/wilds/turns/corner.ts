// The wood takes back a corner of a field. It was the wood's before it was anybody's, and the wood has not
// forgotten which corner: never more than a quarter of what the farm has, never across the middle of it, and by
// the second summer it is a copse worth walking round.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Terrain, treeValue } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { apart, beside, type Land } from '../land';
import { piecesRound, treesRound } from './round';
import { speciesHere } from './saplings';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** A field this small is let alone; of any other it takes a sixth, and so many tiles at the least and the most. */
const FIELD = 20;
const SHARE = 6;
const LEAST = 3;
const MOST = 9;
/** Trees within this many tiles: the wood has to be there to take it. */
const WOOD = 4;
const TREES = 5;
const EDGE = 2;

/** Every farm's field, by its owner. */
function fields(land: Land): Map<number, number[]> {
  const out = new Map<number, number[]>();
  land.state.map.fieldOwner.forEach((own, i) => {
    if (!own) return;
    const list = out.get(own);
    if (list) list.push(i);
    else out.set(own, [i]);
  });
  return out;
}

/** Whether a field with these gone is still all in as many pieces as it was. */
function holds(field: ReadonlySet<number>, gone: ReadonlySet<number>): boolean {
  const pieces = (has: (i: number) => boolean): number => {
    const seen = new Set<number>();
    let n = 0;
    for (const start of field) {
      if (!has(start) || seen.has(start)) continue;
      n++;
      const queue = [start];
      seen.add(start);
      for (let h = 0; h < queue.length; h++)
        for (const j of beside(queue[h]!)) {
          if (!field.has(j) || !has(j) || seen.has(j)) continue;
          seen.add(j);
          queue.push(j);
        }
    }
    return n;
  };
  return pieces((i) => !gone.has(i)) <= pieces(() => true);
}

export const corner: WildTurn = {
  id: 'corner',

  grounds(land) {
    const { state } = land;
    const m = state.map;
    const out: Ground[] = [];
    for (const [farm, tiles] of [...fields(land)].sort((a, b) => a[0] - b[0])) {
      const n = Math.min(MOST, Math.floor(tiles.length / SHARE));
      if (tiles.length < FIELD || n < LEAST) continue;
      const field = new Set(tiles);
      for (const i of tiles) {
        // A corner: at least two of its sides are not the farm's.
        if (beside(i).filter((j) => !field.has(j)).length < 2 || m.lot[i]) continue;
        const trees = treesRound(state, [i], WOOD);
        if (trees < TREES) continue;
        const mine = tiles
          .filter((j) => !m.lot[j] && apart(i, j) <= 4)
          .sort((a, b) => steps(a, i) - steps(b, i) || a - b)
          .slice(0, n);
        if (mine.length < LEAST || !holds(field, new Set(mine))) continue;
        // (The farm's own door, and anybody else's, are well clear of it.)
        if (mine.some((j) => land.home[j]! < 3)) continue;
        out.push(
          ground(
            mine.map((j) => [j, WILD_PARTS.copse]),
            i,
            trees * 2 + mine.length * 2 + roll(state, 'wilds-corner', 6, i, farm),
          ),
        );
      }
    }
    return best(out);
  },

  edits: (state, move) =>
    move.tiles.map((tile) => ({
      tile,
      unsown: true as const,
      terrain: Terrain.forestFloor,
      // Two in three of them have something coming up already.
      tree: roll(state, 'wilds-copse', 3, tile) < 2 ? treeValue(speciesHere(state, tile), 1) : 0,
    })),

  /** Hedge or fence along the edge it means to come over. */
  count: (state, move) => piecesRound(state, move.tiles, EDGE, ['hedge', 'fence', 'wall', 'low-wall']),
};

function steps(a: number, b: number): number {
  return Math.abs((a % S) - (b % S)) + Math.abs(Math.floor(a / S) - Math.floor(b / S));
}
