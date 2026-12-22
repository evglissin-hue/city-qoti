// Growth order (systems/growth/index.ts, startSites): while a farm's worth of food jobs stands open for
// every sixty folk, the night's pass tries homes before farms (the hands first); else farms come first,
// as food matters most. One start left for the day shows which went first.
import { describe, expect, it } from 'vitest';
import {
  allowanceNight,
  FARM_HANDS_FOLK,
  GROWTH_PER_DAY,
  growthDemand,
  growthPass,
} from '../../src/systems/growth';
import { createTickCtx } from '../../src/turn';
import { villageFixture } from '../fixtures/village';
import { paintZone, zoneNow } from './helpers';
import { addResident, place } from '../village/helpers';

/** The village with Homes and Farmland lots free, both wanted, one start left today; `folk` in all. */
function onlyOneStart(foodOpen: boolean, folk = 0) {
  const { state: s } = villageFixture();
  // Children: more mouths, and no hands for the jobs that stand open.
  while (s.residents.length < folk) addResident(s, s.households[s.residents.length % 4]!, 'child');
  paintZone(s, 'farms', [83, 38, 96, 49]);
  zoneNow(s);
  // A built grain farm with nobody at work is an open food job.
  if (foodOpen) place(s, 'farmstead', 60, 30, 0, 'grain-farm');
  const want = growthDemand(s);
  expect(want.homes).toBeGreaterThan(0);
  expect(want.farms).toBeGreaterThan(0);
  // The allowance a pass now spends (a day pass borrows from the coming night).
  s.demand.starts = { day: allowanceNight(s.tick), n: GROWTH_PER_DAY - 1 };
  const before = new Set(s.buildings.map((b) => b.id));
  const started = growthPass(s, createTickCtx(s));
  const grown = s.buildings.filter((b) => !before.has(b.id));
  return { started, grown };
}

describe('the night’s pass with one start left', () => {
  it('starts a farm first when no food job stands open', () => {
    const { started, grown } = onlyOneStart(false);
    expect(started).toBe(1);
    expect(grown.map((b) => b.def)).toEqual(['farmstead']);
  });

  it('starts a home first while a farm’s worth of food jobs stands open', () => {
    const { started, grown } = onlyOneStart(true);
    expect(started).toBe(1);
    expect(grown.map((b) => b.def)).toEqual(['cottage']);
  });

  it('starts a farm first in a town the same few open jobs are nothing to', () => {
    const { started, grown } = onlyOneStart(true, 2 * FARM_HANDS_FOLK);
    expect(started).toBe(1);
    expect(grown.map((b) => b.def)).toEqual(['farmstead']);
  });
});
