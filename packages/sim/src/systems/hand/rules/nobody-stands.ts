// Nobody Stands: there is no standing room, and one evening with half the town out and next to nobody sent
// on for want of a seat. The fewest yet stands until an evening does better.
import { RoundFlags } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { dayIndex } from '../../economy/time';
import { crowdAt, eveningIsOn, openPlaces } from '../measure';
import { EVENING_OVER } from './crowd';
import type { CardRule } from './rule';

/** How many have been sent on tonight at least once: they got to a place, and it had no seat left. */
export function sentOn(state: WorldState): number {
  const today = dayIndex(state.tick);
  let n = 0;
  for (const r of state.residents) {
    if (r.roundDay !== today || !r.round || r.roundEvening === undefined) continue;
    for (let k = r.roundEvening; k < r.round.length; k++) {
      const s = r.round[k]!;
      if (s.kind !== 'shop' && s.kind !== 'visit' && s.flags & RoundFlags.turnedAway) {
        n++;
        break;
      }
    }
  }
  return n;
}

export const nobodyStands: CardRule = {
  ask: (_state, def) => ({ target: def.n.sent!, data: [] }),
  begin(_state, _ctx, u, def) {
    u.value = def.n.none!;
  },
  hour(state, _ctx, u, def, hour) {
    const t = state.evenings.tonight;
    if (hour !== EVENING_OVER || !eveningIsOn(state) || t.grownups === 0) return;
    if (t.out * 100 < def.n.out! * t.grownups) return;
    const n = sentOn(state);
    if (n >= u.value) return;
    u.value = n;
    u.places = openPlaces(state)
      .sort((a, b) => crowdAt(state, b.id) - crowdAt(state, a.id) || (a.id < b.id ? -1 : 1))
      .slice(0, 3)
      .map((p) => p.id);
  },
  words: (_state, u, def) => (u.value === def.n.none ? [['value', 'no such evening yet']] : []),
  spots: (_state, u) => u.places ?? [],
};
