// Everybody's Wedding: married couples who are both at the festival say it again there. Counted at nine,
// while the guests are still at the table.
import type { EntityId, WorldState } from '../../../contracts';
import { shareOf } from '../measure';
import type { CardRule } from './rule';

const SAID = 21;

/** Married couples, each once, by the lower id of the two. */
function couples(state: WorldState): [EntityId, EntityId][] {
  const out: [EntityId, EntityId][] = [];
  for (const r of state.residents)
    if (r.partner && r.marriedDay && r.id < r.partner) out.push([r.id, r.partner]);
  return out;
}

export const wedding: CardRule = {
  ask(state, def) {
    const all = couples(state).length;
    if (all < def.n.couples! + 2) return null;
    return { target: shareOf(all, def.n.percent!, def.n.couples!), data: [], who: [] };
  },
  hour(state, _ctx, u, _def, hour) {
    const guests = state.festival.guests;
    if (hour !== SAID || !guests) return;
    const here = couples(state).filter(([a, b]) => guests.includes(a) && guests.includes(b));
    u.value = here.length;
    u.who = here.flat().sort((a, b) => a - b);
  },
  hearts: (_state, u) => u.who ?? [],
};
