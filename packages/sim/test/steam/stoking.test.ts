// What keeps an engine in steam in a Town with more jobs than hands: its two stokers are kept as a
// workplace's first hand is, its coal is carried before the shops' shelves are filled, and coal in a
// storehouse out of its reach is relayed to the one that serves it before other hauls. Found by
// playing the Town fixture on: seven days of steam in twenty-four, with coal nine days in store.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_HOUR } from '../../src/constants';
import type { Building, PorterJob, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { LOGISTICS_RANGE } from '../../src/systems/logistics/range';
import { tileDistance } from '../../src/systems/logistics/stores';
import { doorTile } from '../../src/systems/movement/api';
import { hire, rebalanceJobs, shortages } from '../../src/systems/residents/jobs';
import { ticks, toWork } from '../ledger/helpers';
import { COAL, raise, staff, steamFixture } from './fixture';

const BREAD = content.goodIndex.get('bread')!;

/** Sends everyone but the engine's hands home without a job, and shuts every other workplace. */
function onlyTheEngine(state: WorldState, engine: Building): void {
  for (const b of state.buildings) {
    if (b === engine || !b.rt) continue;
    b.rt.workers = [];
    b.rt.paused = true;
  }
  for (const r of state.residents) r.jobId = engine.rt!.workers.includes(r.id) ? engine.id : 0;
}

/** An orchard with nobody in it: a food workplace waiting for its first hand. */
function orchard(state: WorldState): Building {
  const b = raise(state, 'farmstead', 46, 74);
  b.trade = 'orchard';
  return b;
}

describe("an engine's stokers", () => {
  for (const fed of [true, false]) {
    it(`stay when a new farm wants its first hand, ${fed ? 'fed' : 'and in a hungry season too'}`, () => {
      const { state, engine } = steamFixture();
      onlyTheEngine(state, engine);
      if (fed) for (const h of state.households) h.pantry[BREAD] = 40;
      else for (const b of state.buildings) b.rt?.store.fill(0);
      if (!fed) for (const h of state.households) h.pantry.fill(0);
      orchard(state);
      expect(shortages(state).food).toBe(!fed);
      expect(rebalanceJobs(state)).toBe(false);
      expect(engine.rt!.workers).toHaveLength(2);
    });
  }

  it("come back from other work's later hands, an hour each", () => {
    const { state, f, engine } = steamFixture();
    onlyTheEngine(state, engine);
    const store = findById(state.buildings, f.b.storehouses[0])!;
    store.rt!.paused = false;
    const [a, b] = engine.rt!.workers.map((id) => findById(state.residents, id)!);
    engine.rt!.workers = [];
    for (const r of [a!, b!]) r.jobId = 0;
    const adults = state.residents.filter((r) => r.stage === 'adult' && r.tier === 'settler').slice(0, 4);
    for (const r of adults) hire(state, r, store);
    expect(rebalanceJobs(state)).toBe(true);
    expect(rebalanceJobs(state)).toBe(true);
    expect(engine.rt!.workers).toHaveLength(2);
    expect(store.rt!.workers).toHaveLength(2);
  });
});

/** The first haul a storehouse's lone porter takes on a work morning. */
function firstHaul(state: WorldState, store: Building): PorterJob | undefined {
  const porter = store.rt!.workers[0]!;
  store.rt!.workers = [porter];
  toWork(state, [porter]);
  let job: PorterJob | undefined;
  ticks(state, TICKS_PER_HOUR, (s) => (job ??= s.logistics.jobs.find((j) => j.porter === porter)));
  return job;
}

/** A Town whose storehouse A holds bread and coal, with a bare stall beside it wanting the bread. */
function busyStore() {
  const fixture = steamFixture();
  const { state, f, engine } = fixture;
  engine.rt!.input[COAL] = 0;
  const [a, other] = f.b.storehouses.map((id) => findById(state.buildings, id)!) as [Building, Building];
  other.rt!.store[COAL] = 0;
  a.rt!.store[COAL] = 4;
  a.rt!.store[BREAD] = 40;
  const stall = raise(state, 'market-stall', 45, 51, 2);
  return { ...fixture, a, stall };
}

describe("a boiler's coal", () => {
  it('is carried before the shelves are filled', () => {
    const { state, a, stall, engine } = busyStore();
    // No storehouse is near enough to the engine, so A, the nearest, serves it.
    expect(firstHaul(state, a)).toMatchObject({ good: COAL, from: a.id, to: engine.id });
    // With the bunker full, the same porter fills the stall.
    const full = busyStore();
    full.engine.rt!.input[COAL] = 2;
    expect(firstHaul(full.state, full.a)).toMatchObject({ good: BREAD, to: full.stall.id });
    expect(stall.def).toBe('market-stall');
  });

  it('is relayed to the storehouse that serves the engine, ahead of the shelves', () => {
    const { state, a, engine } = busyStore();
    const near = raise(state, 'storehouse', 52, 42);
    staff(state, near, []);
    for (const r of state.residents.filter((x) => x.stage === 'adult' && !x.jobId).slice(0, 1))
      hire(state, r, near);
    const inRange = (p: Building, q: Building) => tileDistance(doorTile(p), doorTile(q)) <= LOGISTICS_RANGE;
    expect([inRange(a, near), inRange(near, engine), inRange(a, engine)]).toEqual([true, true, false]);
    expect(firstHaul(state, a)).toMatchObject({ good: COAL, from: a.id, to: near.id });
  });

  it('is never passed between two storehouses that both reach the engine', () => {
    const { state, f, engine } = steamFixture();
    onlyTheEngine(state, engine);
    engine.rt!.input[COAL] = 0;
    for (const b of state.buildings) b.rt?.store.fill(0);
    // The carrier brings no more: what there is must do.
    state.economy.treasury = 0;
    const busy = findById(state.buildings, f.b.storehouses[0])!;
    const [near, nearer] = [raise(state, 'storehouse', 50, 37), raise(state, 'storehouse', 52, 42)];
    nearer.rt!.store[COAL] = 2;
    const porters = state.residents.filter((r) => r.stage === 'adult' && !r.jobId).slice(0, 3);
    [busy, near, nearer].forEach((store, k) => {
      store.rt!.paused = false;
      hire(state, porters[k]!, store);
    });
    toWork(
      state,
      porters.map((r) => r.id),
    );
    const coal = new Map<number, PorterJob>();
    ticks(state, 6 * TICKS_PER_HOUR, (s) => {
      s.economy.treasury = 0;
      for (const j of s.logistics.jobs) if (j.good === COAL) coal.set(j.id, j);
    });
    expect(coal.size).toBeGreaterThan(0);
    expect([...coal.values()].filter((j) => j.to !== engine.id)).toEqual([]);
    expect(nearer.rt!.store[COAL]).toBe(0);
  });
});
