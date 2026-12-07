// P7 merge, found by the dead-end hunt: the Farmland bar asks for land on short Food cover only while
// the Food makers fall behind its use, as the trade score's cover need does (docs/spec/13-ledger.md,
// The trade score: "so the bar never asks for land nothing would take"). On oak's year the farms made
// more than the town ate and the stock was climbing, so the growth pass wanted no farm, yet the bar
// read short cover and said a lot was waiting for three days over eight free farm lots (the audit's
// growth-wait-broken).
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DEMAND_KINDS } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { familyIndex } from '../../src/state/zones';
import { writeDemand } from '../../src/systems/growth';
import { townNeeds } from '../../src/systems/growth/trades';
import { villageFixture } from '../fixtures/village';

const g = (id: string) => content.goodIndex.get(id)!;
const FARM = DEMAND_KINDS.indexOf('farmland');
const reasons = (s: WorldState) => s.demand.reasons[FARM]!.map((r) => r.code);

/** The village with no Food in store and no carrier loads, so only the cover can light the bar. */
function bareLarder(): WorldState {
  const s = villageFixture().state;
  for (const b of s.buildings) {
    if (!b.rt) continue;
    for (let i = 0; i < content.goods.length; i++) if (content.goods[i]!.family === 'food') b.rt.store[i] = 0;
  }
  for (const day of s.carrier.bought) day.fill(0);
  return s;
}

describe('the Farmland bar on short Food cover', () => {
  it('asks while the makers fall behind what the town eats', () => {
    const s = bareLarder();
    s.economy.yesterday.produced.fill(0);
    writeDemand(s, null);
    expect(reasons(s)).toContain('foodCover');
  });

  it('is quiet while the makers keep ahead of it, the stock on its way up', () => {
    const s = bareLarder();
    const n = townNeeds(s);
    const use = n.famUse[familyIndex('food')]!;
    expect(use).toBeGreaterThan(0);
    s.economy.yesterday.produced[g('vegetables')] = use + 10;
    writeDemand(s, null);
    expect(reasons(s)).not.toContain('foodCover');
    expect(s.demand.bars[FARM]).toBe(0);
  });
});
