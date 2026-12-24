// The hill opens a spring. The turf goes soft, and then it goes, and there is a bowl of stone with water coming up
// in it as clear as nothing at all. It runs from then on, summer and winter; the homes near it drink from it, and
// the grass below it is green in August.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Terrain } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { FERTILITY_TOP } from '../../weather/silt';
import { beside, isFree, nearness, type Land } from '../land';
import { piecesRound, treesRound } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** How far up the hill it has to be, how far down it runs, and the good it does the ground. */
const UP = 3;
const RUNS = 5;
const GREEN = 12;
const GREENER = 24;
const RING = 2;

const turf = (land: Land, i: number): boolean => {
  const m = land.state.map;
  return isFree(land, i) && m.terrain[i] !== Terrain.rock && m.terrain[i] !== Terrain.sand;
};

export const spring: WildTurn = {
  id: 'spring',

  grounds(land) {
    const m = land.state.map;
    const out: Ground[] = [];
    for (let z = 14; z < S - 14; z++)
      for (let x = 14; x < S - 14; x++) {
        const i = z * S + x;
        if (m.height[i]! < UP || m.tree[i] || m.deposit[i] || !turf(land, i)) continue;
        const near = nearness(land, i);
        if (near === 0) continue;
        // Down the slope from it, by the lowest way, a tile at a time.
        const run = [i];
        for (let t = i; run.length <= RUNS;) {
          const next = beside(t)
            .filter((j) => !run.includes(j) && turf(land, j) && m.height[j]! <= m.height[t]!)
            .sort((a, b) => m.height[a]! - m.height[b]! || a - b)[0];
          if (next === undefined) break;
          run.push(next);
          t = next;
        }
        const falls = m.height[i]! - m.height[run[run.length - 1]!]!;
        if (run.length < 4 || falls < 1) continue;
        out.push(
          ground(
            run.map((t, k) => [t, k === 0 ? WILD_PARTS.spring : WILD_PARTS.damp]),
            i,
            // (Out in the open: a spring wants finding.)
            near * 2 +
              falls * 5 +
              run.length -
              Math.min(12, treesRound(land.state, run, 1)) * 3 +
              roll(land.state, 'wilds-spring', 4, i),
          ),
        );
      }
    return best(out);
  },

  edits: (state, move) =>
    move.tiles.map((tile, k) => ({
      tile,
      terrain: Terrain.meadow,
      ...(move.parts[k] === WILD_PARTS.spring
        ? { piece: { def: 'valley-spring', rot: roll(state, 'wilds-spring', 64, tile) } }
        : {
            fertility: Math.min(
              FERTILITY_TOP,
              state.map.fertility[tile]! + (move.answered ? GREENER : GREEN),
            ),
          }),
    })),

  /** Somewhere to sit and listen to it. */
  count: (state, move) => piecesRound(state, [move.tile], RING + 1, ['seat', 'bench']),
};
