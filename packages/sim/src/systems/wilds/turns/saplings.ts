// The wood seeds a meadow. A dozen saplings come up in the grass outside its edge, of the trees that stand
// there, far enough apart to walk between. They grow as any other does; nobody has to have planted them.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { Terrain, treeSpecies, treeValue } from '../../../map/layers';
import { roll } from '../../../rng/roll';
import { isFree, nearness, type Land } from '../land';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** How far the seed falls from its middle, and how many saplings come of it at the least and the most. */
const FALLS = 3;
const LEAST = 7;
const MOST = 12;
/** Trees of the wood within this many tiles of the middle: enough to be its edge, too few to be its inside. */
const EDGE = 5;
const TREES = [8, 40] as const;

function treesNear(state: WorldState, x: number, z: number, by: number): number {
  let n = 0;
  for (let dz = -by; dz <= by; dz++)
    for (let dx = -by; dx <= by; dx++) if (state.map.tree[(z + dz) * S + x + dx]) n++;
  return n;
}

/** Whether a sapling could come up here: open grass, nobody's, with room round it. */
function takesRoot(land: Land, i: number): boolean {
  const m = land.state.map;
  return (
    isFree(land, i) &&
    !m.tree[i] &&
    !m.deposit[i] &&
    (m.terrain[i] === Terrain.grass ||
      m.terrain[i] === Terrain.meadow ||
      m.terrain[i] === Terrain.forestFloor)
  );
}

/** A tree of the kind that stands nearest, or now and then another that stands about here. */
export function speciesHere(state: WorldState, tile: number): number {
  const x = tile % S;
  const z = (tile - x) / S;
  const seen: number[] = [];
  for (let r = 1; r <= 8 && seen.length < 6; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const nx = x + dx;
        const nz = z + dz;
        const v = nx < 0 || nz < 0 || nx >= S || nz >= S ? 0 : state.map.tree[nz * S + nx]!;
        if (v) seen.push(treeSpecies(v));
      }
  return seen.length === 0 ? 2 : seen[roll(state, 'wilds-seed', Math.min(6, seen.length), tile)]!;
}

export const saplings: WildTurn = {
  id: 'saplings',

  grounds(land) {
    const { state } = land;
    const out: Ground[] = [];
    for (let z = 12; z < S - 12; z += 2)
      for (let x = 12; x < S - 12; x += 2) {
        const i = z * S + x;
        const near = nearness(land, i);
        if (near === 0 || !takesRoot(land, i)) continue;
        const trees = treesNear(state, x, z, EDGE);
        if (trees < TREES[0] || trees > TREES[1]) continue;
        const parts: [number, number][] = [];
        for (let dz = -FALLS; dz <= FALLS; dz++)
          for (let dx = -FALLS; dx <= FALLS; dx++) {
            // Every other tile, and not every one of those: seed is not sown in rows.
            if (((dx + dz) & 1) !== 0 || dx * dx + dz * dz > 12) continue;
            const j = (z + dz) * S + x + dx;
            if (takesRoot(land, j) && roll(state, 'wilds-falls', 100, j) < 78)
              parts.push([j, WILD_PARTS.sapling]);
          }
        if (parts.length < LEAST) continue;
        const list = parts.sort(
          (a, b) => roll(state, 'wilds-falls', 1000, a[0], 1) - roll(state, 'wilds-falls', 1000, b[0], 1),
        );
        const kept = list.slice(0, MOST);
        if (!kept.some(([t]) => t === i)) kept[0] = [i, WILD_PARTS.sapling];
        const meadow = kept.filter(([t]) => state.map.terrain[t] === Terrain.meadow).length;
        out.push(ground(kept, i, near * 2 + kept.length * 3 + meadow * 2 - Math.abs(trees - 20)));
      }
    return best(out);
  },

  edits: (state, move) =>
    move.tiles.map((tile) => ({ tile, tree: treeValue(speciesHere(state, tile), move.answered ? 1 : 0) })),

  /** Trees of the town's own set among them, or near enough to be company. */
  count(state, move) {
    let n = 0;
    const x = move.tile % S;
    const z = (move.tile - x) / S;
    const by = FALLS + 2;
    for (let dz = -by; dz <= by; dz++)
      for (let dx = -by; dx <= by; dx++) {
        const i = (z + dz) * S + x + dx;
        if (state.map.tree[i] && !move.tiles.includes(i)) n++;
      }
    return n;
  },
};
