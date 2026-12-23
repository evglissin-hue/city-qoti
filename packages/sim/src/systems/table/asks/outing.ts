// A picnic, or tea (docs/spec/23-two-at-the-table.md, 1). For both: the food is out of the Ledger's stores
// and the grass is the Hearth's. It is on the card because an evening of nothing but wants is an evening
// at the office; it is light, seldom, and only on a day with the weather and the larder for it.
import { GATHERING, gatheringById, TABLE } from '@qoti/content';
import type { WorldState } from '../../../contracts';
import { dayIndex, hourOf } from '../../economy/time';
import { canSpare, lastHeld, pendingOf } from '../../gatherings/api';
import { familyCover } from '../../market/balances';
import { seasonNow, weatherToday } from '../../seasons/api';
import { ask } from '../ask';
import { lineOf } from '../lines';
import { type AskSource, subjectOf } from '../source';

const WET: readonly string[] = ['rain', 'storm', 'snow'];
const WINTER = 3;

function fine(state: WorldState): boolean {
  return seasonNow(state).season !== WINTER && !WET.includes(weatherToday(state));
}

export const outingAsks: AskSource = {
  id: 'outing',
  rest: 5,
  asks(state) {
    if (!fine(state) || state.residents.length < Math.max(TABLE.outingPeople, GATHERING.minGuests)) return [];
    const today = dayIndex(state.tick);
    // Tea is the rarer pleasure: a town with treats to spare is asked to put the cups out first.
    for (const kind of ['tea', 'picnic']) {
      const def = gatheringById.get(kind);
      if (!def || hourOf(state.tick) >= def.from || !canSpare(state, def)) continue;
      if (kind === 'picnic' && familyCover(state, 0) < TABLE.outingFood) continue;
      const last = Math.max(lastHeld(state, 'tea'), lastHeld(state, 'picnic'));
      if (pendingOf(state, 'tea') || pendingOf(state, 'picnic')) return [];
      if (last >= 0 && today - last < TABLE.outingApart) return [];
      return [
        ask(state, {
          source: 'outing',
          subject: kind,
          lane: 'both',
          weight: TABLE.weight.outing + (last < 0 ? 4 : 0),
          words: `outing-${kind}`,
          ref: { kind: 'tool', tool: 'gather', variant: kind },
        }),
      ];
    }
    return [];
  },
  look(state, key) {
    const kind = subjectOf(key);
    const set = pendingOf(state, kind);
    if (set) return { standing: 'done', by: [set.by] };
    const line = lineOf(state, key);
    if (line && lastHeld(state, kind) >= line.day) return { standing: 'done', by: [] };
    return { standing: fine(state) ? 'open' : 'gone' };
  },
};
