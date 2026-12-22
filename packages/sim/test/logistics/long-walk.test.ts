// The long walk for bread. A porter carries between doors of its own storehouse's range, and a shelf's
// food was the one need no relay took on: a Town a hundred tiles long went without breakfast at the end of
// a winter, its middle granaries and its Market Square swept bare, with eight hundred units of food in
// the granary at its north edge and half its hands idle in the storehouses.
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, PORTER_CARRY, STALL_RESTOCK_TARGET, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { Flags } from '../../src/map/layers';
import { FOOD_GOODS } from '../../src/state/zones';
import { JobClass, LONG_WALK_ROOM } from '../../src/systems/logistics';
import { LOGISTICS_RANGE } from '../../src/systems/logistics/range';
import { tileDistance } from '../../src/systems/logistics/stores';
import { outletFood } from '../../src/systems/economy/outlets';
import { doorTile } from '../../src/systems/movement/api';
import { noteEveningChange } from '../../src/systems/traffic/evening';
import { hamletFixture } from '../fixtures/hamlet';
import { building, everyoneToWork, good, hire, ticks, untilHour } from '../ledger/helpers';
import { place } from '../village/helpers';

/**
 * The hamlet at `hour` (eight in the morning), every shelf, store and door of it swept clean of food, and a
 * granary sixty tiles down the valley with a hundred loaves in it and a porter of its own (with none, the
 * nearest storehouse would have adopted its door).
 */
function bareTown(hour = 8) {
  const { state, b } = hamletFixture();
  const far = place(state, 'granary', 49, 110);
  hire(state, far.id, 1);
  untilHour(state, hour);
  everyoneToWork(state);
  for (const x of state.buildings) if (x.rt) for (const g of FOOD_GOODS) clear(x, g);
  far.rt!.store[good('bread')] = 100;
  const stall = building(state, b.stall);
  expect(tileDistance(doorTile(far), doorTile(stall))).toBeGreaterThan(2 * LOGISTICS_RANGE);
  return { state, far, stall, store: building(state, b.storehouse), near: building(state, b.granary) };
}

function clear(b: Building, g: number): void {
  for (const k of ['store', 'input', 'output'] as const) b.rt![k][g] = 0;
}

const jobs = (state: WorldState) => state.logistics.jobs.map((j) => [j.from, j.to, j.priority] as const);

describe('a shelf with no food in reach', () => {
  it('is filled from the granary across the town, by porters at both ends', () => {
    const { state, far, stall, store } = bareTown();
    ticks(state, 5);
    // Both of the storehouse's porters set out, and the far granary's own from the other end.
    expect(state.logistics.jobs.map((j) => j.porter)).toEqual([...store.rt!.workers, ...far.rt!.workers]);
    expect(jobs(state)).toEqual([
      [far.id, stall.id, JobClass.stallFood],
      [far.id, stall.id, JobClass.stallFood],
      [far.id, stall.id, JobClass.stallFood],
    ]);
    ticks(state, 8 * TICKS_PER_HOUR);
    expect(outletFood(state, stall.id)).toBeGreaterThanOrEqual(3 * PORTER_CARRY);
  });

  it('leaves one porter of each storehouse to the work beside it', () => {
    const { state, far, stall, store } = bareTown();
    // Timber in store and a carpenter who wants it: with everyone on the long walk it waited for good, and
    // what waited could have been the timber for the granary that ends the walk.
    const shop = place(state, 'workshop', 40, 47, 0, 'carpenter');
    hire(state, shop.id, 1);
    expect(store.rt!.store[good('timber')]).toBeGreaterThan(0);
    ticks(state, 5);
    expect(jobs(state)).toEqual([
      [store.id, shop.id, JobClass.input],
      [far.id, stall.id, JobClass.stallFood],
      [far.id, stall.id, JobClass.stallFood],
    ]);
  });

  it('sends nobody across while a granary in reach has a load to give', () => {
    const { state, far, near, stall } = bareTown();
    near.rt!.store[good('grain')] = 40;
    ticks(state, 5);
    expect(jobs(state)).toEqual([
      [near.id, stall.id, JobClass.stallFood],
      [near.id, stall.id, JobClass.stallFood],
    ]);
    expect(far.rt!.reservedOut[good('bread')]).toBe(0);
  });

  it('is worth the walk for a load or two, not for the last few loaves', () => {
    const { state, stall } = bareTown();
    stall.rt!.store[good('vegetables')] = STALL_RESTOCK_TARGET - LONG_WALK_ROOM + 1;
    ticks(state, 5);
    expect(state.logistics.jobs.filter((j) => j.to === stall.id)).toEqual([]);
  });

  it('looks past food nobody can walk to, over the river with no bridge', () => {
    const { state, far, stall } = bareTown();
    const over = place(state, 'granary', 104, 47);
    hire(state, over.id, 1);
    over.rt!.store[good('bread')] = 100;
    expect(tileDistance(doorTile(over), doorTile(stall))).toBeLessThan(
      tileDistance(doorTile(far), doorTile(stall)),
    );
    ticks(state, 5);
    expect(jobs(state)).toHaveLength(3);
    for (const job of jobs(state)) expect(job).toEqual([far.id, stall.id, JobClass.stallFood]);
  });

  it('is served though another bare shelf, nearer the food, is one nobody can walk to', () => {
    const { state, far, stall } = bareTown();
    // Its door shut in: a well stands on each of the three tiles beside it.
    const lost = place(state, 'market-stall', 60, 64);
    const door = doorTile(lost);
    const [x, z] = [door % MAP_SIZE, Math.floor(door / MAP_SIZE)];
    for (const [wx, wz] of [
      [x - 1, z],
      [x + 1, z],
      [x, z + 1],
    ])
      place(state, 'well', wx!, wz!);
    for (const g of FOOD_GOODS) clear(lost, g);
    expect(tileDistance(doorTile(far), door)).toBeLessThan(tileDistance(doorTile(far), doorTile(stall)));
    ticks(state, 5);
    expect(jobs(state)).toHaveLength(3);
    for (const job of jobs(state)) expect(job).toEqual([far.id, stall.id, JobClass.stallFood]);
  });

  it('waits for the morning when the granary near by only has its street closed for the evening', () => {
    const { state, near } = bareTown(17);
    near.rt!.store[good('grain')] = 400;
    state.map.flags[doorTile(near)]! |= Flags.evening;
    noteEveningChange(state);
    ticks(state, 5);
    expect(jobs(state)).toEqual([]);
  });
});
