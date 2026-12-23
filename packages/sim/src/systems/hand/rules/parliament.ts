// The Children's Parliament: a law a morning, never the same twice in a season, and somewhere to play near
// most of the children's doors: most of those who live where there is ground for it.
import { type Law, laws, type TownEffect } from '@qoti/content';
import type { EntityId, Resident, WorldState } from '../../../contracts';
import { rollOrder } from '../../../rng/roll';
import { homeDoor, manhattan, pieceTile, roomWithin, seasonNow, tagged } from '../measure';
import { someNames } from '../words';
import type { CardRule } from './rule';

/** The law of the day. */
export function lawToday(state: WorldState): Law {
  const { index, day } = seasonNow(state);
  return rollOrder(state, 'parliament', laws, index)[(day - 1) % laws.length]!;
}

/** Children too far from anywhere to play, by id. */
function without(state: WorldState, children: readonly Resident[], steps: number): EntityId[] {
  const play = state.decor.filter((d) => tagged(d.def, 'play')).map(pieceTile);
  const out: EntityId[] = [];
  for (const r of children) {
    const door = homeDoor(state, r);
    if (door >= 0 && !play.some((t) => manhattan(t, door) <= steps)) out.push(r.id);
  }
  return out;
}

function children(state: WorldState): Resident[] {
  return state.residents.filter((r) => r.stage === 'child');
}

export const parliament: CardRule = {
  ask(state, def) {
    const all = children(state);
    const none = new Set(without(state, all, def.n.steps!));
    // Some live in the thick of the houses, where nothing more will go: nobody is asked for a swing there.
    const could = all.filter(
      (r) => !none.has(r.id) || roomWithin(state, 'swing', homeDoor(state, r), def.n.steps!),
    );
    const target = Math.round((could.length * def.n.percent!) / 100);
    if (all.length < def.n.children! || target - (all.length - none.size) < def.n.wanting!) return null;
    return { target, data: [] };
  },
  count(state, _u, def) {
    const all = children(state);
    return all.length - without(state, all, def.n.steps!).length;
  },
  live: true,
  bends: (state): readonly TownEffect[] => lawToday(state).effects,
  words: (state, _u, def) => [
    ['steps', String(def.n.steps)],
    ['law', lawToday(state).says],
    ['names', someNames(state, without(state, children(state), def.n.steps!))],
  ],
  hearts: (state) => children(state).map((r) => r.id),
};
