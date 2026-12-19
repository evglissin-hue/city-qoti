// The village sign's shared steps (sign.test.ts, rules.test.ts, all.test.ts): a stocked Village
// fixture and runs to an hour. Kept out of the test files, since importing a test file runs its tests
// again in the importer.
import { TICKS_PER_DAY } from '../../src/constants';
import type { SimEvent as Event, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { createTickCtx, runTick } from '../../src/turn';
import { dayIndex, hourOf } from '../../src/systems/economy/time';
import { villageFixture } from '../fixtures/village';
import { stocked } from '../village/helpers';

export function stockedVillage(): WorldState {
  const { state, b } = villageFixture();
  const store = findById(state.buildings, b.storehouses[0])!;
  stocked(store, 'store', [
    ['stone', 120],
    ['timber', 160],
    ['brick', 60],
    ['firewood', 40],
  ]);
  return state;
}

/** Runs ticks until `done` or `max` ticks, collecting events. */
export function runUntil(state: WorldState, done: () => boolean, max: number, events: Event[] = []): Event[] {
  for (let i = 0; i < max && !done(); i++) {
    const ctx = createTickCtx(state);
    runTick(state, ctx);
    events.push(...ctx.events);
  }
  return events;
}

/** Runs to the given hour of the given day. */
export function runTo(state: WorldState, day: number, hour: number, events: Event[] = []): Event[] {
  const done = (): boolean =>
    dayIndex(state.tick) > day || (dayIndex(state.tick) === day && hourOf(state.tick) >= hour);
  return runUntil(state, done, TICKS_PER_DAY * 30, events);
}

export const SIGN_AT = { x: 40, z: 52, rot: 0 as const };
