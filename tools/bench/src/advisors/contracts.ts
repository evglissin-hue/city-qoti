// The contracts advisor: the Ledger reads the post office's offers. It takes one on when the town
// already holds the goods to spare (`AgreementView.holds`: what the cart may load above the family's
// reserve and winter mark), and says no to an offer the town still could not fill on the day before it
// lapses, so the next neighbor's offer finds room on the list. A sensible Ledger never promises goods it
// has yet to make: a missed contract costs renown.
import { content } from '@qoti/content';
import type { WorldState } from '@qoti/sim';
import { agreementViews } from '../../../../packages/sim/src/view/agreements';
import { dayIndex } from '../../../../packages/sim/src/systems/economy/time';
import type { Planner } from '../planner';
import type { Advisor, AdvisorDef } from './types';

/**
 * How many times over the town holds a contract's goods before it signs. Holding them once was not
 * enough: the cart takes them over several mornings, the homes buy from the same shelves meanwhile, and
 * willow's Town missed five of its first six; at half as much again it still missed four of five.
 */
const SPARE_TIMES = 3;

class Contracts implements Advisor {
  constructor(readonly p: Planner) {}

  private get w(): WorldState {
    return this.p.w;
  }

  visit(): void {
    const w = this.w;
    if (w.agreements.list.length === 0) return;
    const { acceptedMax, waitDays } = content.agreements;
    const views = agreementViews(w);
    let taken = views.filter((a) => a.status === 'accepted').length;
    // What the contracts already taken on still want of each good is not to spare twice.
    const promised = new Map<string, number>();
    for (const a of views)
      if (a.status === 'accepted')
        promised.set(a.good, (promised.get(a.good) ?? 0) + Math.max(0, a.amount - a.delivered));
    for (const a of views) {
      if (a.status !== 'offered') continue;
      const spare = a.holds - (promised.get(a.good) ?? 0);
      if (taken < acceptedMax && spare >= a.amount * SPARE_TIMES) {
        if (
          this.p.do(`accept ${a.amount} ${a.good} for ${a.neighborName}`, [
            { t: 'agreement.accept', id: a.id },
          ])
        ) {
          taken++;
          promised.set(a.good, (promised.get(a.good) ?? 0) + a.amount);
        }
      } else if (dayIndex(w.tick) >= a.offeredDay + waitDays - 1) {
        this.p.do(`decline ${a.amount} ${a.good} for ${a.neighborName}`, [
          { t: 'agreement.decline', id: a.id },
        ]);
      }
    }
  }
}

export const contracts: AdvisorDef = {
  id: 'contracts',
  lane: 'ledger',
  slot: 43,
  plays: (opts) => !!opts.village && content.buildingById.has('post-office'),
  create: (p) => new Contracts(p),
};
