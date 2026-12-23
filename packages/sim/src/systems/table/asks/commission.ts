// Asks from away (docs/spec/23-two-at-the-table.md, 1; 13-ledger.md, Commissions). An offer is for both,
// since it is a thing to say yes or no to; one we said yes to that wants something built is the Ledger's.
// One that only wants goods sees to itself as the stores fill.
import { content, TABLE } from '@qoti/content';
import type { Ask, WorldState } from '../../../contracts';
import { hasTag } from '../../../state/zones';
import { askerName, progressOf } from '../../commissions';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild } from '../means';
import { type AskSource, subjectOf } from '../source';
import { article } from '../words';

function lower(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export const commissionAsks: AskSource = {
  id: 'commission',
  asks(state: WorldState) {
    const out: Ask[] = [];
    for (const c of state.commissions.list) {
      const def = content.commissionById.get(c.def);
      if (!def || (c.status !== 'offered' && c.status !== 'accepted')) continue;
      // "Wren Ashdown, minstrel" signs in full and is spoken of by name; what is for them needs no saying.
      const from = askerName(def).replace(/,.*$/, '');
      const fills = [
        ['from', from],
        ['ask', lower(def.name).replace(` for ${from}`, '')],
      ] as const;
      if (c.status === 'offered') {
        out.push(
          ask(state, {
            source: 'commission',
            subject: `offer.${c.id}`,
            lane: 'both',
            weight: TABLE.weight.commission,
            words: 'commission',
            fills,
            ref: { kind: 'panel', panel: 'balances', page: 'neighbors' },
          }),
        );
        continue;
      }
      const id = def.builds;
      const built = id === undefined ? undefined : content.buildingById.get(id);
      if (id === undefined || !built || !canBuild(state, id) || progressOf(state, def) >= 100) continue;
      if (state.buildings.some((b) => hasTag(b, id))) continue;
      out.push(
        ask(state, {
          source: 'commission',
          subject: `build.${c.id}`,
          lane: 'ledger',
          weight: TABLE.weight.commissionBuild,
          words: 'commission-build',
          fills: [...fills, ['a', article(built.name)], ['building', built.name.toLowerCase()]],
          ref: { kind: 'tool', tool: 'building', variant: id },
        }),
      );
    }
    return out;
  },
  look(state, key) {
    const [kind, id] = subjectOf(key).split('.');
    const c = state.commissions.list.find((x) => x.id === Number(id));
    if (!c) return { standing: 'gone' };
    if (kind === 'offer') {
      if (c.status === 'offered') return { standing: 'open' };
      return { standing: c.status === 'expired' ? 'gone' : 'done' };
    }
    if (c.status === 'done') return { standing: 'done', by: [] };
    if (c.status !== 'accepted') return { standing: 'gone' };
    const wants = content.commissionById.get(c.def)?.builds ?? '';
    const raised = raisedSince(state, lineOf(state, key)?.from ?? state.nextId, (b) => hasTag(b, wants));
    return raised.n > 0 ? { standing: 'done', by: raised.by } : { standing: 'open' };
  },
};
