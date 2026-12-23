// The Pass, Closed by Choice: the bar goes across at the end of the first day. Five days fed and warm and a
// good feast at the end of them; if the larder comes down to its last half day the bar comes off again,
// and it was a good try.
import type { Resident, WorldState } from '../../../contracts';
import { findById } from '../../../state/entities';
import { firewoodADay, woodpile } from '../../seasons/stores';
import { festivalStars, goers, seasonNow } from '../measure';
import { starsText } from '../words';
import { daysText, larderDays } from './nothing-bought-in';
import type { CardRule } from './rule';

const FEAST = 0;
/** The hour everybody has had breakfast who is going to, and the fires have been lit or not. */
const ROLL_CALL = 8;
/** A food need under this at roll call went without. */
const FED = 65;

/** Households where nobody has eaten this morning. */
export function hungryHomes(state: WorldState): number {
  let n = 0;
  for (const h of state.households) {
    if (!h.homeId) continue;
    const home = h.members
      .map((id) => findById(state.residents, id))
      .filter((r): r is Resident => r !== undefined && r.activity.kind !== 'arrive');
    if (home.length > 0 && home.every((r) => r.needs[0]! < FED)) n++;
  }
  return n;
}

export function coldHomes(state: WorldState): number {
  let n = 0;
  for (const h of state.households) if ((h.warmth?.coldHours ?? 0) > 0) n++;
  return n;
}

function woodDays(state: WorldState): number {
  return Math.floor((woodpile(state) * 100) / Math.max(1, firewoodADay(state)));
}

export const passClosed: CardRule = {
  ask(state, def) {
    if (larderDays(state) < def.n.larder! || woodDays(state) < def.n.wood!) return null;
    return { target: def.n.parts!, data: [0] };
  },
  hour(state, _ctx, u, def, hour) {
    if (u.broken) return;
    const { today } = seasonNow(state);
    const shut = state.hand.season !== null && today > state.hand.season.laid;
    if (shut && hour === ROLL_CALL) {
      if (hungryHomes(state) > def.n.hungry! || coldHomes(state) > def.n.cold!) {
        u.broken = true;
        return;
      }
      u.value += 1;
    }
    if (shut && larderDays(state) < def.n.bare!) u.broken = true;
    const stars = festivalStars(state);
    if (stars !== null && stars >= def.n.stars! && u.data[FEAST] === 0) {
      u.data[FEAST] = 1;
      u.value += 1;
    }
  },
  terms(state, u) {
    const laid = state.hand.season?.laid ?? seasonNow(state).today;
    return !u.broken && seasonNow(state).today > laid ? ['pass-shut'] : [];
  },
  words: (state, _u, def) => [
    ['stars', starsText(def.n.stars!).split(' ')[0]!],
    ['larder', daysText(larderDays(state))],
    ['wood', daysText(woodDays(state))],
  ],
  hearts: (state) =>
    goers(state)
      .filter((r) => r.bond < 5)
      .sort((a, b) => a.bond - b.bond || a.id - b.id)
      .map((r) => r.id),
};
