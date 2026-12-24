// The hill gives up a standing stone. It is twice as tall as anybody, it leans a little, and it has been there a
// very long time; the only odd thing about it is that it was not there yesterday.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Terrain } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { apart, isFree, nearness, type Land } from '../land';
import { around, levels, piecesRound } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
const UP = 3;
/** Nothing higher within this many tiles: it can be seen, and it can see. */
const TOP = 4;

const open = (land: Land, i: number): boolean => {
  const m = land.state.map;
  return isFree(land, i) && !m.deposit[i] && m.terrain[i] !== Terrain.rock && m.terrain[i] !== Terrain.sand;
};

export const menhir: WildTurn = {
  id: 'menhir',

  grounds(land) {
    const m = land.state.map;
    const out: Ground[] = [];
    for (let z = 15; z < S - 15; z++)
      for (let x = 15; x < S - 15; x++) {
        const i = z * S + x;
        const h = m.height[i]!;
        if (h < UP || m.tree[i] || !open(land, i)) continue;
        const near = nearness(land, i);
        if (near === 0) continue;
        const ring = around([i], 1);
        if (!ring.every((t) => open(land, t))) continue;
        const [low, high] = levels(land.state, ring);
        if (high - low > 1) continue;
        const higher = around([i], TOP).filter((t) => m.height[t]! > h).length;
        if (higher > 12) continue;
        const trees = ring.filter((t) => m.tree[t]).length;
        out.push(
          ground(
            ring.map((t) => [t, t === i ? WILD_PARTS.menhir : WILD_PARTS.ring]),
            i,
            near * 2 + h * 4 - higher * 2 - trees * 5 + roll(land.state, 'wilds-menhir', 4, i),
          ),
        );
      }
    return best(out);
  },

  edits(state, move) {
    // Where somebody had put a seat out it has brought a smaller one, to be company.
    const second = move.tiles[roll(state, 'wilds-menhir', 4, move.tile, 1) * 2]!;
    return move.tiles.map((tile, k) => ({
      tile,
      terrain: Terrain.meadow,
      tree: 0,
      ...(move.parts[k] === WILD_PARTS.menhir
        ? { piece: { def: 'standing-stone', rot: roll(state, 'wilds-menhir', 64, tile, 2) } }
        : move.answered &&
          tile === second &&
          apart(tile, move.tile) > 0 && { piece: { def: 'leaning-stone', rot: 9 } }),
    }));
  },

  /** Somewhere to sit where it will stand. */
  count: (state, move) => piecesRound(state, [move.tile], 4, ['seat', 'bench']),
};
