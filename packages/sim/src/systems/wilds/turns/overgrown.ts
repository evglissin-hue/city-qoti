// The wood closes a path nobody walked. It has been watching it since the spring, and it is as good as its word:
// ferns to the knee, a sapling or two where the middle was, and brambles over the lot, which are at least in fruit.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Road, Terrain, treeValue } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { beside, nearness, type Land } from '../land';
import { piecesRound, treesRound } from './round';
import { speciesHere } from './saplings';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** Tiles of it at the least and the most, and the feet a tile may have seen lately (the count halves each day). */
const LEAST = 3;
const MOST = 9;
const QUIET = 1;
/** Trees within two tiles: enough that it goes through somewhere, and best when it can still be seen from above. */
const TREES = 3;
const SEEN = 16;

/** A piece of path nobody has set foot on, out of everybody's way. */
function quiet(land: Land, i: number): boolean {
  const m = land.state.map;
  return (
    m.road[i] === Road.path &&
    !m.water[i] &&
    !m.occupant[i] &&
    !land.kept[i] &&
    m.footfallDay[i]! + m.footfallEve[i]! <= QUIET
  );
}

export const overgrown: WildTurn = {
  id: 'overgrown',

  grounds(land) {
    const { state } = land;
    const out: Ground[] = [];
    const seen = new Uint8Array(S * S);
    for (let i = S; i < S * (S - 1); i++) {
      if (seen[i] || !quiet(land, i)) continue;
      // The whole of it that is quiet, and then as much of its far end as one night is good for.
      const run = [i];
      seen[i] = 1;
      for (let h = 0; h < run.length; h++)
        for (const j of beside(run[h]!)) {
          if (seen[j] || !quiet(land, j)) continue;
          seen[j] = 1;
          run.push(j);
        }
      const ends = run.filter((t) => beside(t).filter((j) => state.map.road[j]).length <= 1);
      for (const from of ends.length > 0 ? ends : [run[0]!]) {
        const mine = [from];
        for (let h = 0; h < mine.length && mine.length < MOST; h++)
          for (const j of beside(mine[h]!))
            if (mine.length < MOST && run.includes(j) && !mine.includes(j)) mine.push(j);
        if (mine.length < LEAST) continue;
        const trees = treesRound(state, mine, 2);
        const mid = mine[mine.length >> 1]!;
        if (trees < TREES) continue;
        out.push(
          ground(
            mine.map((j) => [j, j === mid ? WILD_PARTS.bramble : WILD_PARTS.overgrown]),
            mid,
            (trees <= SEEN ? trees * 2 : Math.max(0, 2 * SEEN - (trees - SEEN))) +
              mine.length * 3 +
              Math.floor(nearness(land, mid) / 3),
          ),
        );
      }
    }
    return best(out);
  },

  edits: (state, move) =>
    move.tiles.map((tile, k) => ({
      tile,
      road: Road.none,
      terrain: Terrain.forestFloor,
      ...(move.parts[k] === WILD_PARTS.bramble
        ? { piece: { def: 'bramble-heap', rot: roll(state, 'wilds-bramble', 64, tile) } }
        : roll(state, 'wilds-overgrown', 3, tile) === 0 && { tree: treeValue(speciesHere(state, tile), 0) }),
    })),

  /** Somewhere to sit along it: a path with a seat on it is a path somebody walks. */
  count: (state, move) => piecesRound(state, move.tiles, 2, ['seat', 'bench', 'lantern']),
};
