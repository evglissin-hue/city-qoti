// A chore the hunt counts: the Watch's stipend is a choice made once. The sim pays none out of an empty
// purse or in lean times, so there is nothing to turn off; switched with the purse, it was turned six and
// seven times in a Town's seventy days.
import { LEDGER_CATEGORIES, PENNIES_PER_COIN } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { autoplay } from '../autoplay';
import { Planner } from '../planner';
import { watch, WATCH_BUDGET } from './watch';

const SALES = LEDGER_CATEGORIES.findIndex((c) => c.id === 'sales');

describe('the watch advisor', () => {
  it(
    'sets the stipend once a season pays its way with 150 coins in hand, and leaves it on',
    { timeout: 60_000 },
    () => {
      /** The stipend after one visit, with this many coins in the treasury and this season's balance. */
      const budgetAfter = (on: boolean, coins: number, balance: number) => {
        const h = autoplay('hazel', 8).hamlet;
        const w = h.world;
        w.charter.rank = 'village';
        w.settings.threat = 'standard';
        w.watch.budget = on ? WATCH_BUDGET * PENNIES_PER_COIN : 0;
        w.economy.treasury = coins * PENNIES_PER_COIN;
        // A standing Watch House (the roster is minded only once there is one).
        const site = w.buildings.find((b) => b.stage === 'built')!;
        w.buildings.push({ ...site, id: w.nextId++, def: 'watch-house' });
        const p = new Planner(h);
        w.economy.season.money[SALES]! += Math.round((balance - p.seasonBalance()) * PENNIES_PER_COIN);
        watch.create(p).visit({ afternoon: false });
        return w.watch.budget / PENNIES_PER_COIN;
      };
      // Off, it waits for the coins and for a season in the black, then comes on.
      expect(budgetAfter(false, 120, 10)).toBe(0);
      expect(budgetAfter(false, 200, -10)).toBe(0);
      expect(budgetAfter(false, 200, 10)).toBe(WATCH_BUDGET);
      // On, it stays on whatever the purse does: a treasury in debt pays nobody anyway.
      expect(budgetAfter(true, 40, -10)).toBe(WATCH_BUDGET);
      expect(budgetAfter(true, -5, -10)).toBe(WATCH_BUDGET);
    },
  );
});
