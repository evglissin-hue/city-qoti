// The season's deals, and nobody has shaken on one (docs/spec/23-two-at-the-table.md, 1; 13-ledger.md, The
// season plan). The Ledger's, in the first days of a season, while a season's worth of it is left.
import { content, TABLE } from '@qoti/content';
import type { WorldState } from '../../../contracts';
import { activeDeal } from '../../carrier/terms';
import { seasonNow } from '../../seasons/api';
import { ask } from '../ask';
import type { AskSource } from '../source';

function subject(state: WorldState): string {
  const { season, year } = seasonNow(state);
  return `${year}.${season}`;
}

export const dealAsks: AskSource = {
  id: 'deal',
  asks(state) {
    const offers = state.carrier.offers;
    if (offers.length === 0 || activeDeal(state) || seasonNow(state).day > TABLE.dealDays) return [];
    // The one a town would notice first: whoever pays most, else whoever asks least.
    const sells = offers
      .filter((o) => o.side === 'sell')
      .sort((a, b) => b.percent - a.percent || (a.id < b.id ? -1 : 1));
    const buys = offers
      .filter((o) => o.side === 'buy')
      .sort((a, b) => a.percent - b.percent || (a.id < b.id ? -1 : 1));
    const o = buys[0] ?? sells[0]!;
    return [
      ask(state, {
        source: 'deal',
        subject: subject(state),
        lane: 'ledger',
        weight: TABLE.weight.deal,
        words: o.side === 'buy' ? 'deal-buy' : 'deal-sell',
        lever: 'deal',
        fills: [
          ['neighbor', content.neighborById.get(o.neighbor)?.name ?? o.neighbor],
          ['family', o.family],
          ['percent', String(o.percent)],
        ],
        ref: { kind: 'panel', panel: 'balances', page: 'families' },
        about: 'trade',
      }),
    ];
  },
  look(state, key) {
    if (key !== `deal:${subject(state)}` || state.carrier.offers.length === 0) return { standing: 'gone' };
    return { standing: activeDeal(state) ? 'done' : 'open' };
  },
};
