// A Town for the trade contract tests: the hamlet fixture at Town rank, with a post office on free
// land, last season's making set by hand, and the stores emptied so each case stocks what it means.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../src/constants';
import type { Agreement, Building, WorldState } from '../../src/contracts';
import { dayIndex } from '../../src/systems/economy/time';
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

/** Units put in the storehouse of each good `madeLastSeason` names, well past any reserve or mark. */
export const SPARE = 1000;

/**
 * Sets what the town made of goods last season (by id), and, unless `spare` is false, puts SPARE more
 * of each in the storehouse, so the town holds what a neighbor might ask for.
 */
export function madeLastSeason(
  state: WorldState,
  made: readonly [id: string, units: number][],
  spare = true,
): void {
  const store = state.buildings.find((b) => b.def === 'storehouse' && b.rt)!;
  for (const [id, units] of made) {
    state.economy.lastSeason!.produced[good(id)] = units;
    if (spare) store.rt!.store[good(id)]! += SPARE;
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

/**
 * Three contracts taken on from today, due through the coming year, for the Town year runs: cloth
 * the town is given the goods to keep, cheese due in three days, and more furniture than it has, so
 * the cart loads, and the deadlines judge one kept and others short.
 */
export function takeOnContracts(state: WorldState): void {
  const today = dayIndex(state.tick);
  const store = state.buildings.find((b) => b.def === 'storehouse' && b.rt && b.stage === 'built')!;
  store.rt!.store[good('cloth')]! += 400;
  const deals: [neighbor: string, id: string, amount: number, days: number][] = [
    ['stonecross', 'cloth', 30, 8],
    ['port-amberly', 'cheese', 40, 3],
    ['millhaven', 'furniture', 500, 20],
  ];
  for (const [neighbor, id, amount, days] of deals) {
    state.agreements.list.push({
      id: state.agreements.next++,
      neighbor,
      good: good(id),
      amount,
      price: 400,
      fee: 200,
      offeredDay: today,
      deadline: today + days,
      status: 'accepted',
      delivered: 0,
      acceptedBy: 0,
    });
  }
}
