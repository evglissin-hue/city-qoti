// A hamlet's growth plays by night: P9C's day passes run from Village rank (GROWTH_DAY_FROM_RANK),
// so before the charter growth starts sites at 01:00 only, on main's schedule and allowance, and a
// lot that waits says the night's hour (growth-day.test.ts covers the Village's days).
import { describe, expect, it } from 'vitest';
import { DEMAND_KINDS, GROWTH_DAY_FROM_RANK, GROWTH_NIGHT_HOUR, TICKS_PER_DAY } from '../../src/constants';
import { dailyOffset, dayIndex } from '../../src/systems/economy/time';
import { allowanceNight, growth, nextGrowthHour, refreshDemand } from '../../src/systems/growth';
import { createTickCtx } from '../../src/turn';
import { demandView } from '../../src/view/demand';
import { villageFixture } from '../fixtures/village';
import { lotsIn, paintZone, zoneNow } from '../growth/helpers';

describe("a hamlet's growth, by night only", () => {
  it('runs the day passes from Village rank, and keys the night allowance as main did', () => {
    expect(GROWTH_DAY_FROM_RANK).toBe('village');
    expect(GROWTH_NIGHT_HOUR).toBe(1);
    // The night's allowance is keyed as main keyed it: the day of the 01:00 pass.
    for (let d = 1; d < 5; d++) {
      const night = d * TICKS_PER_DAY + dailyOffset(1) - TICKS_PER_DAY;
      expect(allowanceNight(night)).toBe(dayIndex(night));
    }
  });

  it('starts nothing by day and says a waiting lot starts at 1:00', () => {
    const { state: s } = villageFixture();
    s.charter.rank = 'hamlet';
    // Land cut after the night's pass, which a Village's day passes would take.
    s.tick = TICKS_PER_DAY + dailyOffset(2) - TICKS_PER_DAY;
    paintZone(s, 'homes-low', [66, 71, 80, 72]);
    zoneNow(s);
    expect(lotsIn(s, [66, 71, 80, 72]).length).toBeGreaterThanOrEqual(3);
    s.tick = TICKS_PER_DAY + dailyOffset(9);
    refreshDemand(s, null);
    expect(nextGrowthHour(s)).toBe(1);
    const homes = demandView(s).bars[DEMAND_KINDS.indexOf('homes')]!;
    expect(homes.value).toBeGreaterThan(0);
    expect(homes.reasons.at(-1)).toEqual({ code: 'lotWaiting', value: 1 });
    expect(homes.why.at(-1)).toBe('A lot is free and waiting. Building starts at 1:00.');
    const sites = () => s.buildings.filter((b) => b.lot && b.stage === 'construction').length;
    const before = sites();
    // Every hour of the working day: the system runs and starts nothing.
    for (let h = 9; h <= 17; h++) {
      s.tick = TICKS_PER_DAY + dailyOffset(h);
      if (s.tick % growth.every! === growth.offset) growth.tick(s, createTickCtx(s));
    }
    expect(sites()).toBe(before);
    // The night starts them.
    s.tick = 2 * TICKS_PER_DAY + dailyOffset(1) - TICKS_PER_DAY;
    expect(s.tick % growth.every!).toBe(growth.offset);
    growth.tick(s, createTickCtx(s));
    expect(sites()).toBeGreaterThan(before);
  });
});
