// What the town does to the land, counted where it is done: one line at the command or the system that
// does it. A deed is a content row (`wildDeeds`); it says whose it is and what one of them is worth. The
// points wait in `pending` until the month turns (./regard.ts), and the count is kept for the year, to be
// told back to the two of you.
import { WILD_POWERS, wildDeedById, type WildDeedDef } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { WildDeed, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { dayIndex } from '../economy/time';
import { isRiver } from './land';

const S = MAP_SIZE;

/** A tree this near the river is one of its own, and a building or a road this near is on its bank. */
const OWN_TREES = 3;
const ON_THE_BANK = 1;
/** Ground this many levels up is the hill's. */
export const UPHILL = 3;

/** What a count of a deed comes to: whole points, held to the most it may. */
export function worth(def: WildDeedDef, n: number): number {
  const points = Math.floor((n * Math.abs(def.points)) / (def.per ?? 1));
  const held = Math.min(def.most, points);
  return def.points < 0 ? -held : held;
}

/** The row of a deed this year, made when there is none. */
export function deedRow(state: WorldState, id: string): WildDeed {
  const list = state.wilds.deeds;
  let at = 0;
  while (at < list.length && list[at]!.id < id) at++;
  const row = list[at];
  if (row?.id === id) return row;
  const made: WildDeed = { id, n: 0, since: dayIndex(state.tick), points: 0 };
  list.splice(at, 0, made);
  return made;
}

/** The town did `n` more of this. */
export function deed(state: WorldState, id: string, n = 1): void {
  const def = wildDeedById.get(id);
  if (!def || n <= 0 || !isStandard(state)) return;
  const row = deedRow(state, id);
  row.n += n;
  const now = worth(def, row.n);
  state.wilds.pending[WILD_POWERS.indexOf(def.power)]! += now - row.points;
  row.points = now;
}

/** River water within `by` tiles of a tile. */
export function riverNear(state: WorldState, tile: number, by: number): boolean {
  const x = tile % S;
  const z = (tile - x) / S;
  for (let dz = -by; dz <= by; dz++)
    for (let dx = -by; dx <= by; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx >= 0 && nz >= 0 && nx < S && nz < S && isRiver(state.map.water[nz * S + nx]!)) return true;
    }
  return false;
}

/** A tree came down, or went into the ground: the wood's, and the river's or the hill's where it stood. */
export function treeDeed(state: WorldState, tile: number, planted: boolean): void {
  deed(state, planted ? 'planted' : 'felled');
  if (riverNear(state, tile, OWN_TREES)) deed(state, planted ? 'bank-planted' : 'bank-bared');
  else if (state.map.height[tile]! >= UPHILL) deed(state, planted ? 'slope-planted' : 'slope-bared');
}

/** Something was put up over these tiles: what stood there is felled, and the bank may be built on. */
export function builtDeed(state: WorldState, tiles: readonly number[], trees: number): void {
  if (trees > 0) deed(state, 'felled', trees);
  if (tiles.some((t) => riverNear(state, t, ON_THE_BANK))) deed(state, 'bank-built');
}

/** Road laid where there was none: hard along the river's edge, or through the wood. */
export function roadDeed(state: WorldState, tile: number, hard: boolean): void {
  if (state.map.water[tile]) return;
  if (hard && riverNear(state, tile, ON_THE_BANK)) deed(state, 'bank-paved');
  else if (inTheWood(state, tile)) deed(state, 'cut-through');
}

/** Trees on both sides of a tile, near enough that a way over it goes through and not round. */
function inTheWood(state: WorldState, tile: number): boolean {
  const x = tile % S;
  const z = (tile - x) / S;
  let n = 0;
  for (let dz = -2; dz <= 2; dz++)
    for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx >= 0 && nz >= 0 && nx < S && nz < S && state.map.tree[nz * S + nx]) n++;
    }
  return n >= 9;
}
