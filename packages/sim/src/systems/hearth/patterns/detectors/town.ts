// Shared bits for the Town's pages: pieces near a set of tiles (a rounded reach, as the rest of the
// Book counts it), seats, lights and grown trees. Each page's file exports the measure its detector
// and its closest attempt both read, so what the Book asks for is what the page needs.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../../../constants';
import type { Decor, Rect, WorldState } from '../../../../contracts';
import { decorInRect } from '../../../../conditions/geo';
import { TREE_MATURE, treeStage } from '../../../../map/layers';
import { tileOf } from '../shared';

const S = MAP_SIZE;

const SEATS = new Set(content.decor.filter((d) => d.tags.includes('seat')).map((d) => d.id));
const LIGHTS = new Set(content.decor.filter((d) => d.tags.includes('lantern')).map((d) => d.id));

/** A seat piece: a bench, a log seat, deck chairs (tag 'seat'). */
export function isSeat(defId: string): boolean {
  return SEATS.has(defId);
}

/** A lantern, a lamp post or a gas lamp (tag 'lantern'). */
export function isLight(defId: string): boolean {
  return LIGHTS.has(defId);
}

/** A tree on the map grown to its full height. */
export function grownTreeAt(state: WorldState, i: number): boolean {
  const v = state.map.tree[i]!;
  return v !== 0 && treeStage(v) >= TREE_MATURE;
}

/** The bounding rect of a list of tiles. */
export function tilesBounds(tiles: readonly number[]): Rect {
  let x0 = S;
  let z0 = S;
  let x1 = -1;
  let z1 = -1;
  for (const t of tiles) {
    const x = t % S;
    const z = (t - x) / S;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return [x0, z0, x1, z1];
}

/** True when tile (x, z) is within `reach` steps of one of `tiles` (a rounded disk, as geo's `within`). */
export function nearTiles(x: number, z: number, tiles: readonly number[], reach: number): boolean {
  const r2 = reach * reach + reach;
  for (const t of tiles) {
    const dx = (t % S) - x;
    const dz = Math.floor(t / S) - z;
    if (dx * dx + dz * dz <= r2) return true;
  }
  return false;
}

/**
 * Decor matching `keep` standing within `reach` of one of `tiles`, sorted by id. For the small sets
 * the Town's pages measure (a grove, the edge of a river path); larger ones use taggedAlong.
 */
export function piecesNear(
  state: WorldState,
  tiles: readonly number[],
  reach: number,
  keep: (d: Decor) => boolean,
): Decor[] {
  if (tiles.length === 0) return [];
  const [x0, z0, x1, z1] = tilesBounds(tiles);
  const out: Decor[] = [];
  for (const d of decorInRect(state, [x0 - reach, z0 - reach, x1 + reach, z1 + reach])) {
    if (!keep(d)) continue;
    const t = tileOf(d);
    const x = t % S;
    if (nearTiles(x, (t - x) / S, tiles, reach)) out.push(d);
  }
  out.sort((a, b) => a.id - b.id);
  return out;
}
