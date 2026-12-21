// A Town for the trade contract tests: the hamlet fixture at Town rank, with a post office on free
// land, last season's making set by hand, and the stores emptied so each case stocks what it means.
import { content } from '@qoti/content';
import { CARRIER_DAYS, MAP_SIZE } from '../../src/constants';
import type { Agreement, Building, WorldState } from '../../src/contracts';
import { hamletFixture, type HamletFixture } from '../fixtures/hamlet';
import { placeFree } from '../fixtures/seasonsPlace';
import { building, good } from '../ledger/helpers';

/** Places a built building of `def` on the first free land found, scanning from the middle out. */
export function placeAnywhere(state: WorldState, def: string): Building {
  const mid = Math.floor(MAP_SIZE / 2);
  for (let r = 0; r < mid; r++) {
    for (let z = mid - r; z <= mid + r; z++) {
      for (let x = mid - r; x <= mid + r; x++) {
        if (Math.max(Math.abs(x - mid), Math.abs(z - mid)) !== r) continue;
        try {
          return placeFree(state, def, x, z);
        } catch {
          // Taken: try the next tile.
        }
      }
    }
  }
  throw new Error(`no free land for ${def}`);
}

export interface Town extends HamletFixture {
  /** The storehouse the cases stock. */
  store: Building;
}

/** The fixture at Town rank, with or without a post office, its stores and pantries empty. */
export function townFixture(post = true): Town {
  const f = hamletFixture();
  const s = f.state;
  s.charter.rank = 'town';
  for (const b of s.buildings) {
    if (!b.rt) continue;
    b.rt.store.fill(0);
    b.rt.output.fill(0);
    b.rt.input.fill(0);
  }
  for (const h of s.households) h.pantry.fill(0);
  if (post) placeAnywhere(s, 'post-office');
  s.economy.lastSeason = {
    money: s.economy.season.money.map(() => 0),
    produced: new Array<number>(content.goods.length).fill(0),
    consumed: new Array<number>(content.goods.length).fill(0),
  };
  return { ...f, store: building(s, f.b.storehouse) };
}

/**
 * Sets what the town made of goods last season (by id), and, unless `sold` is false, a carrier's
 * record that carried the same out over its days, so the town could send what a neighbor asks.
 */
export function madeLastSeason(
  state: WorldState,
  made: readonly [id: string, units: number][],
  sold = true,
): void {
  const c = state.carrier;
  const n = content.goods.length;
  c.sold = Array.from({ length: CARRIER_DAYS }, () => new Array<number>(n).fill(0));
  for (const [id, units] of made) {
    state.economy.lastSeason!.produced[good(id)] = units;
    if (sold) c.sold[0]![good(id)] = units;
  }
}

/** A contract taken on, pushed onto the list by hand. */
export function accepted(state: WorldState, over: Partial<Agreement> & { good: number }): Agreement {
  const a: Agreement = {
    id: state.agreements.next++,
    neighbor: 'stonecross',
    amount: 20,
    price: 300,
    fee: 150,
    offeredDay: 0,
    deadline: 8,
    status: 'accepted',
    delivered: 0,
    acceptedBy: 0,
    ...over,
  };
  state.agreements.list.push(a);
  return a;
}
