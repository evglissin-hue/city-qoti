// The hill lets a slope slip. It lets it go across a path, a small slope and an unimportant path, and there is a way
// round; and what is lying across it in the morning is a ton or two of good stone that nobody had to dig for.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Road, Terrain } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { beside, isFree, nearness, type Land } from '../land';
import { plantable, treesRound } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** Path it covers, and slope it comes from, in tiles. */
const PATH = [1, 3] as const;
const SCAR = 6;
/** Roots hold a slope this near where it would go; and there has to be room for more of them. */
const ROOTS = 2;
const ROOM = 7;
/** Folk on a tile of it in a day, at the most: it does not pick the busy ones. */
const BUSY = 14;

const lies = (land: Land, i: number): boolean => {
  const m = land.state.map;
  return (
    m.road[i] === Road.path && !m.water[i] && !land.kept[i] && m.footfallDay[i]! + m.footfallEve[i]! <= BUSY
  );
};

/** Slope over a tile: beside it, higher, bare of anything of anybody's. */
const over = (land: Land, i: number): number[] => {
  const m = land.state.map;
  return beside(i).filter((j) => isFree(land, j) && m.height[j]! > m.height[i]! && !m.deposit[j]);
};

export const slip: WildTurn = {
  id: 'slip',

  grounds(land) {
    const { state } = land;
    const out: Ground[] = [];
    for (let i = S * 12; i < S * (S - 12); i++) {
      if (!lies(land, i) || over(land, i).length === 0) continue;
      const path = [i];
      for (let h = 0; h < path.length && path.length < PATH[1]; h++)
        for (const j of beside(path[h]!))
          if (path.length < PATH[1] && !path.includes(j) && lies(land, j) && over(land, j).length > 0)
            path.push(j);
      const slope: number[] = [];
      for (const p of path) for (const j of over(land, p)) if (!slope.includes(j)) slope.push(j);
      for (let h = 0; h < slope.length && slope.length < SCAR; h++)
        for (const j of over(land, slope[h]!)) if (slope.length < SCAR && !slope.includes(j)) slope.push(j);
      if (slope.length < 2 || path.length < PATH[0]) continue;
      const kept = slope.slice(0, SCAR);
      if (plantable(land, kept, ROOTS) < ROOM) continue;
      out.push(
        ground(
          [
            ...path.map((t): [number, number] => [t, WILD_PARTS.spill]),
            ...kept.map((t): [number, number] => [t, WILD_PARTS.scar]),
          ],
          i,
          20 +
            Math.floor(nearness(land, i) / 2) +
            kept.length * 3 -
            treesRound(state, kept, 1) * 2 +
            roll(state, 'wilds-slip', 5, i),
        ),
      );
    }
    return best(out);
  },

  edits: (state, move) =>
    move.tiles.map((tile, k) =>
      move.parts[k] === WILD_PARTS.spill
        ? {
            tile,
            road: Road.none,
            piece: { def: 'loose-stone', rot: roll(state, 'wilds-slip', 64, tile) },
          }
        : { tile, terrain: Terrain.rock, tree: 0 },
    ),

  /** Roots in the slope. */
  count(state, move) {
    const scar = move.tiles.filter((_, k) => move.parts[k] === WILD_PARTS.scar);
    return treesRound(state, scar, ROOTS);
  },
};
