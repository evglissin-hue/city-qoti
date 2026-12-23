// What the town can do today (docs/spec/23-two-at-the-table.md, 1). An ask is something the two of you
// can do something about: these say whether there is money for it, whether it is open to the town, and how
// much of the ground is zoned for what.
import { content } from '@qoti/content';
import { MAP_SIZE, PENNIES_PER_COIN } from '../../constants';
import type { Rect, WorldState } from '../../contracts';
import { waterWithin } from '../../conditions';
import { rectGap2, within } from '../../conditions/geo';
import { canPlaceBuilding, DEPOSIT_VALUES } from '../../rules/building';
import { footprintSize } from '../../rules/footprint';
import { rankAtLeast } from '../../state/village';
import { worldIndex } from '../../state/worldIndex';
import { placementBlocked, spendBlocked } from '../economy/api';
import { placeableNow } from '../hearth/wishes/achievable';

const S = MAP_SIZE;

/** What a bench, a lantern and a pot come to between them: under it nobody is asked to lay pieces. */
export const PIECE_COINS = 12;

/** The treasury would pay for something of this many coins today. */
export function canSpend(state: WorldState, coins: number): boolean {
  return spendBlocked(state, coins * PENNIES_PER_COIN) === null;
}

/** A building the town may put down by hand today, and can pay for. */
export function canBuild(state: WorldState, id: string): boolean {
  const def = content.buildingById.get(id);
  return !!def && placeableNow(state, def) && placementBlocked(state, def) === null;
}

/**
 * True when there is somewhere in the valley a building with a rule about its ground would stand: a
 * fishery wants the bank, a quarry its stone, a lodge its trees. `water` asks besides for open water within
 * so many steps. Nothing else is looked for: a school goes anywhere.
 */
export function hasSpot(state: WorldState, id: string, water = 0): boolean {
  const def = content.buildingById.get(id);
  if (!def) return false;
  const rules = def.placement ?? [];
  const bank = rules.some((r) => r.kind === 'waterEdge' || r.kind === 'river');
  const deposit = rules.find((r) => r.kind === 'deposit');
  if (water === 0 && !bank && !deposit && !rules.some((r) => r.kind === 'woods')) return true;
  const near = Math.max(water, bank ? 1 : 0);
  const stone = deposit && DEPOSIT_VALUES[deposit.deposit];
  const reader = worldIndex(state).reader;
  const m = state.map;
  for (let z = 1; z < S - 1; z++) {
    for (let x = 1; x < S - 1; x++) {
      const i = z * S + x;
      if (m.occupant[i] || m.road[i] || (stone !== undefined && m.deposit[i] !== stone)) continue;
      const [w, d] = footprintSize(def, 0);
      if (near > 0 && !waterWithin(state, [x, z, x + w - 1, z + d - 1], near)) continue;
      for (const rot of [0, 1] as const) if (canPlaceBuilding(reader, def, x, z, rot).ok) return true;
    }
  }
  return false;
}

/** A building the town may put down today, can pay for, and has the ground for. */
export function canRaise(state: WorldState, id: string, water = 0): boolean {
  return canBuild(state, id) && hasSpot(state, id, water);
}

/** True when a building would stand within `n` steps of a rect, whichever way it is turned. */
export function fitsNear(state: WorldState, id: string, r: Rect, n: number): boolean {
  const def = content.buildingById.get(id);
  if (!def || !canBuild(state, id)) return false;
  const reader = worldIndex(state).reader;
  for (let z = Math.max(0, r[1] - n - 2); z <= Math.min(S - 1, r[3] + n); z++)
    for (let x = Math.max(0, r[0] - n - 2); x <= Math.min(S - 1, r[2] + n); x++)
      for (const rot of [0, 1, 2, 3] as const) {
        const [w, d] = footprintSize(def, rot);
        if (!within(rectGap2([x, z, x + w - 1, z + d - 1], r), n)) continue;
        if (canPlaceBuilding(reader, def, x, z, rot).ok) return true;
      }
  return false;
}

/** True when ground within `n` steps of a rect lies free beside a road: a brush would find a plot there. */
export function plotNear(state: WorldState, r: Rect, n: number): boolean {
  const m = state.map;
  for (let z = Math.max(1, r[1] - n); z <= Math.min(S - 2, r[3] + n); z++)
    for (let x = Math.max(1, r[0] - n); x <= Math.min(S - 2, r[2] + n); x++) {
      const i = z * S + x;
      if (m.occupant[i] || m.road[i] || m.water[i] || m.zone[i]) continue;
      if (m.road[i - 1] || m.road[i + 1] || m.road[i - S] || m.road[i + S]) return true;
    }
  return false;
}

/**
 * The stores hold what a building is made of (`stock`, the town's): a site nobody can carry a plank to is
 * no evening's work, though the sim would take it.
 */
export function hasGoodsFor(id: string, stock: readonly number[]): boolean {
  for (const [good, n] of content.buildingById.get(id)?.cost?.goods ?? [])
    if ((stock[content.goodIndex.get(good) ?? -1] ?? 0) < n) return false;
  return true;
}

/** The treasury holds what a building costs, with no leaning on the bank: for what a town could do without. */
export function inHand(state: WorldState, id: string): boolean {
  const coins = content.buildingById.get(id)?.cost?.coins ?? 0;
  return state.economy.treasury >= coins * PENNIES_PER_COIN;
}

/** A zone the town may paint at its rank. */
export function zoneOpen(state: WorldState, id: string): boolean {
  const z = content.zoneById.get(id);
  return !!z && (!z.requires?.rank || rankAtLeast(state, z.requires.rank));
}

/** Tiles painted with a zone, over the whole valley. */
export function zonedTiles(state: WorldState, id: string): number {
  const v = content.zoneById.get(id)?.layerValue;
  if (v === undefined) return 0;
  const zone = state.map.zone;
  let n = 0;
  for (let i = 0; i < zone.length; i++) if (zone[i] === v) n++;
  return n;
}

/** Tiles painted with a zone within `n` steps of a rect (square on). */
export function zonedNear(state: WorldState, id: string, r: Rect, n: number): number {
  const v = content.zoneById.get(id)?.layerValue;
  if (v === undefined) return 0;
  let out = 0;
  for (let z = Math.max(0, r[1] - n); z <= Math.min(S - 1, r[3] + n); z++)
    for (let x = Math.max(0, r[0] - n); x <= Math.min(S - 1, r[2] + n); x++)
      if (state.map.zone[z * S + x] === v) out++;
  return out;
}
