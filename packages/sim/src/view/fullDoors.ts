// What stands at a maker's door and why nobody has come for it (docs/spec/13-ledger.md, Logistics).
// A full workplace waits on one of two things a player mends differently: porters with the time, or a
// store that keeps what it makes. Food is where the two part: it goes to a Granary, the Great Barn and
// the shops, and never to a Storehouse, so a fishery can stand full beside one with idle porters.
import { content } from '@qoti/content';
import { BuildingStatus } from '../constants';
import type { Building, EntityId, StocksView, WorldState } from '../contracts';
import { isFood, methodOf } from '../state/zones';
import { storageSpace, defOf, isStorehouse, takes } from '../systems/logistics/stores';
import { storehouseReach, storeInRange, within, type Reach } from '../systems/logistics/range';
import { doorTile } from '../systems/movement/api';
import { fullOutput } from '../systems/production/status';

/** The good standing at a full maker's door, or -1 (status bits lag the buffer by up to an hour). */
function standing(b: Building): number {
  const def = defOf(b);
  const method = methodOf(b);
  if (b.stage !== 'built' || !b.rt || b.rt.paused || !def || !method) return -1;
  return b.rt.status & BuildingStatus.outputFull ? fullOutput(def, b.rt, method) : -1;
}

/**
 * Food makers that stand full, and which of them have no store that keeps Food in the porters' range;
 * undefined with none. The feed reads it before it tells a hungry town to build another fishery.
 */
export function foodAtDoors(state: WorldState): StocksView['foodAtDoors'] {
  let full = 0;
  const noStore: EntityId[] = [];
  let reaches: Reach[] | null = null;
  for (const b of state.buildings) {
    const g = standing(b);
    if (g < 0 || !isFood(g)) continue;
    full++;
    reaches ??= storehouseReach(state);
    if (!storeInRange(reaches, doorTile(b), g)) noStore.push(b.id);
  }
  return full > 0 ? { full, noStore } : undefined;
}

/** True when every store in range that keeps the good is full to the rafters. */
function storesFull(reaches: readonly Reach[], door: number, good: number): boolean {
  for (const r of reaches) {
    if (!within(r, door)) continue;
    for (const s of reaches)
      if (
        isStorehouse(defOf(s.b)) &&
        takes(defOf(s.b), good) &&
        within(r, s.door) &&
        storageSpace(s.b, s.b.rt!) > 0
      )
        return false;
  }
  return true;
}

/** Why a full maker's goods stay at its door, for its card. The news comes before the semicolon. */
export function fullWords(state: WorldState, b: Building): string {
  const waits = 'Output is piling up, waiting for a porter';
  const g = standing(b);
  if (g < 0) return waits;
  const store = isFood(g) ? 'granary' : 'storehouse';
  const reaches = storehouseReach(state);
  const door = doorTile(b);
  // No porters anywhere is its own line (noPorters), and its lever comes first.
  if (!reaches.some((r) => r.porters > 0)) return waits;
  if (!storeInRange(reaches, door, g))
    return isFood(g)
      ? `Output is piling up: no ${store} in reach; a storehouse keeps no food`
      : `Output is piling up: no ${store} in reach`;
  if (storesFull(reaches, door, g)) return `Output is piling up: every ${store} in reach is full`;
  return waits;
}

/** Units of Food standing at makers' doors, full or not (the hunt weighs them against the mouths). */
export function foodUnitsAtDoors(state: WorldState): number {
  let n = 0;
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt || standing(b) < 0) continue;
    content.goods.forEach((_, g) => {
      if (isFood(g)) n += b.rt!.output[g] ?? 0;
    });
  }
  return n;
}
