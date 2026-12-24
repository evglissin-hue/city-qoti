// The hill lays a drift. The wind brings all of it to one place in one night, as high as a gate, and there it stays
// till May: round the end of it is quicker than over it. The children think it is the best thing the hill has ever
// done. When it goes, it goes into the ground, slowly, and the ground remembers.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Terrain } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { apart, isFree, nearness } from '../land';
import { piecesRound } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
const UP = 2;
/** How it lies: a long bank with its back to the north, thin at the ends. */
const LIES: readonly (readonly [dx: number, dz: number])[] = [
  [-3, 0],
  [-2, 0],
  [-1, 0],
  [0, 0],
  [1, 0],
  [2, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];
/** What breaks the wind has to be this near it. */
const WINDWARD = 4;

export const drift: WildTurn = {
  id: 'drift',

  grounds(land) {
    const m = land.state.map;
    const out: Ground[] = [];
    for (let z = 15; z < S - 15; z++)
      for (let x = 16; x < S - 16; x++) {
        const i = z * S + x;
        if (m.height[i]! < UP || !isFree(land, i)) continue;
        const near = nearness(land, i);
        if (near === 0) continue;
        const tiles = LIES.map(([dx, dz]) => i + dz * S + dx);
        const ok = tiles.every(
          (t) =>
            isFree(land, t) &&
            !m.tree[t] &&
            !m.deposit[t] &&
            Math.abs(m.height[t]! - m.height[i]!) <= 1 &&
            (m.terrain[t] === Terrain.grass || m.terrain[t] === Terrain.meadow),
        );
        if (!ok) continue;
        out.push(
          ground(
            tiles.map((t) => [t, WILD_PARTS.drift]),
            i,
            near * 2 + m.height[i]! * 2 + roll(land.state, 'wilds-drift', 5, i),
          ),
        );
      }
    return best(out);
  },

  edits(state, move) {
    // One wind made it: every length of it lies along the bank, its lee to the same side, give or take a gust.
    const lee = roll(state, 'wilds-drift', 2, move.tile, 1) * 32;
    return move.tiles.map((tile) => ({
      tile,
      // (Higher in the middle.)
      piece: {
        def: apart(tile, move.tile) <= 1 ? 'snowdrift' : 'low-snowdrift',
        rot: (lee + 63 + roll(state, 'wilds-drift', 3, tile, 2)) % 64,
      },
    }));
  },

  /** Hedge or fence to windward: snow lies where the wind drops it. */
  count: (state, move) => piecesRound(state, move.tiles, WINDWARD, ['hedge', 'fence', 'wall', 'low-wall']),
};
