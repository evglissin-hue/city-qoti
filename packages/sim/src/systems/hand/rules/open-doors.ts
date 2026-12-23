// Open Doors: the six people nobody calls on, by name, and a new friend for as many of them as may be.
import type { EntityId, Resident, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { findById } from '../../../state/entities';
import { dayIndex } from '../../economy/time';
import { seasonNow } from '../measure';
import { someNames } from '../words';
import type { CardRule } from './rule';

function friendsOf(r: Resident): number {
  let n = 0;
  for (const f of r.friends) if (f.level >= 1) n++;
  return n;
}

/** Whoever has fewest friends and has been here long enough to have some, loneliest first (ties by a roll). */
function loneliest(state: WorldState, settled: number, not: readonly EntityId[]): Resident[] {
  const today = dayIndex(state.tick);
  const season = seasonNow(state).index;
  const list: { r: Resident; n: number; roll: number }[] = [];
  for (const r of state.residents) {
    if (r.stage === 'child' || not.includes(r.id)) continue;
    const h = findById(state.households, r.householdId);
    if (!h || !h.homeId || today - h.arrivedDay < settled) continue;
    list.push({ r, n: friendsOf(r), roll: roll(state, 'open-doors', 1000, season, r.id) });
  }
  return list.sort((a, b) => a.n - b.n || a.roll - b.roll || a.r.id - b.r.id).map((x) => x.r);
}

export const openDoors: CardRule = {
  // `data` is how many friends each had when the card was dealt, beside `who`.
  ask(state, def) {
    const six = loneliest(state, def.n.settled!, []).slice(0, def.n.lonely!);
    if (six.length < def.n.lonely!) return null;
    six.sort((a, b) => a.id - b.id);
    return { target: def.n.friends!, who: six.map((r) => r.id), data: six.map(friendsOf) };
  },
  hour(state, _ctx, u, def) {
    // Somebody who has moved away leaves their place on the list to the next.
    const who = u.who ?? [];
    for (let i = 0; i < who.length; i++) {
      if (findById(state.residents, who[i]!)) continue;
      const next = loneliest(state, def.n.settled!, who)[0];
      if (!next) continue;
      who[i] = next.id;
      u.data[i] = friendsOf(next);
    }
  },
  count(state, u) {
    let n = 0;
    (u.who ?? []).forEach((id, i) => {
      const r = findById(state.residents, id);
      if (r && friendsOf(r) > u.data[i]!) n++;
    });
    return n;
  },
  words(state, u) {
    const waiting = (u.who ?? []).filter((id, i) => {
      const r = findById(state.residents, id);
      return r !== undefined && friendsOf(r) <= (u.data[i] ?? 0);
    });
    return [['names', someNames(state, waiting, 6)]];
  },
  hearts: (_state, u) => u.who ?? [],
};
