// Job ranks (systems/residents/jobs.ts, slotPriority): with the town short of food and short of
// timber or stone for the sites, every hand of a food workplace ranks 0, but a lodge's or quarry's
// first hand ranks 0 and its later hands rank 1 (they used to rank 0 for every hand), so a handful
// of hands also reaches the fishery and the storehouse.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { BuildingStatus } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { residentsTick } from '../../src/systems/residents';
import {
  assignJobs,
  FIRST_AFTER_CIRCULATION as FIRST,
  FOOD_MOVES,
  rebalanceJobs,
  SHORT_LATER_HANDS,
  shortages,
  slotPriority,
  type Shortages,
} from '../../src/systems/residents/jobs';
import { createTickCtx } from '../../src/turn';
import { hamletFixture } from '../fixtures/hamlet';
import { tickAt } from '../fixtures/seasonsPlace';
import { building, resident } from '../ledger/helpers';
import { place } from '../village/helpers';

const def = (id: string) => content.buildingById.get(id)!;
const BOTH: Shortages = { food: true, goods: new Set(['timber', 'stone']) };

describe('slotPriority with food and timber both short', () => {
  it('ranks every hand of a food workplace just behind the circulation', () => {
    for (let k = 0; k < 3; k++) expect(slotPriority(def('fishery'), k, BOTH)).toBe(FIRST);
    expect(FIRST).toBeGreaterThan(0);
    expect(FIRST).toBeLessThan(1);
  });

  it('ranks a lodge’s first hand just behind the circulation and its later hands 1', () => {
    expect(slotPriority(def('foresters-lodge'), 0, BOTH)).toBe(FIRST);
    expect(slotPriority(def('foresters-lodge'), 1, BOTH)).toBe(SHORT_LATER_HANDS);
    expect(slotPriority(def('foresters-lodge'), 2, BOTH)).toBe(SHORT_LATER_HANDS);
  });

  it('ranks a quarry’s first hand just behind the circulation and its later hands 1', () => {
    expect(slotPriority(def('quarry'), 0, BOTH)).toBe(FIRST);
    expect(slotPriority(def('quarry'), 1, BOTH)).toBe(SHORT_LATER_HANDS);
    expect(slotPriority(def('quarry'), 2, BOTH)).toBe(SHORT_LATER_HANDS);
  });

  it('does the same with timber alone short', () => {
    const timber: Shortages = { food: false, goods: new Set(['timber']) };
    expect(slotPriority(def('foresters-lodge'), 0, timber)).toBe(FIRST);
    expect(slotPriority(def('foresters-lodge'), 2, timber)).toBe(SHORT_LATER_HANDS);
  });
});

describe('a short autumn', () => {
  const autumn: Shortages = { food: false, goods: new Set(), winter: true };
  const grain = content.tradeById.get('grain-farm')!.method;

  it("keeps a farm's first hand where it is all year, and puts the rest ahead of other work", () => {
    expect(slotPriority(def('farmstead'), 0, autumn, grain)).toBe(FIRST);
    expect(slotPriority(def('farmstead'), 0, { food: false, goods: new Set() }, grain)).toBe(FIRST);
    expect(slotPriority(def('farmstead'), 1, autumn, grain)).toBe(1);
    expect(slotPriority(def('quarry'), 0, autumn)).toBe(2);
  });

  it('sends hands to the harvest four an hour, where a fed town in no hurry moves one', () => {
    const movedInAnHour = (season: number) => {
      const { state, b } = hamletFixture();
      for (const x of state.buildings) if (x.rt) x.rt.workers.length = 0;
      const quarry = place(state, 'quarry', 100, 30, 0);
      const more = place(state, 'quarry', 106, 30, 0);
      const huts = [0, 1, 2, 3].map((i) => place(state, 'fishery', 60 + 4 * i, 30, 0));
      for (const x of state.buildings)
        if (x.rt && x !== quarry && x !== more && !huts.includes(x)) x.rt.paused = true;
      // Six hands cut stone, and the larder holds four days: fed, and no way to the thaw on it.
      const hands = state.residents.slice(0, 6);
      for (const r of state.residents) r.stage = 'child';
      hands.forEach((r, i) => {
        const at = i < 3 ? quarry : more;
        r.stage = 'adult';
        r.jobId = at.id;
        at.rt!.workers.push(r.id);
      });
      for (const h of state.households) h.pantry.fill(0);
      for (const x of state.buildings) if (x.rt) x.rt.store.fill(0);
      building(state, b.granary).rt!.store[content.goodIndex.get('bread')!] = 4 * state.residents.length;
      state.tick = tickAt(0, season, 1, 10) + 29;
      expect(shortages(state)).toMatchObject({ food: false, winter: season === 2 });
      residentsTick(state, createTickCtx(state));
      return huts.reduce((n, hut) => n + hut.rt!.workers.length, 0);
    };
    expect(movedInAnHour(2)).toBe(FOOD_MOVES);
    expect(movedInAnHour(1)).toBe(1);
  });
});

describe('a hungry town with goods piling up at the doors', () => {
  const HUNGRY: Shortages = { food: true, goods: new Set(), haul: true };

  it("puts a storehouse's first two porters first and the rest with food work, in any season", () => {
    for (const k of [0, 1]) expect(slotPriority(def('storehouse'), k, HUNGRY)).toBe(0);
    for (const k of [2, 3]) expect(slotPriority(def('storehouse'), k, HUNGRY)).toBe(1);
    expect(slotPriority(def('granary'), 1, HUNGRY)).toBe(0);
    // Fed, the porters past the second wait their turn as they did.
    const fed: Shortages = { ...HUNGRY, food: false };
    expect(slotPriority(def('storehouse'), 1, fed)).toBe(1);
    expect(slotPriority(def('storehouse'), 2, fed)).toBe(3);
  });

  it('takes the porters it wants from the fisheries that stand full, and leaves each its first hand', () => {
    const { state, b } = hamletFixture();
    for (const x of state.buildings) {
      if (!x.rt) continue;
      for (const k of ['store', 'input', 'output'] as const) x.rt[k].fill(0);
      x.rt.workers.length = 0;
    }
    for (const h of state.households) h.pantry.fill(0);
    for (const r of state.residents) r.jobId = 0;
    const store = building(state, b.storehouse);
    const huts = [0, 1, 2].map((i) => place(state, 'fishery', 60 + 4 * i, 30, 0));
    // Nobody else is hiring.
    for (const x of state.buildings) if (x.rt && x !== store && !huts.includes(x)) x.rt.paused = true;
    const fishers = state.residents.filter((r) => r.stage === 'adult');
    expect(fishers).toHaveLength(5);
    fishers.forEach((r, i) => {
      const hut = huts[i % 3]!;
      r.jobId = hut.id;
      hut.rt!.workers.push(r.id);
    });
    // The hour's status says full; what stands there is still under three days' eating.
    const fill = (full: boolean) => {
      for (const hut of huts) {
        hut.rt!.output[content.goodIndex.get('fish')!] = full ? 5 : 0;
        hut.rt!.status = full ? BuildingStatus.outputFull : 0;
      }
      expect(shortages(state)).toMatchObject({ food: true, haul: full });
    };
    // Room at the huts: every food hand stays, and nobody is spared to carry.
    fill(false);
    expect(rebalanceJobs(state)).toBe(false);
    expect(store.rt!.workers).toHaveLength(0);
    // Full to the brim, their later hands go to the store's first two places, and each hut keeps one.
    fill(true);
    for (let i = 0; i < 10 && rebalanceJobs(state); i++);
    expect(store.rt!.workers).toHaveLength(2);
    expect(huts.map((hut) => hut.rt!.workers.length)).toEqual([1, 1, 1]);
  });
});

describe('the circulation first, then food', () => {
  it('keeps the first builder and porter ahead of every food hand', () => {
    expect(slotPriority(def('storehouse'), 0, BOTH)).toBe(0);
    expect(slotPriority(def('builders-yard'), 0, BOTH)).toBe(0);
    expect(slotPriority(def('fishery'), 0, BOTH)).toBeGreaterThan(0);
  });

  it('puts a fishery’s first hand ahead of the stall’s vendor and the second builder when food is fine', () => {
    const none: Shortages = { food: false, goods: new Set() };
    const fisher = slotPriority(def('fishery'), 0, none);
    expect(fisher).toBe(FIRST);
    expect(fisher).toBeLessThan(slotPriority(def('market-stall'), 0, none));
    expect(fisher).toBeLessThan(slotPriority(def('builders-yard'), 1, none));
    // Later fishers wait behind other work's first hands as before.
    expect(slotPriority(def('fishery'), 1, none)).toBe(2);
  });
});

describe('a few hands in a hungry, timber-short town', () => {
  function hungry(): { state: WorldState; fishery: Building; lodge: Building; store: Building } {
    const { state, b } = hamletFixture();
    const fishery = place(state, 'fishery', 60, 30, 0);
    const lodge = building(state, b.sawpit);
    const store = building(state, b.storehouse);
    // Nothing in the larder or the stores, and every adult out of work.
    for (const x of state.buildings) {
      if (!x.rt) continue;
      for (const k of ['store', 'input', 'output'] as const)
        (x.rt as unknown as Record<string, number[] | undefined>)[k]?.fill?.(0);
      x.rt.workers.length = 0;
    }
    for (const h of state.households) h.pantry.fill(0);
    for (const r of state.residents) r.jobId = 0;
    return { state, fishery, lodge, store };
  }

  it('is short of food and timber', () => {
    const { state } = hungry();
    const s = shortages(state);
    expect(s.food).toBe(true);
    expect(s.goods.has('timber')).toBe(true);
  });

  it('fills the fishery’s and the storehouse’s first slots, not only the lodge', () => {
    const { state, fishery, lodge, store } = hungry();
    const adults = state.residents.filter((r) => r.stage === 'adult');
    expect(adults.length).toBeGreaterThanOrEqual(5);
    const only = adults.slice(0, 5);
    for (const r of adults.slice(5)) r.stage = 'child';
    assignJobs(state, createTickCtx(state));
    expect(only.every((r) => resident(state, r.id).jobId !== 0)).toBe(true);
    expect(fishery.rt!.workers.length).toBeGreaterThanOrEqual(1);
    expect(store.rt!.workers.length).toBeGreaterThanOrEqual(1);
    expect(lodge.rt!.workers.length).toBeLessThanOrEqual(1);
  });
});
