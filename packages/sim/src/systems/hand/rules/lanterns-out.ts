// Lanterns Out: three evenings with no lamp lit and the sky for a show. On them folk walk as far again for
// it and nowhere is as good as the dark past the last house (systems/residents/round.ts), so what is wanted
// there is somewhere to sit. `places` is every such place there is, `place` the one with most folk yet.
import { MAP_SIZE } from '../../../constants';
import type { Place, WorldState } from '../../../contracts';
import { crowdAt, goers, openPlaces, seasonNow, shareOf } from '../measure';
import { bestEvening, bestVisits, visitsTo } from './crowd';
import type { CardRule } from './rule';

/** Places with nothing built within `clear` steps any way of them. */
function pastTheLastHouse(state: WorldState, clear: number): Place[] {
  const built = state.map.occupant;
  return openPlaces(state).filter((p) => {
    if (p.id.startsWith('ice:')) return false;
    const x = p.tile % MAP_SIZE;
    const z = (p.tile - x) / MAP_SIZE;
    for (let dz = -clear; dz <= clear; dz++)
      for (let dx = -clear; dx <= clear; dx++) {
        const tx = x + dx;
        const tz = z + dz;
        if (tx >= 0 && tz >= 0 && tx < MAP_SIZE && tz < MAP_SIZE && built[tz * MAP_SIZE + tx]) return false;
      }
    return true;
  });
}

function darkTonight(state: WorldState, n: Readonly<Record<string, number>>): boolean {
  const { day } = seasonNow(state);
  return day >= n.from! && day <= n.to!;
}

export const lanternsOut: CardRule = {
  ask(state, def) {
    const has = bestVisits(state, pastTheLastHouse(state, def.n.clear!));
    const want = shareOf(goers(state).length, def.n.percent!, def.n.least!, def.n.most!);
    return { target: Math.max(want, Math.round((has * def.n.gain!) / 100)), data: [] };
  },
  hour(state, _ctx, u, def) {
    const out = pastTheLastHouse(state, def.n.clear!);
    u.places = out.map((p) => p.id);
    if (!darkTonight(state, def.n) || visitsTo(state, out) <= u.value) return;
    out.sort((a, b) => crowdAt(state, b.id) - crowdAt(state, a.id) || (a.id < b.id ? -1 : 1));
    u.place = out[0]!.id;
  },
  count: (state, u, def) =>
    darkTonight(state, def.n)
      ? bestEvening(state, u, () => visitsTo(state, pastTheLastHouse(state, def.n.clear!)))
      : u.value,
  bends: (state, _u, def) => (darkTonight(state, def.n) ? [{ key: 'threat', n: def.n.threat! }] : []),
  terms: (state, _u, def) => (darkTonight(state, def.n) ? ['no-lamps', 'star-gazing'] : []),
  words: (_state, _u, def) => [['clear', String(def.n.clear)]],
  spots: (_state, u) => (u.place ? [u.place] : []),
};
