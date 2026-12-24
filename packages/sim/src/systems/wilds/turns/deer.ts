// The wood sends its deer down for the winter. They keep to one piece of grass at its edge, and what they lie on
// and crop stays short from then on: a lawn nobody mows. They come back to it every winter after.
import { content, WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Terrain } from '../../../map/layers';
import { rngFromSeed } from '../../../rng/streams';
import { rankAtLeast } from '../../../state/village';
import { chunkOfTile } from '../../nature/habitats';
import { sight } from '../../nature/wildlife';
import { isFree, nearness, type Land } from '../land';
import { piecesRound, treesRound } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
const DEER = 'roe-deer';
/** The lawn's reach from its middle, and its tiles at the least and the most. */
const WIDE = 2;
const LEAST = 8;
const MOST = 12;
/** Trees within this many tiles of it: somewhere to go when a door bangs. */
const COVER = 4;
const TREES = [7, 34] as const;

const grass = (land: Land, i: number): boolean => {
  const m = land.state.map;
  return isFree(land, i) && !m.tree[i] && !m.deposit[i] && m.terrain[i] === Terrain.grass;
};

export const deer: WildTurn = {
  id: 'deer',

  grounds(land) {
    const { state } = land;
    const out: Ground[] = [];
    for (let z = 14; z < S - 14; z += 2)
      for (let x = 14; x < S - 14; x += 2) {
        const i = z * S + x;
        const near = nearness(land, i);
        if (near === 0 || land.home[i]! < 5 || !grass(land, i)) continue;
        const trees = treesRound(state, [i], COVER);
        if (trees < TREES[0] || trees > TREES[1]) continue;
        const parts: [number, number][] = [];
        for (let dz = -WIDE; dz <= WIDE; dz++)
          for (let dx = -WIDE; dx <= WIDE; dx++) {
            const j = i + dz * S + dx;
            if (dx * dx + dz * dz <= 5 && grass(land, j)) parts.push([j, WILD_PARTS.lawn]);
          }
        if (parts.length < LEAST) continue;
        parts.sort((a, b) => far(a[0], x, z) - far(b[0], x, z) || a[0] - b[0]);
        out.push(ground(parts.slice(0, MOST), i, near * 2 + parts.length * 2 + trees));
      }
    return best(out);
  },

  edits: (_state, move) => move.tiles.map((tile) => ({ tile, terrain: Terrain.meadow })),

  /** Something to stand behind: hedge, or trees of the town's own, about the place. */
  count: (state, move) => piecesRound(state, move.tiles, 3, ['hedge']) + treesRound(state, move.tiles, 1),

  after(state, ctx, move) {
    // Somebody sees them the first morning, if they were made welcome; in a town that keeps the Field Guide.
    const def = content.wildlifeById.get(DEER);
    if (!def || !move.answered || !rankAtLeast(state, 'village')) return;
    // (Its own dice: a page the deer fill in moves nobody else's.)
    const dice = rngFromSeed(`${state.seed}@${state.tick}`, 'wilds');
    sight(state, { ...ctx, rng: () => dice }, def, chunkOfTile(move.tile % S, Math.floor(move.tile / S)));
  },
};

function far(i: number, x: number, z: number): number {
  const dx = (i % S) - x;
  const dz = Math.floor(i / S) - z;
  return dx * dx + dz * dz;
}
