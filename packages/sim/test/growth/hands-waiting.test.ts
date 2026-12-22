// No new business while businesses stand empty for want of hands (HANDS_WAITING): the Workshops
// bar goes quiet with the 'hands' reason, and growth starts no business that night. On oak a hamlet
// of 19 had grown 22 businesses, most of them empty, before this. Farmland in a hungry town asks only
// after its own: there the hands go to food work first, and a farm is what the town is short of.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { BuildingStatus, DEMAND_KINDS } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import {
  businessesWaitingHands,
  FARM_FOOD_DAYS,
  foodDaysInHand,
  growthDemand,
  HANDS_WAITING,
  writeDemand,
} from '../../src/systems/growth';
import { demandWhy } from '../../src/view/demand';
import { villageFixture } from '../fixtures/village';
import { build } from '../hearth/helpers';

const g = (id: string) => content.goodIndex.get(id)!;
const bar = (s: WorldState, kind: (typeof DEMAND_KINDS)[number]) => {
  const i = DEMAND_KINDS.indexOf(kind);
  return { value: s.demand.bars[i]!, lit: s.demand.lit[i]!, reasons: s.demand.reasons[i]! };
};
const workshops = (s: WorldState) => bar(s, 'workshops');

/** Cloth short with wool in store: the Workshops bar wants a weaver. */
function clothShort() {
  const f = villageFixture();
  const s = f.state;
  s.market.demand.fill(0);
  for (const b of s.buildings) if (b.rt) b.rt.store[g('cloth')] = 0;
  findById(s.buildings, f.b.storehouses[0])!.rt!.store[g('wool')] = 60;
  s.market.demand[g('cloth')] = 40;
  return f;
}

/** `n` built businesses with nobody at work (grown on a lot, as growth would have). */
function emptyBusinesses(s: WorldState, n: number, def = 'workshop', trade = 'cider-maker'): void {
  for (let k = 0; k < n; k++) {
    const b = build(s, def, 40 + 4 * k, def === 'workshop' ? 150 : 158, 0, 0, trade);
    b.lot = s.nextId++;
  }
}

/** Food in the granary for exactly `days` of the town's eating, and none anywhere else. */
function larder(f: ReturnType<typeof villageFixture>, days: number): void {
  const s = f.state;
  const food = content.goods.flatMap((x, i) => (x.family === 'food' ? [i] : []));
  for (const b of s.buildings)
    if (b.rt) for (const i of food) for (const k of ['store', 'output'] as const) b.rt[k][i] = 0;
  for (const h of s.households) h.pantry.fill(0);
  findById(s.buildings, f.b.granary)!.rt!.store[g('grain')] = Math.ceil(days * s.residents.length);
}

describe('businesses waiting for hands', () => {
  it('counts built businesses with nobody at work', () => {
    const { state: s } = clothShort();
    const before = businessesWaitingHands(s);
    emptyBusinesses(s, 2);
    expect(businessesWaitingHands(s)).toBe(before + 2);
  });

  it('quiets the Workshops bar and starts no business while two stand empty in a town that eats', () => {
    const f = clothShort();
    const s = f.state;
    larder(f, FARM_FOOD_DAYS);
    writeDemand(s, null);
    expect(workshops(s).value).toBeGreaterThan(0);
    expect(workshops(s).reasons.some((r) => r.code === 'hands')).toBe(false);
    emptyBusinesses(s, HANDS_WAITING - businessesWaitingHands(s));
    expect(businessesWaitingHands(s)).toBeGreaterThanOrEqual(HANDS_WAITING);
    writeDemand(s, null);
    const w = workshops(s);
    expect(w.lit).toBe(false);
    expect(w.reasons.at(-1)).toEqual({ code: 'hands' });
    expect(demandWhy({ code: 'hands' })).toMatch(/hands/);
    const d = growthDemand(s);
    expect(d.crafts + d.farms + d.shops).toBe(0);
  });

  it('lets a hungry town start a farm all the same, unless food places stand empty too', () => {
    const f = clothShort();
    const s = f.state;
    larder(f, 1);
    emptyBusinesses(s, HANDS_WAITING);
    expect(foodDaysInHand(s)).toBeLessThan(FARM_FOOD_DAYS);
    expect(growthDemand(s)).toMatchObject({ crafts: 0, shops: 0, farms: 1 });
    writeDemand(s, null);
    // The bar says where it stands on the land, not that it waits for hands.
    const farmland = bar(s, 'farmland');
    expect(farmland.value).toBeGreaterThan(0);
    expect(farmland.reasons.some((r) => r.code === 'hands')).toBe(false);
    expect(workshops(s).reasons.at(-1)).toEqual({ code: 'hands' });
    emptyBusinesses(s, HANDS_WAITING, 'farmstead', 'dairy');
    expect(growthDemand(s).farms).toBe(0);
    writeDemand(s, null);
    expect(bar(s, 'farmland').reasons.at(-1)).toEqual({ code: 'hands' });
  });

  it('counts no baker without grain among them: it waits for the farm, not for hands', () => {
    const f = clothShort();
    const s = f.state;
    larder(f, 1);
    emptyBusinesses(s, HANDS_WAITING, 'workshop', 'baker');
    expect(growthDemand(s).farms).toBe(0);
    for (const b of s.buildings)
      if (b.trade === 'baker' && b.rt!.workers.length === 0) b.rt!.status |= BuildingStatus.missingInput;
    expect(growthDemand(s).farms).toBe(1);
  });
});
