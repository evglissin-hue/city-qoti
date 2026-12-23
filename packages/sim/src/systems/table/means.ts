// What the town can do today (docs/spec/23-two-at-the-table.md, 1). An ask is something the two of you
// can do something about: these say whether there is money for it, whether it is open to the town, and how
// much of the ground is zoned for what.
import { content } from '@qoti/content';
import { MAP_SIZE, PENNIES_PER_COIN } from '../../constants';
import type { Rect, WorldState } from '../../contracts';
import { rankAtLeast } from '../../state/village';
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
