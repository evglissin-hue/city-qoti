// The river opens a backwater. A low place in the bank fills and does not empty: a side room of still water off
// the current, with a bed of reeds down one wall of it, where a duck can hear itself think.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Terrain, Water } from '../../../map/layers';
import { pondSizeAfter, POND_MAX_TILES } from '../../../commands/pond';
import { beside, isFree, isRiver, nearness, tileAt, type Land, type RiverRows } from '../land';
import { piecesRound, treesRound } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/**
 * Its shape, by the row along the bank and how many tiles in from the river: a mouth one tile wide, and a room
 * behind it. Tried with the room to one side and to the other.
 */
const ROOM: readonly (readonly [along: number, inward: number, reeds?: true])[] = [
  [0, 1],
  [0, 2],
  [1, 2],
  [0, 3, true],
  [1, 3, true],
  [2, 2],
  [2, 3, true],
];
const SHADE = 3;

function room(land: Land, rows: RiverRows, a0: number, dir: 1 | -1, way: 1 | -1): Ground | null {
  const m = land.state.map;
  const parts: [number, number][] = [];
  let near = 0;
  for (const [along, inward, reeds] of ROOM) {
    const a = a0 + along * way;
    const bank = dir > 0 ? rows.hi[a0]! : rows.lo[a0]!;
    if (rows.lo[a]! < 0 || rows.split[a]) return null;
    const i = tileAt(rows, a, bank + dir * inward);
    if (!isFree(land, i) || m.height[i]! > 1 || m.deposit[i] || m.terrain[i] === Terrain.rock) return null;
    parts.push([i, reeds ? WILD_PARTS.reeds : WILD_PARTS.pond]);
    near += nearness(land, i);
  }
  const wet = new Set(parts.map(([t]) => t));
  for (const [t] of parts)
    for (const n of beside(t)) {
      if (wet.has(n)) continue;
      // Only the mouth touches the river, and nothing stands right at its edge.
      if (isRiver(m.water[n]!) && t !== parts[0]![0]) return null;
      if (m.height[n]! > 2 || m.occupant[n]) return null;
    }
  if (near === 0) return null;
  const list = parts.map(([t]) => t);
  if (pondSizeAfter(land.state, list) > POND_MAX_TILES) return null;
  const trees = list.filter((t) => m.tree[t]).length;
  return ground(parts, parts[2]![0], Math.floor(near / parts.length) * 3 - trees * 3);
}

export const backwater: WildTurn = {
  id: 'backwater',

  grounds(land) {
    const rows = land.river;
    if (!rows) return [];
    const out: Ground[] = [];
    for (let a = 14; a < S - 14; a++)
      for (const dir of [1, -1] as const)
        for (const way of [1, -1] as const) {
          const g = room(land, rows, a, dir, way);
          if (g) out.push(g);
        }
    return best(out);
  },

  edits: (_state, move) =>
    move.tiles.map((tile, k) => ({
      tile,
      water: Water.pond,
      terrain: Terrain.water,
      height: 0,
      tree: 0,
      // Reeds down the far wall of it; along all of it where it was made welcome.
      ...((move.parts[k] === WILD_PARTS.reeds || (move.answered && k % 2 === 0)) && {
        piece: { def: 'reed-bed', rot: (k * 13) % 64 },
      }),
    })),

  /** Trees and reeds about the place. */
  count: (state, move) =>
    treesRound(state, move.tiles, SHADE) + piecesRound(state, move.tiles, SHADE, ['reeds']),
};
