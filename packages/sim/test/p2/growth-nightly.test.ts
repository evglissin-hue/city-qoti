// The game as it ships: P9C's day passes are built and switched off (GROWTH_BY_DAY), so growth starts
// sites at 01:00 only, on main's schedule and allowance; a lot that waits says the night's hour.
import { describe, expect, it } from 'vitest';
import {
  DEMAND_KINDS,
  GROWTH_BY_DAY,
  GROWTH_DAY_HOMES_ONLY,
  GROWTH_NIGHT_HOUR,
  TICKS_PER_DAY,
} from '../../src/constants';
import { dailyOffset, dayIndex } from '../../src/systems/economy/time';
import { allowanceNight, growth, nextGrowthHour, refreshDemand } from '../../src/systems/growth';
import { createTickCtx } from '../../src/turn';
import { demandView } from '../../src/view/demand';
import { villageFixture } from '../fixtures/village';
import { lotsIn, paintZone, zoneNow } from '../growth/helpers';

describe('growth with the day passes switched off', () => {
  it('is switched off, and the system starts nothing outside 01:00', () => {
    expect(GROWTH_BY_DAY).toBe(false);
    expect(GROWTH_DAY_HOMES_ONLY).toBe(false);
    expect(GROWTH_NIGHT_HOUR).toBe(1);
    // The night's allowance is keyed as main keyed it: the day of the 01:00 pass.
    for (let d = 1; d < 5; d++) {
      const night = d * TICKS_PER_DAY + dailyOffset(1) - TICKS_PER_DAY;
      expect(allowanceNight(night)).toBe(dayIndex(night));
    }
  });

  it('starts nothing by day and says a waiting lot starts at 1:00', () => {
    const { state: s } = villageFixture();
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
