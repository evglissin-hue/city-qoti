// P12I: the trade page is inert on empty. A grown Village (willow after 70 autoplayed days, the
// version 8 golden, migrated on load) runs a season with nothing put first and every standing under
// 150; each day's state hash (with `carrier.shipped`, the one field the page writes, read as zeros)
// must match the hashes taken on the build before P12I (`inert.snapshot.json`). The stores are
// stocked first so the cart sells several goods a day, none of them past 150 in the season.
import { content } from '@qoti/content';
import { TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { hashState } from '../../src/state/hash';
import { deserialize } from '../../src/state/serialize';
import { isStorehouse, takes } from '../../src/systems/logistics/stores';
import { advanceTo, createTickCtx } from '../../src/turn';
import v8 from '../golden/v8-willow-day70.json';

/** Days the inert run covers: a season. */
export const INERT_DAYS = 6;

export function loadWillow(): WorldState {
  const state = deserialize(base64ToBytes(v8.save));
  state.time.connected = [0, 1];
  return state;
}

/** Goods put in the stores for the inert run, so the cart has plenty to sell (none a master's good). */
export const STOCKED: readonly [good: string, units: number][] = [
  ['cloth', 60],
  ['candles', 60],
  ['furniture', 40],
  ['cider', 60],
  ['honey', 60],
  ['cheese', 60],
];

/** Willow with STOCKED in the stores that take them, and selling on for Food, Wares and Treats. */
export function stockedWillow(): WorldState {
  const state = loadWillow();
  for (const [id, units] of STOCKED) {
    const g = content.goodIndex.get(id)!;
    const store = state.buildings.find(
      (b) =>
        b.stage === 'built' &&
        b.rt &&
        isStorehouse(content.buildingById.get(b.def)) &&
        takes(content.buildingById.get(b.def), g),
    )!;
    store.rt!.store[g]! += units;
  }
  for (const f of [0, 3, 4]) state.carrier.families[f]!.sell = true;
  return state;
}

/** The state's hash with `carrier.shipped` read as zeros (the build before P12I never wrote it). */
export function hashWithoutShipped(state: WorldState): string {
  const shipped = state.carrier.shipped;
  state.carrier.shipped = shipped.map(() => 0);
  try {
    return hashState(state);
  } finally {
    state.carrier.shipped = shipped;
  }
}

/** Runs `days` days, calling `each` after every whole day. */
export function runDays(state: WorldState, days: number, each?: (s: WorldState) => void): void {
  const ctx = createTickCtx(state);
  const target = state.tick + days * TICKS_PER_DAY;
  let next = state.tick + TICKS_PER_DAY;
  let guard = 0;
  while (state.tick < target) {
    advanceTo(state, state.lastTurn + 1, ctx);
    if (each && state.tick >= next) {
      each(state);
      next += TICKS_PER_DAY;
    }
    if (++guard > 2_000_000) throw new Error('time does not pass');
  }
}

/** The day hashes of the inert run, and the carrier's sales each day (for a readable failure). */
export function inertRun(): { hashes: string[]; sold: number[][]; shipped: number[]; state: WorldState } {
  const s = stockedWillow();
  const hashes: string[] = [];
  const sold: number[][] = [];
  runDays(s, INERT_DAYS, (w) => {
    hashes.push(hashWithoutShipped(w));
    sold.push([...w.carrier.sold[w.carrier.sold.length - 1]!]);
  });
  return { hashes, sold, shipped: [...s.carrier.shipped], state: s };
}
