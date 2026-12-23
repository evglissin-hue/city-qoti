// The Big Plant: the longest stretch of road with a tree on either hand at every step, once they are taller
// than whoever planted them. A tree a step along counts, so an avenue wants one every three steps.
import { MAP_SIZE } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { treeStage } from '../../../map/layers';
import { pieceTile, tagged } from '../measure';
import type { CardRule } from './rule';

const S = MAP_SIZE;
/** The stage a tree is taller than you at. */
const TALL = 2;

function tallTrees(state: WorldState): Uint8Array {
  const out = new Uint8Array(S * S);
  const tree = state.map.tree;
  for (let i = 0; i < tree.length; i++) if (tree[i] !== 0 && treeStage(tree[i]!) >= TALL) out[i] = 1;
  for (const d of state.decor) if (tagged(d.def, 'tree')) out[pieceTile(d)] = 1;
  return out;
}

/** Whether there is a tree to one side of a step: within `near` tiles across, a step along either way. */
function lined(trees: Uint8Array, x: number, z: number, dx: number, dz: number, near: number): boolean {
  for (let across = 1; across <= near; across++)
    for (let along = -1; along <= 1; along++) {
      const tx = x + dx * across + (dx === 0 ? along : 0);
      const tz = z + dz * across + (dz === 0 ? along : 0);
      if (tx >= 0 && tz >= 0 && tx < S && tz < S && trees[tz * S + tx]) return true;
    }
  return false;
}

/** The longest avenue in the valley, in steps. */
export function longestAvenue(state: WorldState, near: number): number {
  const road = state.map.road;
  const trees = tallTrees(state);
  let best = 0;
  for (const eastWest of [true, false]) {
    for (let a = 0; a < S; a++) {
      let run = 0;
      for (let b = 0; b < S; b++) {
        const x = eastWest ? b : a;
        const z = eastWest ? a : b;
        const both =
          road[z * S + x] !== 0 &&
          (eastWest
            ? lined(trees, x, z, 0, -1, near) && lined(trees, x, z, 0, 1, near)
            : lined(trees, x, z, -1, 0, near) && lined(trees, x, z, 1, 0, near));
        run = both ? run + 1 : 0;
        if (run > best) best = run;
      }
    }
  }
  return best;
}

export const bigPlant: CardRule = {
  ask: (state, def) => ({
    target: Math.max(def.n.least!, longestAvenue(state, def.n.near!) + def.n.more!),
    data: [],
  }),
  count: (state, _u, def) => longestAvenue(state, def.n.near!),
  live: true,
  words: (_state, _u, def) => [['near', String(def.n.near)]],
};
