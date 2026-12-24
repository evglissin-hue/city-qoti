// What the town can do today (docs/spec/23-two-at-the-table.md, 1). An ask is something the two of you
// can do something about: these say whether there is money for it, whether it is open to the town, and how
// much of the ground is zoned for what.
import { content } from '@qoti/content';
import { MAP_SIZE, PENNIES_PER_COIN } from '../../constants';
import type { Rect, WorldState } from '../../contracts';
import { waterWithin } from '../../conditions';
import { rectGap2, within } from '../../conditions/geo';
import { treeStage } from '../../map/layers';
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

/** How far round the town ground is looked at, in tiles: past it nobody would call it the town's. */
const REACH = 40;
/** How many likely spots are tried before the answer is no. The larder asks this every hour of a hungry day. */
const TRIES = 120;

/** The town's own ground with `REACH` round it, a tile in from the edge of the map; all of it before the first house. */
function townGround(state: WorldState): Rect {
  let x0 = S;
  let z0 = S;
  let x1 = -1;
  let z1 = -1;
  for (const b of state.buildings) {
    x0 = Math.min(x0, b.x);
    z0 = Math.min(z0, b.z);
    x1 = Math.max(x1, b.x);
    z1 = Math.max(z1, b.z);
  }
  if (x1 < 0) return [1, 1, S - 2, S - 2];
  return [
    Math.max(1, x0 - REACH),
    Math.max(1, z0 - REACH),
    Math.min(S - 2, x1 + REACH),
    Math.min(S - 2, z1 + REACH),
  ];
}

/** The tiles of a kind in a stretch of ground: all of them, and those in any rect of it in one step. */
interface Tally {
  all: number;
  in(x0: number, z0: number, x1: number, z1: number): number;
}

function tally(r: Rect, is: (tile: number) => boolean): Tally {
  const w = r[2] - r[0] + 2;
  const h = r[3] - r[1] + 2;
  const sum = new Int32Array(w * h);
  for (let z = 1; z < h; z++) {
    let row = 0;
    const at = z * w;
    const from = (r[1] + z - 1) * S + r[0] - 1;
    for (let x = 1; x < w; x++) {
      if (is(from + x)) row++;
      sum[at + x] = sum[at - w + x]! + row;
    }
  }
  return {
    all: sum[w * h - 1]!,
    in(x0, z0, x1, z1) {
      const a = Math.max(x0 - r[0], 0);
      const b = Math.max(z0 - r[1], 0);
      const c = Math.min(x1 - r[0] + 1, w - 1);
      const d = Math.min(z1 - r[1] + 1, h - 1);
      if (c <= a || d <= b) return 0;
      return sum[d * w + c]! - sum[b * w + c]! - sum[d * w + a]! + sum[b * w + a]!;
    },
  };
}

/**
 * True when there is somewhere about the town a building with a rule about its ground would stand: a
 * fishery wants the bank, a quarry its stone, a lodge its trees. `water` asks besides for open water within
 * so many steps. Nothing else is looked for: a school goes anywhere. The likely spots are found by
 * counting alone, and only those are asked of the rules, so a valley with no such spot is as quick to say
 * no as one with many is to say yes.
 */
export function hasSpot(state: WorldState, id: string, water = 0): boolean {
  const def = content.buildingById.get(id);
  if (!def) return false;
  const rules = def.placement ?? [];
  const bank = rules.some((r) => r.kind === 'waterEdge' || r.kind === 'river');
  const deposit = rules.find((r) => r.kind === 'deposit');
  const woods = rules.find((r) => r.kind === 'woods');
  if (water === 0 && !bank && !deposit && !woods) return true;
  const m = state.map;
  const r = townGround(state);
  // What its rule counts, first by the whole ground: with no stone about, no spot need be looked at.
  const wet = Math.max(water, bank ? 1 : 0);
  const waters = wet > 0 ? tally(r, (i) => m.water[i] !== 0) : null;
  if (waters && waters.all === 0) return false;
  const stone = deposit && DEPOSIT_VALUES[deposit.deposit];
  const stones = deposit ? tally(r, (i) => m.deposit[i] === stone) : null;
  const least = deposit?.minTiles ?? 1;
  if (stones && stones.all < least) return false;
  const grown = woods ? tally(r, (i) => m.tree[i] !== 0 && treeStage(m.tree[i]!) === 3) : null;
  const by = woods?.within ?? 0;
  if (grown && grown.all < woods!.trees) return false;
  const reader = worldIndex(state).reader;
  /** Whether counting alone would let it stand with its corner here, `w` by `d`. */
  const likely = (x: number, z: number, w: number, d: number): boolean => {
    const x1 = x + w - 1;
    const z1 = z + d - 1;
    if (x1 > r[2] || z1 > r[3]) return false;
    if (waters && waters.in(x - wet, z - wet, x1 + wet, z1 + wet) === 0) return false;
    if (stones && stones.in(x, z, x1, z1) < least) return false;
    if (grown && grown.in(x - by, z - by, x1 + by, z1 + by) < woods!.trees) return false;
    for (let tz = z; tz <= z1; tz++)
      for (let tx = x; tx <= x1; tx++) {
        const i = tz * S + tx;
        if (m.occupant[i] !== 0 || m.road[i] !== 0 || (!bank && m.water[i] !== 0)) return false;
      }
    return water === 0 || waterWithin(state, [x, z, x1, z1], water);
  };
  // A square one stands the same whichever way it is turned.
  const [w0, d0] = footprintSize(def, 0);
  const turns = w0 === d0 ? ([0] as const) : ([0, 1] as const);
  let tried = 0;
  // Every third tile of every third row first, then the ones between: likely spots lie in patches, and
  // the first few tried should not all be on one steep bank.
  for (let pass = 0; pass < 9; pass++)
    for (let z = r[1] + Math.floor(pass / 3); z <= r[3]; z += 3)
      for (let x = r[0] + (pass % 3); x <= r[2]; x += 3)
        for (const rot of turns) {
          const [w, d] = footprintSize(def, rot);
          if (!likely(x, z, w, d)) continue;
          if (canPlaceBuilding(reader, def, x, z, rot).ok) return true;
          if (++tried >= TRIES) return false;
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
