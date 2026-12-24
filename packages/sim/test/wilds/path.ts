// A walk nobody asked for, laid by the command as a player lays one: out from the town's own roads and into
// the trees, or along the foot of a slope. The autoplayer lays none, and the wood and the hill each have a move
// that is about one.
import { MAP_SIZE } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { executeCommand, type SimCtx } from '../../src/turn';
import { beside, isFree, readLand, type Land } from '../../src/systems/wilds/land';
import { plantable, treesRound } from '../../src/systems/wilds/turns/round';

const S = MAP_SIZE;
/** The moves that want one first, and where. */
export const IDLE: Readonly<Record<string, 'wood' | 'slope'>> = { overgrown: 'wood', slip: 'slope' };

/** How far out of town it goes, in tiles at the least and the most. */
const OUT = [9, 34] as const;
/** Walks to try before a valley is said to have no ground for one. */
const TRIES = 40;

/** The way from the town's roads to every free tile in reach: the tile before each, -1 where there is none. */
function ways(land: Land): { from: Int32Array; steps: Int32Array } {
  const m = land.state.map;
  const from = new Int32Array(S * S).fill(-1);
  const steps = new Int32Array(S * S).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < S * S; i++)
    if (m.road[i] && !m.water[i]) {
      steps[i] = 0;
      queue.push(i);
    }
  for (let h = 0; h < queue.length; h++) {
    const t = queue[h]!;
    if (steps[t]! >= OUT[1]) continue;
    for (const n of beside(t)) {
      if (steps[n]! >= 0 || m.occupant[n] || m.water[n] || m.fieldOwner[n] || m.lot[n] || m.deposit[n])
        continue;
      if (Math.abs(m.height[n]! - m.height[t]!) > 1 || (!isFree(land, n) && land.home[n]! > 3)) continue;
      steps[n] = steps[t]! + 1;
      from[n] = t;
      queue.push(n);
    }
  }
  return { from, steps };
}

/** Slope over a tile that could come down on it. */
const over = (land: Land, i: number): number[] => {
  const m = land.state.map;
  return beside(i).filter((j) => isFree(land, j) && m.height[j]! > m.height[i]! && !m.deposit[j]);
};

/** Lays one, and answers with its tiles, or null in a valley with no such ground. */
export function idlePath(state: WorldState, ctx: SimCtx, where: 'wood' | 'slope'): number[] | null {
  const land = readLand(state);
  const { from, steps } = ways(land);
  const walk = (to: number): number[] => {
    const out: number[] = [];
    for (let t = to; t >= 0 && steps[t]! > 0; t = from[t]!) out.push(t);
    return out;
  };
  const found: { tiles: number[]; score: number }[] = [];
  for (let i = 0; i < S * S; i++) {
    if (steps[i]! < OUT[0] || !isFree(land, i)) continue;
    const tiles = walk(i);
    const end = tiles.slice(0, 6);
    if (!end.every((t) => isFree(land, t))) continue;
    if (where === 'wood') {
      // (Through the trees, not under them: a walk is for looking about.)
      found.push({ tiles, score: 60 - Math.abs(treesRound(state, end, 2) - 13) * 4 - tiles.length });
      continue;
    }
    if (end.slice(0, 3).some((t) => over(land, t).length === 0)) continue;
    const slope = end.flatMap((t) => over(land, t));
    const room = plantable(land, slope, 2);
    if (room >= 9) found.push({ tiles, score: room * 2 - treesRound(state, slope, 1) * 2 - tiles.length });
  }
  found.sort((a, b) => b.score - a.score || a.tiles[0]! - b.tiles[0]!);
  // (The best of them, or the next when a bench stands in the middle of it. A trail is laid from the town.)
  for (const { tiles } of found.slice(0, TRIES)) {
    const laid = [...tiles].reverse().map((t): [number, number] => [t % S, Math.floor(t / S)]);
    const cmd = { t: 'road.paint', kind: 'path', tiles: laid } as const;
    if (executeCommand(state, { seat: 0, seq: 1, cmd }, ctx)) return tiles;
  }
  return null;
}
