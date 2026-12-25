// The wood gives up a giant. One of its oldest comes down in the night, all three tiles of it, out into the open
// where it can be got at: roots, trunk and crown. It is timber for whoever wants to saw it up, and a very good
// seat for whoever does not; the beetles have a view of their own.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Terrain, TREE_MATURE, TREE_SPECIES, treeSpecies, treeStage, treeValue } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { reachOf } from '../../../state/reach';
import { isFree, nearness } from '../land';
import { treesRound } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** The four ways it can come down, and how a piece lying that way is turned (of 64). */
const WAYS: readonly (readonly [step: number, rot: number])[] = [
  [1, 0],
  [S, 16],
  [-1, 32],
  [-S, 48],
];
/** Trees near it: it is one of the wood's, and stands at its edge. */
const COMPANY = [5, 30] as const;
/** Trees within two tiles of where it lies, at the most: it falls outward, into the open, where it can be sat on. */
const OPEN = 9;
/** It is a tree people have looked up at: an oak for choice, or a maple. A rowan that comes down is firewood. */
const GIANTS: ReadonlySet<number> = new Set([TREE_SPECIES.oak, TREE_SPECIES.maple]);

export const giant: WildTurn = {
  id: 'giant',

  grounds(land) {
    const { state } = land;
    const m = state.map;
    // Near enough to see it from a window is not enough: across the river it is a seat nobody ever sits on.
    const walked = reachOf(state);
    const out: Ground[] = [];
    for (let z = 14; z < S - 14; z++)
      for (let x = 14; x < S - 14; x++) {
        const i = z * S + x;
        const v = m.tree[i]!;
        if (!v || treeStage(v) < TREE_MATURE || !GIANTS.has(treeSpecies(v)) || !isFree(land, i)) continue;
        const near = nearness(land, i);
        if (near === 0 || land.home[i]! < 4) continue;
        const trees = treesRound(state, [i], 3);
        if (trees < COMPANY[0] || trees > COMPANY[1]) continue;
        for (const [step] of WAYS) {
          const [a, b] = [i + step, i + step * 2];
          if (
            ![a, b].every(
              (t) => isFree(land, t) && !m.tree[t] && !m.deposit[t] && m.height[t] === m.height[i],
            )
          )
            continue;
          if (m.terrain[a] === Terrain.rock || m.terrain[b] === Terrain.rock || !walked[a]) continue;
          const close = treesRound(state, [b], 2);
          if (close > OPEN) continue;
          out.push(
            ground(
              [
                [i, WILD_PARTS.roots],
                [a, WILD_PARTS.trunk],
                [b, WILD_PARTS.crown],
              ],
              a,
              near * 2 -
                close * 4 +
                (treeSpecies(v) === TREE_SPECIES.oak ? 24 : 0) +
                roll(state, 'wilds-giant', 8, i),
            ),
          );
        }
      }
    return best(out);
  },

  edits(state, move) {
    const at = (part: number): number => move.tiles[move.parts.indexOf(part)]!;
    const roots = at(WILD_PARTS.roots);
    const rot = WAYS.find(([step]) => step === at(WILD_PARTS.trunk) - roots)?.[1] ?? 0;
    const species = treeSpecies(state.map.tree[roots]!) || 1;
    return [
      // Where it was asked after, it leaves one of its own in the hole.
      {
        tile: roots,
        terrain: Terrain.forestFloor,
        ...(move.answered
          ? { tree: treeValue(species, 1) }
          : { tree: 0, piece: { def: 'giant-roots', rot } }),
      },
      { tile: at(WILD_PARTS.trunk), piece: { def: 'giant-trunk', rot } },
      { tile: at(WILD_PARTS.crown), piece: { def: 'giant-crown', rot } },
    ];
  },

  /** Young trees put in about it, to follow it. */
  count(state, move) {
    let n = 0;
    const x = move.tile % S;
    const z = Math.floor(move.tile / S);
    for (let dz = -4; dz <= 4; dz++)
      for (let dx = -4; dx <= 4; dx++) {
        const v = state.map.tree[(z + dz) * S + x + dx]!;
        if (v && treeStage(v) < TREE_MATURE) n++;
      }
    return n;
  },
};
