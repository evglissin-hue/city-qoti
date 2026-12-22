// The contracts advisor: the Ledger reads the post office's offers. It takes one on when the town
// already holds the goods to spare (`AgreementView.holds`: what the cart may load above the family's
// reserve and winter mark, less what the contracts under way still want), and says no to an offer the
// town still could not fill on the day before it lapses, so the next neighbor's offer finds room on the
// list. A sensible Ledger never promises goods it has yet to make: a missed contract costs renown.
import { content } from '@qoti/content';
import type { WorldState } from '@qoti/sim';
import { agreementViews } from '../../../../packages/sim/src/view/agreements';
import { dayIndex } from '../../../../packages/sim/src/systems/economy/time';
import type { Planner } from '../planner';
import type { Advisor, AdvisorDef } from './types';

class Contracts implements Advisor {
  constructor(readonly p: Planner) {}

  private get w(): WorldState {
    return this.p.w;
  }

  visit(): void {
    const w = this.w;
    if (w.agreements.list.length === 0) return;
    const { acceptedMax, waitDays } = content.agreements;
    for (const { id } of w.agreements.list.filter((a) => a.status === 'offered')) {
      // Read again for each offer: a contract just taken on has its goods promised.
      const views = agreementViews(w);
      const a = views.find((x) => x.id === id)!;
      const taken = views.filter((x) => x.status === 'accepted').length;
      if (taken < acceptedMax && a.holds >= a.amount) {
        this.p.do(`accept ${a.amount} ${a.good} for ${a.neighborName}`, [
          { t: 'agreement.accept', id: a.id },
        ]);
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
