// What stands round a piece of ground: what the moves look for when they choose it, and what an answer is
// counted in (trees along a bank, hedge along a field, somewhere to sit).
import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '../../../constants';
import type { Decor, WorldState } from '../../../contracts';
import { Terrain } from '../../../map/layers';
import { apart, isFree, type Land } from '../land';

const S = MAP_SIZE;

/** Every tile within `by` of any of these (the larger of the two axes), them among them, sorted. */
export function around(tiles: readonly number[], by: number): number[] {
  const seen = new Set<number>();
  for (const t of tiles) {
    const x = t % S;
    const z = (t - x) / S;
    for (let dz = -by; dz <= by; dz++)
      for (let dx = -by; dx <= by; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx >= 0 && nz >= 0 && nx < S && nz < S) seen.add(nz * S + nx);
      }
  }
  return [...seen].sort((a, b) => a - b);
}

/** Trees of any age within `by` tiles of any of these. */
export function treesRound(state: WorldState, tiles: readonly number[], by: number): number {
  const { tree } = state.map;
  let n = 0;
  if (tiles.length > 1) {
    for (const i of around(tiles, by)) if (tree[i]) n++;
    return n;
  }
  // (Round one tile, which is what a search of the whole map asks, there is nothing to count twice.)
  for (const t of tiles) {
    const x = t % S;
    const z = (t - x) / S;
    for (let nz = Math.max(0, z - by); nz <= Math.min(S - 1, z + by); nz++)
      for (let nx = Math.max(0, x - by); nx <= Math.min(S - 1, x + by); nx++) if (tree[nz * S + nx]) n++;
  }
  return n;
}

export function pieceTile(d: Pick<Decor, 'fx' | 'fz'>): number {
  return Math.floor(d.fz / TILE_FP) * S + Math.floor(d.fx / TILE_FP);
}

/** Pieces wearing any of these tags within `by` tiles of any of these. */
export function piecesRound(
  state: WorldState,
  tiles: readonly number[],
  by: number,
  tags: readonly string[],
): number {
  let n = 0;
  for (const d of state.decor) {
    if (!content.decorById.get(d.def)?.tags.some((t) => tags.includes(t))) continue;
    const at = pieceTile(d);
    if (tiles.some((t) => apart(t, at) <= by)) n++;
  }
  return n;
}

/** Whether a road of any kind runs within `by` tiles of any of these. */
export function roadRound(state: WorldState, tiles: readonly number[], by: number): boolean {
  return around(tiles, by).some((i) => state.map.road[i]! > 0 && !state.map.water[i]);
}

/** Tiles round these that a tree could be planted on: what an answer in trees has to work with. */
export function plantable(land: Land, tiles: readonly number[], by: number): number {
  const m = land.state.map;
  let n = 0;
  for (const i of around(tiles, by))
    if (isFree(land, i) && !m.tree[i] && (m.terrain[i] === Terrain.grass || m.terrain[i] === Terrain.meadow))
      n++;
  return n;
}

/** The most and the least a run of tiles lies at. */
export function levels(state: WorldState, tiles: readonly number[]): [low: number, high: number] {
  let low = 99;
  let high = 0;
  for (const i of tiles) {
    low = Math.min(low, state.map.height[i]!);
    high = Math.max(high, state.map.height[i]!);
  }
  return [low, high];
}

/** The square of side `n` with its top left corner at a tile. */
export function square(tile: number, n: number): number[] {
  const out: number[] = [];
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) out.push(tile + z * S + x);
  return out;
}

/** Every tile well inside the map, in steps, for a search. */
export function* everywhere(step = 1, rim = 12): Generator<number> {
  for (let z = rim; z < S - rim; z += step) for (let x = rim; x < S - rim; x += step) yield z * S + x;
}
