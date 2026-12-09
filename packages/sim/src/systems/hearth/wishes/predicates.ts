// R1 (R1D): the wishes' named predicates (docs/spec/12-hearth.md, Wishes, the [R1] note), for the
// rules a JSON condition cannot say well. Registered in conditions/code.ts, one line each. Pure:
// reads state, never writes.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { WorldState } from '../../../contracts';
import type { Binding } from '../../../conditions';
import { pondBlocked } from '../../../commands/pond';
import {
  buildingRect,
  decorInRect,
  decorTileX,
  decorTileZ,
  expandRect,
  rectGap2,
  tileGap2,
  within,
} from '../../../conditions/geo';
import { Water } from '../../../map/layers';
import { findById } from '../../../state/entities';
import { doorTile } from '../../movement/api';
import { withinReach } from '../../specialized/api';
import { coverageAt } from '../../../state/zones';

const S = MAP_SIZE;

function param(params: readonly [string, number][], name: string, fallback: number): number {
  for (const [k, v] of params) if (k === name) return v;
  return fallback;
}

/**
 * The achievable check for a wish naming a trade (`ref`, e.g. 'baker'): a business of that trade
 * could open within `within` (default 12) tiles of home, because land zoned for its trade lies
 * there and, when the trade wants a reach (a baker, a windmill's), that land is inside the reach of
 * one that stands. Zoned land that already holds a building still counts: businesses retool.
 */
export function tradeCouldOpen(
  state: WorldState,
  bind: Binding,
  params: readonly [string, number][],
  ref?: string,
): boolean {
  const trade = ref ? content.tradeById.get(ref) : undefined;
  const home = bind.home ? findById(state.buildings, bind.home) : undefined;
  if (!trade || !home) return false;
  const layer = content.zoneById.get(trade.zone)?.layerValue;
  if (layer === undefined) return false;
  const n = param(params, 'within', 12);
  const r = buildingRect(home);
  const mills = trade.wants.reach
    ? state.buildings.filter((b) => b.def === trade.wants.reach && b.stage === 'built')
    : null;
  if (mills && mills.length === 0) return false;
  for (let z = Math.max(0, r[1] - n); z <= Math.min(S - 1, r[3] + n); z++) {
    for (let x = Math.max(0, r[0] - n); x <= Math.min(S - 1, r[2] + n); x++) {
      const i = z * S + x;
      if (state.map.zone[i] !== layer || !within(rectGap2([x, z, x, z], r), n)) continue;
      if (!mills || mills.some((m) => withinReach(state, m, i))) return true;
    }
  }
  return false;
}

/**
 * At least `atLeast` (default 1) of the good `ref` on a shelf in reach of home: a market stall or
 * square holding it whose food reach (its coverage radius, else its reach) covers the home's door.
 */
export function shelfInReach(
  state: WorldState,
  bind: Binding,
  params: readonly [string, number][],
  ref?: string,
): boolean {
  const good = ref ? content.goodIndex.get(ref) : undefined;
  const home = bind.home ? findById(state.buildings, bind.home) : undefined;
  if (good === undefined || !home) return false;
  const need = param(params, 'atLeast', 1);
  const door = doorTile(home);
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt || (b.rt.store[good] ?? 0) < need) continue;
    const def = content.buildingById.get(b.def);
    if (!def?.tags?.includes('market')) continue;
    const reach = coverageAt(b, 'food', def.reach ?? 14);
    const d = doorTile(b, def);
    const dx = (d % S) - (door % S);
    const dz = Math.floor(d / S) - Math.floor(door / S);
    if (dx * dx + dz * dz <= reach * reach) return true;
  }
  return false;
}

/**
 * P7G: the wisher's household holds at least `atLeast` (default 1) of the good `ref` at home: the
 * woodpile by the door, put by for the winter.
 */
export function pantryHolds(
  state: WorldState,
  bind: Binding,
  params: readonly [string, number][],
  ref?: string,
): boolean {
  const good = ref ? content.goodIndex.get(ref) : undefined;
  const r = bind.residentId ? findById(state.residents, bind.residentId) : undefined;
  const h = r ? findById(state.households, r.householdId) : undefined;
  if (good === undefined || !h) return false;
  return (h.pantry[good] ?? 0) >= param(params, 'atLeast', 1);
}

// --- P8H: ponds ----------------------------------------------------------------------------------

/** The wisher's home rectangle, or undefined when it has none. */
function homeRect(state: WorldState, bind: Binding) {
  const home = bind.home ? findById(state.buildings, bind.home) : undefined;
  return home ? buildingRect(home) : undefined;
}

/** Tiles of the still pond that holds `start`, counted up to `cap` (a flood fill over 4 neighbors). */
function pondSizeFrom(state: WorldState, start: number, cap: number): number {
  const water = state.map.water;
  const seen = new Set<number>([start]);
  const queue = [start];
  for (let h = 0; h < queue.length && seen.size < cap; h++) {
    const i = queue[h]!;
    const x = i % S;
    for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) {
      if (j < 0 || j >= S * S || seen.has(j) || water[j] !== Water.pond) continue;
      seen.add(j);
      queue.push(j);
    }
  }
  return seen.size;
}

/**
 * A pond of at least `size` tiles (default 1), in one piece, with a tile within `within` (default 6)
 * of home. 'A pond in sight of home', 'somewhere for the ducks'.
 */
export function pondNear(state: WorldState, bind: Binding, params: readonly [string, number][]): boolean {
  const r = homeRect(state, bind);
  if (!r) return false;
  const n = param(params, 'within', 6);
  const size = param(params, 'size', 1);
  const box = expandRect(r, n);
  for (let z = box[1]; z <= box[3]; z++) {
    for (let x = box[0]; x <= box[2]; x++) {
      const i = z * S + x;
      if (state.map.water[i] !== Water.pond || !within(tileGap2(x, z, r), n)) continue;
      if (pondSizeFrom(state, i, size) >= size) return true;
    }
  }
  return false;
}

/**
 * A pond could be dug near home right now: at least `atLeast` (default 1) tiles within `within`
 * (default 6) of home that the sim would let the Hearth dig (grass or meadow, low, fertile, free,
 * unfrozen, the pond cap not reached, the town able to pay), counting pond already there. A wish for
 * water is offered only where this holds.
 */
export function pondCouldBeDug(
  state: WorldState,
  bind: Binding,
  params: readonly [string, number][],
): boolean {
  const r = homeRect(state, bind);
  if (!r) return false;
  const n = param(params, 'within', 6);
  const need = param(params, 'atLeast', 1);
  const box = expandRect(r, n);
  let have = 0;
  for (let z = box[1]; z <= box[3]; z++) {
    for (let x = box[0]; x <= box[2]; x++) {
      if (!within(tileGap2(x, z, r), n)) continue;
      if (state.map.water[z * S + x] === Water.pond) have++;
      else if (pondBlocked(state, [[x, z]]) === null) have++;
      if (have >= need) return true;
    }
  }
  return false;
}

/**
 * A bench within `within` (default 10) of home that has a pond tile within `by` (default 2) of its
 * own tile: 'a bench by the pond'.
 */
export function benchByPond(state: WorldState, bind: Binding, params: readonly [string, number][]): boolean {
  const r = homeRect(state, bind);
  if (!r) return false;
  const n = param(params, 'within', 10);
  const by = param(params, 'by', 2);
  for (const d of decorInRect(state, expandRect(r, n))) {
    const x = decorTileX(d);
    const z = decorTileZ(d);
    if (!within(tileGap2(x, z, r), n) || !content.decorById.get(d.def)?.tags.includes('bench')) continue;
    for (let dz = -by; dz <= by; dz++) {
      for (let dx = -by; dx <= by; dx++) {
        const px = x + dx;
        const pz = z + dz;
        if (px < 0 || pz < 0 || px >= S || pz >= S) continue;
        if (state.map.water[pz * S + px] === Water.pond && within(dx * dx + dz * dz, by)) return true;
      }
    }
  }
  return false;
}
