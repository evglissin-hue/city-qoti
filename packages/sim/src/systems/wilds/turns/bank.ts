// The river takes a bite of an empty bank and leaves a shoal of gravel across from it. It moves over, as
// rivers do: into the outside of its own bend, two tiles deep in the middle, never narrower than it was;
// and what it drops on the other side is a beach at the water's own level, dry and nobody's, with a heap of
// good stone on it.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { Terrain, Water } from '../../../map/layers';
import type { TileEdit } from '../change';
import { isFree, isRiver, nearness, riverRows, tileAt, type Land, type RiverRows } from '../land';
import { RIVER_LEAST, RIVER_STEP } from '../safety';
import { piecesRound, plantable, treesRound } from './round';
import { best, ground, type Ground, type Marked, type WildTurn } from './turn';

const S = MAP_SIZE;

/** How deep the bite is, row by row, and how wide the shoal across from it: the fullest first. */
const SHAPES: readonly { take: readonly number[]; leave: readonly number[] }[] = [
  { take: [1, 1, 2, 2, 1, 1], leave: [0, 1, 1, 1, 1, 0] },
  { take: [1, 2, 2, 2, 1], leave: [0, 1, 1, 1, 0] },
  { take: [1, 2, 2, 1], leave: [0, 1, 1, 0] },
  { take: [1, 1, 1, 1, 1], leave: [0, 1, 1, 1, 0] },
];
/** The highest ground it can get its teeth into. */
const LOW = 1;
/** What it leaves on the shoal: good clean stone, for whoever comes with a barrow. */
const HEAP = { piece: { def: 'gravel-heap' } } as const;
/** Rows from a new bite to the last island. */
const ISLE_ROOM = 3;
/** Roots hold a bank this near the bite; there must be room for more of them than the answer asks. */
const ROOTS = 2;
const ROOM = 9;

/** How the river bends at a row: above 0 the outside of the bend is the high bank. */
function bendAt(rows: RiverRows, a: number): number {
  const mid = (k: number): number => rows.lo[k]! + rows.hi[k]!;
  const k = 6;
  if (a < k || a >= S - k || rows.lo[a - k]! < 0 || rows.lo[a + k]! < 0) return 0;
  return 2 * mid(a) - mid(a - k) - mid(a + k);
}

/** One bite: `a0` its first row, `dir` 1 for the high bank and -1 for the low one. */
function bite(
  land: Land,
  rows: RiverRows,
  a0: number,
  dir: 1 | -1,
  shape: (typeof SHAPES)[number],
): Ground | null {
  const m = land.state.map;
  const n = shape.take.length;
  const parts: [number, number][] = [];
  let trees = 0;
  let near = 0;
  const lo: number[] = [];
  const hi: number[] = [];
  for (let k = -ISLE_ROOM; k < n + ISLE_ROOM; k++)
    if (rows.split[a0 + k] || rows.lo[a0 + k]! < 0) return null;
  for (let k = 0; k < n; k++) {
    const a = a0 + k;
    const edge = dir > 0 ? rows.hi[a]! : rows.lo[a]!;
    const far = dir > 0 ? rows.lo[a]! : rows.hi[a]!;
    for (let j = 1; j <= shape.take[k]!; j++) {
      const i = tileAt(rows, a, edge + dir * j);
      if (!isFree(land, i) || m.height[i]! > LOW || m.terrain[i] === Terrain.rock || m.deposit[i])
        return null;
      parts.push([i, WILD_PARTS.river]);
      if (m.tree[i]) trees++;
      near += nearness(land, i);
    }
    // What is left of the bank behind it: land, and low.
    const back = tileAt(rows, a, edge + dir * (shape.take[k]! + 1));
    if (m.water[back] || m.height[back]! > LOW || m.road[back]) return null;
    for (let j = 0; j < shape.leave[k]!; j++) {
      const i = tileAt(rows, a, far + dir * j);
      const shore = tileAt(rows, a, far - dir);
      if (land.kept[i] || m.road[i] || m.water[shore] || land.kept[shore] || m.height[shore]! > LOW)
        return null;
      parts.push([i, WILD_PARTS.shoal]);
    }
    lo.push(dir > 0 ? rows.lo[a]! + shape.leave[k]! : rows.lo[a]! - shape.take[k]!);
    hi.push(dir > 0 ? rows.hi[a]! + shape.take[k]! : rows.hi[a]! - shape.leave[k]!);
  }
  for (let k = 0; k <= n; k++) {
    const a = a0 + k;
    const l0 = k === 0 ? rows.lo[a - 1]! : lo[k - 1]!;
    const h0 = k === 0 ? rows.hi[a - 1]! : hi[k - 1]!;
    const l1 = k === n ? rows.lo[a]! : lo[k]!;
    const h1 = k === n ? rows.hi[a]! : hi[k]!;
    if (Math.abs(l1 - l0) > RIVER_STEP || Math.abs(h1 - h0) > RIVER_STEP) return null;
    if (Math.min(h0, h1) - Math.max(l0, l1) + 1 < 2) return null;
    if (k < n && h1 - l1 + 1 < RIVER_LEAST) return null;
  }
  const bites = parts.filter(([, p]) => p === WILD_PARTS.river);
  if (
    plantable(
      land,
      bites.map(([t]) => t),
      ROOTS,
    ) < ROOM
  )
    return null;
  const mid = bites[Math.floor(bites.length / 2)]![0];
  if (near === 0) return null;
  const out = bendAt(rows, a0 + (n >> 1)) * dir;
  // It goes where it was going: the outside of a bend first, out in the open, where people will see it.
  const score =
    Math.floor(near / bites.length) * 3 + Math.max(-6, Math.min(12, out * 3)) + parts.length * 2 - trees * 4;
  return ground(parts, mid, score);
}

export const bank: WildTurn = {
  id: 'bank',

  grounds(land) {
    const rows = land.river;
    if (!rows) return [];
    const out: Ground[] = [];
    for (let a = 12; a < S - 18; a++)
      for (const dir of [1, -1] as const)
        for (const shape of SHAPES) {
          const g = bite(land, rows, a, dir, shape);
          if (!g) continue;
          out.push(g);
          break;
        }
    return best(out);
  },

  edits(state, move) {
    // The gravel is heaped where the shoal is widest: in the middle of it.
    const shoal = move.tiles.filter((_, k) => move.parts[k] === WILD_PARTS.shoal);
    const heap = shoal[shoal.length >> 1];
    const out: TileEdit[] = move.tiles.map((tile, k) =>
      move.parts[k] === WILD_PARTS.river
        ? { tile, water: Water.river, terrain: Terrain.water, height: 0, tree: 0 }
        : { tile, water: Water.none, terrain: Terrain.sand, height: 0, ...(tile === heap && HEAP) },
    );
    return withBed(state, out);
  },

  count: rootsAt,
};

/**
 * The deep water follows the river: in every row a change touches, its middle third is deep, as the
 * valley's own river was laid.
 */
export function withBed(state: WorldState, edits: TileEdit[]): TileEdit[] {
  const rows = riverRows(state);
  if (!rows) return edits;
  const water = state.map.water;
  const byTile = new Map(edits.map((e) => [e.tile, e]));
  const after = (i: number): number => byTile.get(i)?.water ?? water[i]!;
  const touched = new Set(edits.filter((e) => e.water !== undefined).map((e) => rowOf(rows, e.tile)));
  for (const a of [...touched].sort((x, y) => x - y)) {
    // Each run of water across the row, on its own (an island parts it in two).
    let from = -1;
    for (let c = 0; c <= S; c++) {
      const wet = c < S && isRiver(after(tileAt(rows, a, c)));
      if (wet && from < 0) from = c;
      if (wet || from < 0) continue;
      const wide = c - from;
      const third = Math.floor(wide / 3);
      for (let k = from; k < c; k++) {
        const i = tileAt(rows, a, k);
        const deep = third > 0 && k >= from + third && k < c - third;
        const want = deep ? Water.riverDeep : Water.river;
        if (after(i) === want) continue;
        const own = byTile.get(i);
        if (own) own.water = want;
        else {
          const e: TileEdit = { tile: i, water: want };
          byTile.set(i, e);
          edits.push(e);
        }
      }
      from = -1;
    }
  }
  return edits;
}

/** Which row of the river a tile is in. */
function rowOf(rows: Pick<RiverRows, 'ns'>, tile: number): number {
  return rows.ns ? Math.floor(tile / S) : tile % S;
}

/** Roots along a bank: trees and beds of reeds within a step or two of what the river has marked out. */
export function rootsAt(state: WorldState, move: Marked): number {
  const bank = move.tiles.filter((_, k) => move.parts[k] === WILD_PARTS.river);
  return treesRound(state, bank, ROOTS) + piecesRound(state, bank, ROOTS, ['reeds']);
}
