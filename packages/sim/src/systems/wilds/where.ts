// Where in the valley, in words the two of you would use of it: below the Crabtree cottage, across the
// river from the granary, a good walk upstream. No dice: the same ground is always called the same thing.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Building, Resident, WorldState } from '../../contracts';
import { buildingRect, householdIn, isHomeDef } from '../../conditions/geo';
import { findById } from '../../state/entities';
import { isRiver } from './land';

const S = MAP_SIZE;

/** Past this many tiles a building is no landmark. */
const LANDMARK = 18;
/** How far off somebody may live and still be the first to see it. */
const FINDS = 40;

interface Near {
  b: Building;
  d: number;
  /** What it is called: "the Crabtree cottage", "the granary". */
  words: string;
  /** The family it is known by, if one lives there or keeps it. */
  family: string;
}

function gap(x: number, z: number, b: Building): number {
  const r = buildingRect(b);
  return Math.max(r[0] - x, x - r[2], r[1] - z, z - r[3], 0);
}

/** The buildings round a tile, nearest first; of equals one with a name to it. */
export function neighbors(state: WorldState, tile: number, within = LANDMARK): Near[] {
  const x = tile % S;
  const z = (tile - x) / S;
  const out: Near[] = [];
  for (const b of state.buildings) {
    if (b.stage !== 'built') continue;
    const d = gap(x, z, b);
    if (d > within) continue;
    const def = content.buildingById.get(b.def);
    const what = (
      (b.trade ? content.tradeById.get(b.trade)?.name : undefined) ??
      def?.name ??
      b.def
    ).toLowerCase();
    const home = isHomeDef(def) ? householdIn(state, b.id) : undefined;
    const keeper = b.keeperId ? findById(state.residents, b.keeperId) : undefined;
    const family = home?.family ?? keeper?.family ?? '';
    if (isHomeDef(def) && !family) continue;
    out.push({ b, d, family, words: family ? `the ${family} ${what}` : `the ${what}` });
  }
  return out.sort((p, q) => p.d - q.d || (q.family ? 1 : 0) - (p.family ? 1 : 0) || p.b.id - q.b.id);
}

/** Whoever comes out first in the morning and sees it: somebody grown, of the family that lives nearest. */
export function finderOf(state: WorldState, tile: number): Resident | undefined {
  for (const n of neighbors(state, tile, FINDS)) {
    const home = householdIn(state, n.b.id);
    for (const id of home?.members ?? []) {
      const r = findById(state.residents, id);
      if (r && r.stage !== 'child') return r;
    }
  }
  return undefined;
}

/** Whether the river runs between two tiles, looking straight across from one to the other. */
function across(state: WorldState, from: number, to: number): boolean {
  const x0 = from % S;
  const z0 = (from - x0) / S;
  const dx = (to % S) - x0;
  const dz = Math.floor(to / S) - z0;
  const n = Math.max(Math.abs(dx), Math.abs(dz));
  for (let k = 1; k < n; k++) {
    const i = (z0 + Math.round((dz * k) / n)) * S + x0 + Math.round((dx * k) / n);
    if (isRiver(state.map.water[i]!)) return true;
  }
  return false;
}

/** The middle of what is built. */
function townMiddle(state: WorldState): number {
  let x = 0;
  let z = 0;
  const n = Math.max(1, state.buildings.length);
  for (const b of state.buildings) {
    x += b.x;
    z += b.z;
  }
  return Math.floor(z / n) * S + Math.floor(x / n);
}

const COMPASS = ['north', 'east', 'south', 'west'] as const;

/** Which way a tile lies from the middle of town, and for the river, up it or down it. */
function direction(state: WorldState, tile: number, water: boolean): string {
  const mid = townMiddle(state);
  const dx = (tile % S) - (mid % S);
  const dz = Math.floor(tile / S) - Math.floor(mid / S);
  const ns = state.meta.flow === 'ns';
  if (water) return (ns ? dz : dx) < 0 ? 'upstream' : 'downstream';
  const k = Math.abs(dz) >= Math.abs(dx) ? (dz < 0 ? 0 : 2) : dx > 0 ? 1 : 3;
  return COMPASS[k]!;
}

/** The ground at a tile, as a piece of a sentence: "below the Crabtree cottage". `water` for the river's doings. */
export function whereWords(state: WorldState, tile: number, water = false): string {
  const near = neighbors(state, tile)[0];
  if (!near) {
    const way = direction(state, tile, water);
    return water ? `a good walk ${way} of the town` : `out past the last houses to the ${way}`;
  }
  const { b, d, words } = near;
  const base = b.z * S + b.x;
  if (across(state, tile, base)) return `across the river from ${words}`;
  const up = state.map.height[tile]! - state.map.height[base]!;
  if (up >= 2) return `above ${words}`;
  if (up <= -2) return `below ${words}`;
  return d <= 5 ? `by ${words}` : d <= 10 ? `a few steps from ${words}` : `out beyond ${words}`;
}
