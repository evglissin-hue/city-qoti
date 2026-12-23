// Trade contracts (docs/spec/23-two-at-the-table.md, 1; 13-ledger.md, Agreements). The Ledger's: one that
// will fall short as things stand, and one on the table that will not wait for an answer.
import { content, TABLE } from '@qoti/content';
import type { Agreement, Ask, WorldState } from '../../../contracts';
import { familyIndex } from '../../../state/zones';
import { contractHolds, spareBook } from '../../../view/agreements';
import { isOpen, owed } from '../../agreements/api';
import { dayText } from '../../agreements/time';
import { dayIndex } from '../../economy/time';
import { ask } from '../ask';
import { lineOf } from '../lines';
import { type AskSource, subjectOf } from '../source';
import { countWord, type Fills } from '../words';

/** When a contract falls due (it is judged near midnight): "tonight", "tomorrow night", "Autumn 3". */
function when(day: number, today: number): string {
  const left = day - today;
  return left <= 0 ? 'tonight' : left === 1 ? 'tomorrow night' : dayText(day);
}

function fills(a: Agreement, today: number): Fills {
  return [
    ['neighbor', content.neighborById.get(a.neighbor)?.name ?? a.neighbor],
    ['n', owed(a)],
    ['good', content.goods[a.good]!.label],
    ['day', when(a.deadline, today)],
  ];
}

/** What decides how much goes on the cart, as one number: which good is put first, and what is kept back. */
function loading(state: WorldState, a: Agreement): number {
  const family = familyIndex(content.goods[a.good]!.family);
  const reserve = state.carrier.families[family]?.reserve ?? 0;
  const first = state.carrier.first.includes(a.good) ? 1 : 0;
  return reserve * 10 + first;
}

export const contractAsks: AskSource = {
  id: 'contract',
  asks(state) {
    const out: Ask[] = [];
    const list = state.agreements.list;
    if (!list.some(isOpen)) return out;
    const today = dayIndex(state.tick);
    let book: ReturnType<typeof spareBook> | null = null;
    for (const a of list) {
      if (a.status === 'offered') {
        // An offer the town could never fill is not worth breakfast.
        const [holds] = contractHolds(state, a, (book ??= spareBook(state)));
        if (holds * 3 < a.amount) continue;
        out.push(
          ask(state, {
            source: 'contract',
            subject: `offer.${a.id}`,
            lane: 'ledger',
            weight: TABLE.weight.contractOffer,
            words: 'contract-offer',
            fills: fills(a, today),
            ref: { kind: 'panel', panel: 'balances', page: 'trade' },
            about: 'trade',
          }),
        );
      } else if (a.status === 'accepted' && a.deadline - today <= TABLE.contractDays && owed(a) > 0) {
        const [holds] = contractHolds(state, a, (book ??= spareBook(state)));
        if (holds >= owed(a)) continue;
        out.push(
          ask(state, {
            source: 'contract',
            subject: `due.${a.id}`,
            lane: 'ledger',
            weight: TABLE.weight.contractDue - 4 * Math.max(0, a.deadline - today),
            words: 'contract-due',
            fills: [...fills(a, today), ['spare', holds === 0 ? 'none' : countWord(holds)]],
            ref: { kind: 'panel', panel: 'balances', page: 'trade' },
            about: 'trade',
            value: a.delivered,
            target: a.amount,
            base: loading(state, a),
          }),
        );
      }
    }
    return out;
  },
  look(state, key) {
    const [kind, id] = subjectOf(key).split('.');
    const a = state.agreements.list.find((x) => x.id === Number(id));
    if (!a) return { standing: 'gone' };
    if (kind === 'offer') {
      if (a.status === 'offered') return { standing: 'open' };
      // Taken on or turned down, it has its answer; one that ran out has not.
      return { standing: a.status === 'lapsed' ? 'gone' : 'done' };
    }
    const count = { value: a.delivered, target: a.amount };
    if (a.status !== 'accepted') return { standing: a.status === 'kept' ? 'done' : 'gone', ...count, by: [] };
    const line = lineOf(state, key);
    const deed = line?.base !== undefined && line.base !== loading(state, a);
    return { standing: deed ? 'done' : 'open', ...count };
  },
};
