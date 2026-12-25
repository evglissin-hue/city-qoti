// What the town does to the land, counted where it is done: one line at the command or the system that
// does it. A deed is a content row (`wildDeeds`); it says whose it is and what one of them is worth. The
// points wait in `pending` until the month turns (./regard.ts), and the count is kept for the year, to be
// told back to the two of you.
import { content, WILD_POWERS, wildDeedById, type WildDeedDef } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { WildDeed, WorldState } from '../../contracts';
import { Road, treeStage } from '../../map/layers';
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

/**
 * What a deed comes to by now, its points moved into `pending`. Two that undo each other (trees felled, trees
 * planted) are one sum: whichever there is more of counts for the difference, and the other for nothing.
 */
function reckon(state: WorldState, def: WildDeedDef): void {
  const { deeds, pending } = state.wilds;
  const row = deeds.find((d) => d.id === def.id);
  const other = def.against ? deeds.find((d) => d.id === def.against) : undefined;
  const settle = (d: WildDeed | undefined, of: WildDeedDef | undefined, n: number): void => {
    if (!d || !of) return;
    const now = n > 0 ? worth(of, n) : 0;
    pending[WILD_POWERS.indexOf(of.power)]! += now - d.points;
    d.points = now;
  };
  settle(row, def, (row?.n ?? 0) - (other?.n ?? 0));
  settle(other, def.against ? wildDeedById.get(def.against) : undefined, (other?.n ?? 0) - (row?.n ?? 0));
}

/** The town did `n` more of this. */
export function deed(state: WorldState, id: string, n = 1): void {
  const def = wildDeedById.get(id);
  if (!def || n <= 0 || !isStandard(state)) return;
  deedRow(state, id).n += n;
  reckon(state, def);
}

/**
 * One of this year's is taken back: a hedge dug up again the way it went in, a sapling pulled out, a sum
 * done over. Nobody is thanked for it and nobody is blamed. False when there was none to take back.
 */
export function takeBack(state: WorldState, id: string, n = 1): boolean {
  const def = wildDeedById.get(id);
  const row = state.wilds.deeds.find((d) => d.id === id);
  if (!def || !row || row.n < n) return false;
  row.n -= n;
  reckon(state, def);
  if (row.n === 0) state.wilds.deeds.splice(state.wilds.deeds.indexOf(row), 1);
  return true;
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

/** A tree goes into the ground: the wood's, and the river's or the hill's by where it stands. */
export function plantedDeed(state: WorldState, tile: number): void {
  deed(state, 'planted');
  if (riverNear(state, tile, OWN_TREES)) deed(state, 'bank-planted');
  else if (state.map.height[tile]! >= UPHILL) deed(state, 'slope-planted');
}

/** The tree on a tile is about to come down. A sapling is only a planting taken back, where there was one. */
export function felledDeed(state: WorldState, tile: number): void {
  const v = state.map.tree[tile]!;
  if (!v) return;
  const bank = riverNear(state, tile, OWN_TREES);
  const slope = !bank && state.map.height[tile]! >= UPHILL;
  if (treeStage(v) === 0 && takeBack(state, 'planted')) {
    if (bank) takeBack(state, 'bank-planted');
    if (slope) takeBack(state, 'slope-planted');
    return;
  }
  deed(state, 'felled');
  if (bank) deed(state, 'bank-bared');
  if (slope) deed(state, 'slope-bared');
}

/** Something is going up over these tiles: what stands there is felled, and the bank may be built on. */
export function builtDeed(state: WorldState, tiles: readonly (readonly [number, number])[]): void {
  let bank = false;
  for (const [x, z] of tiles) {
    const i = z * S + x;
    felledDeed(state, i);
    bank ||= riverNear(state, i, ON_THE_BANK);
  }
  if (bank) deed(state, 'bank-built');
}

/** Something that stood on these tiles is gone again. */
export function clearedDeed(state: WorldState, tiles: readonly (readonly [number, number])[]): void {
  if (tiles.some(([x, z]) => riverNear(state, z * S + x, ON_THE_BANK))) takeBack(state, 'bank-built');
}

/** Road going down where there was none: over a tree, hard along the river's edge, or through the wood. */
export function roadDeed(state: WorldState, tile: number, hard: boolean): void {
  if (state.map.road[tile]) return;
  felledDeed(state, tile);
  if (state.map.water[tile]) return;
  if (hard && riverNear(state, tile, ON_THE_BANK)) deed(state, 'bank-paved');
  else if (inTheWood(state, tile)) deed(state, 'cut-through');
}

/** The road on a tile is about to come up. */
export function roadGoneDeed(state: WorldState, tile: number): void {
  const road = state.map.road[tile]!;
  if (!road || state.map.water[tile]) return;
  if (road >= Road.lane && riverNear(state, tile, ON_THE_BANK)) takeBack(state, 'bank-paved');
  else if (inTheWood(state, tile)) takeBack(state, 'cut-through');
}

/** A piece put down or taken up: hedges are the wood's, reeds the river's, and a seat with a view the hill's. */
export function pieceDeed(state: WorldState, def: string, tile: number, placed: boolean): void {
  const tags = content.decorById.get(def)?.tags ?? [];
  const hedge = tags.includes('hedge');
  const reeds = tags.includes('reeds');
  const high = tags.includes('seat') && state.map.height[tile]! >= UPHILL;
  if (placed) {
    if (hedge) deed(state, 'hedge-laid');
    if (reeds) deed(state, 'reeds');
    if (high) deed(state, 'high-seat');
    return;
  }
  if (hedge && !takeBack(state, 'hedge-laid')) deed(state, 'hedge-grubbed');
  if (reeds) takeBack(state, 'reeds');
  if (high) takeBack(state, 'high-seat');
}

/** Ground raised or lowered. */
export function groundDeed(state: WorldState, tiles: readonly number[]): void {
  for (const i of tiles) felledDeed(state, i);
  deed(state, 'leveled', tiles.length);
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
