// The river leaves an island. It lets go of both hands at once: a strip of low bank goes to one side, so there
// is a channel on either hand, and what was the edge of the river is left standing in the middle of it, three
// tiles of gravel with a willow on it. It is dry land and anybody's, once they have worked out how to get there.
import { TREE_SPECIES, Terrain, treeValue, Water } from '../../../map/layers';
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { TileEdit } from '../change';
import { isFree, nearness, tileAt, type Land, type RiverRows } from '../land';
import { RIVER_STEP } from '../safety';
import { treesRound } from './round';
import { withBed } from './bank';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** Rows the island lies along, and the rows of river it wants to itself either way. */
const LONG = 3;
const ROOM = 6;
/** The channel on either hand of it. */
const CHANNEL = 2;
/** The highest bank it takes, and how near the trees that please it stand. */
const LOW = 1;
const SHADE = 4;

/** An island about `a0`, the river let out on the high side (`dir` 1) or the low. */
function isle(land: Land, rows: RiverRows, a0: number, dir: 1 | -1): Ground | null {
  const m = land.state.map;
  for (let k = -ROOM; k < LONG + ROOM; k++) if (rows.split[a0 + k] || rows.lo[a0 + k]! < 0) return null;
  const parts: [number, number][] = [];
  const edge = (a: number): number => (dir > 0 ? rows.hi[a]! : rows.lo[a]!);
  const wide = (a: number): number => rows.hi[a]! - rows.lo[a]! + 1;
  let near = 0;
  // How far the bank has to give in each row: enough for a channel, the island and a channel; and half as
  // much in the row above and below, so the water comes round it and does not turn a corner.
  const gives: number[] = [];
  for (let k = -1; k <= LONG; k++) {
    const need = Math.max(0, CHANNEL * 2 + 1 - wide(a0 + k));
    gives.push(k === -1 || k === LONG ? Math.min(1, need) : need);
  }
  for (let k = -1; k <= LONG; k++) {
    const a = a0 + k;
    const give = gives[k + 1]!;
    for (let j = 1; j <= give; j++) {
      const i = tileAt(rows, a, edge(a) + dir * j);
      if (!isFree(land, i) || m.height[i]! > LOW || m.deposit[i] || m.terrain[i] === Terrain.rock)
        return null;
      parts.push([i, WILD_PARTS.river]);
    }
    const back = tileAt(rows, a, edge(a) + dir * (give + 1));
    if (m.water[back] || m.height[back]! > LOW || m.road[back]) return null;
  }
  // It stands where the river's own far edge would have been, a channel in from the bank it did not touch.
  const across = (a: number): number => (dir > 0 ? rows.lo[a]! + CHANNEL : rows.hi[a]! - CHANNEL);
  const at = across(a0 + 1);
  for (let k = 0; k < LONG; k++) {
    const a = a0 + k;
    // (The course may step a tile aside: the island lies straight, and still wants water on both hands.)
    const lo = rows.lo[a]! - (dir < 0 ? gives[k + 1]! : 0);
    const hi = rows.hi[a]! + (dir > 0 ? gives[k + 1]! : 0);
    if (at - lo < CHANNEL || hi - at < CHANNEL) {
      if (at - lo < 1 || hi - at < 1 || hi - lo < CHANNEL * 2) return null;
    }
    const i = tileAt(rows, a, at);
    if (m.road[i] || land.kept[i]) return null;
    const own = parts.findIndex(([t]) => t === i);
    if (own >= 0) parts.splice(own, 1);
    parts.push([i, k === 1 ? WILD_PARTS.willow : WILD_PARTS.isle]);
    near += nearness(land, i);
  }
  for (let k = -1; k <= LONG + 1; k++) {
    const a = a0 + k;
    const g = gives[k + 1] ?? 0;
    const g0 = gives[k] ?? 0;
    const lo = rows.lo[a]! - (dir < 0 ? g : 0);
    const hi = rows.hi[a]! + (dir > 0 ? g : 0);
    const lo0 = rows.lo[a - 1]! - (dir < 0 ? g0 : 0);
    const hi0 = rows.hi[a - 1]! + (dir > 0 ? g0 : 0);
    if (Math.abs(lo - lo0) > RIVER_STEP || Math.abs(hi - hi0) > RIVER_STEP) return null;
  }
  if (near === 0) return null;
  return ground(parts, tileAt(rows, a0 + 1, at), Math.floor(near / LONG) * 3 - parts.length);
}

export const island: WildTurn = {
  id: 'island',

  grounds(land) {
    const rows = land.river;
    if (!rows) return [];
    const out: Ground[] = [];
    for (let a = 14; a < S - 18; a++)
      for (const dir of [1, -1] as const) {
        const g = isle(land, rows, a, dir);
        if (g) out.push(g);
      }
    return best(out);
  },

  edits(state, move) {
    const out: TileEdit[] = move.tiles.map((tile, k) => {
      const part = move.parts[k];
      if (part === WILD_PARTS.river)
        return { tile, water: Water.river, terrain: Terrain.water, height: 0, tree: 0 };
      const willow = part === WILD_PARTS.willow;
      return {
        tile,
        water: Water.none,
        terrain: willow ? Terrain.grass : Terrain.sand,
        height: 0,
        tree: willow ? treeValue(TREE_SPECIES.willow, move.answered ? 3 : 1) : 0,
      };
    });
    return withBed(state, out);
  },

  /** Trees along the banks there: it likes to be looked at through something. */
  count: (state, move) => treesRound(state, move.tiles, SHADE),
};
