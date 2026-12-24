// The hill bares a ledge. The turf slides off it like a blanket, and under the turf is stone: good stone, in
// courses, as if it had been put by. It is as large as a quarry, by what is certainly a coincidence.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Deposit, Terrain } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { isFree, nearness, type Land } from '../land';
import { levels, roadRound, square } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** Its side in tiles, and how far up the hill it has to be. */
const SIDE = 3;
const UP = 2;

const bare = (land: Land, i: number): boolean => {
  const m = land.state.map;
  return isFree(land, i) && !m.deposit[i] && m.terrain[i] !== Terrain.sand;
};

export const ledge: WildTurn = {
  id: 'ledge',

  grounds(land) {
    const m = land.state.map;
    const out: Ground[] = [];
    for (let z = 14; z < S - 16; z++)
      for (let x = 14; x < S - 16; x++) {
        const i = z * S + x;
        if (m.height[i]! < UP || !bare(land, i)) continue;
        const near = nearness(land, i);
        if (near === 0) continue;
        const tiles = square(i, SIDE);
        if (!tiles.every((t) => bare(land, t))) continue;
        const [low, high] = levels(land.state, tiles);
        // On the slope, and still level enough to stand something on.
        if (low < UP || high - low > 1) continue;
        const trees = tiles.filter((t) => m.tree[t]).length;
        out.push(
          ground(
            tiles.map((t) => [t, WILD_PARTS.ledge]),
            i + S + 1,
            near * 2 + high * 3 + (high - low) * 6 - trees * 4 + roll(land.state, 'wilds-ledge', 4, i),
          ),
        );
      }
    return best(out);
  },

  edits: (_state, move) =>
    move.tiles.map((tile) => ({
      tile,
      terrain: Terrain.rock,
      deposit: Deposit.stone,
      tree: 0,
      // Where there is a way up to it, some of it is lying loose.
      ...(move.answered && tile === move.tile && { piece: { def: 'loose-stone' } }),
    })),

  /** A way up to it. */
  count: (state, move) => (roadRound(state, move.tiles, 2) ? 1 : 0),
};
