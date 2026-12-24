// The river leaves stepping stones. It moves its shoal in the night, and where it was deep there is a line of
// flat stones from one bank to the other, about a stride apart. Anybody can cross by them. Nothing on wheels can.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Flags, Road } from '../../../map/layers';
import { MAX_BRIDGE_TILES } from '../../../rules/road';
import type { TileEdit } from '../change';
import { isFree, isRiver, nearness, tileAt, type Land, type RiverRows } from '../land';
import { around } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** Tiles along the river to the next bridge or line of stones: it does not repeat itself. */
const APART = 14;
/** Lines of them a valley has at the most. */
const LINES = 2;
/** Tiles from a landing to a path that would be glad of it. */
const PATH = 9;

function line(land: Land, rows: RiverRows, a: number): Ground | null {
  const m = land.state.map;
  const lo = rows.lo[a]!;
  const hi = rows.hi[a]!;
  if (lo < 0 || rows.split[a] || hi - lo + 1 > MAX_BRIDGE_TILES) return null;
  for (let k = -APART; k <= APART; k++) {
    if (a + k < 0 || a + k >= S || rows.lo[a + k]! < 0) return null;
    for (let c = rows.lo[a + k]!; c <= rows.hi[a + k]!; c++) if (m.road[tileAt(rows, a + k, c)]) return null;
  }
  const parts: [number, number][] = [];
  for (let c = lo; c <= hi; c++) {
    const i = tileAt(rows, a, c);
    if (land.kept[i]) return null;
    parts.push([i, WILD_PARTS.stone]);
  }
  // Somewhere to step off on either side: low, dry and nobody's.
  const lands = [tileAt(rows, a, lo - 1), tileAt(rows, a, hi + 1)];
  for (const i of lands) {
    if (!isFree(land, i) || m.height[i]! > 1 || m.tree[i]) return null;
    parts.push([i, WILD_PARTS.landing]);
  }
  const near = Math.max(nearness(land, lands[0]!), nearness(land, lands[1]!));
  if (near === 0) return null;
  let path = PATH + 1;
  for (const i of around(lands, PATH)) {
    if (!m.road[i] || m.water[i]) continue;
    const x = i % S;
    const z = (i - x) / S;
    for (const l of lands) path = Math.min(path, Math.abs((l % S) - x) + Math.abs(Math.floor(l / S) - z));
  }
  return ground(parts, tileAt(rows, a, (lo + hi) >> 1), near * 2 + (PATH + 1 - path) * 5);
}

/** Lines of stones there are already. */
function lines(land: Land): number {
  const { flags, water } = land.state.map;
  let n = 0;
  for (let i = 0; i < S * S; i++)
    if (
      flags[i]! & Flags.ford &&
      isRiver(water[i]!) &&
      !(flags[i - 1]! & Flags.ford) &&
      !(flags[i - S]! & Flags.ford)
    )
      n++;
  return n;
}

export const stones: WildTurn = {
  id: 'stones',

  grounds(land) {
    const rows = land.river;
    if (!rows || lines(land) >= LINES) return [];
    const out: Ground[] = [];
    for (let a = 16; a < S - 16; a++) {
      const g = line(land, rows, a);
      if (g) out.push(g);
    }
    return best(out);
  },

  edits(_state, move) {
    const out: TileEdit[] = [];
    move.tiles.forEach((tile, k) => {
      if (move.parts[k] === WILD_PARTS.stone) out.push({ tile, road: Road.path, ford: true });
      // A landing is only grass until somebody has made it a path; where they have asked, it is one.
      else if (move.answered) out.push({ tile, road: Road.path });
    });
    return out;
  },

  /** Path laid down toward it: tiles of it within a few steps of either end. */
  count(state, move) {
    const ends = move.tiles.filter((_, k) => move.parts[k] === WILD_PARTS.landing);
    return around(ends, 3).filter((i) => state.map.road[i]! > 0 && !state.map.water[i]).length;
  },
};
