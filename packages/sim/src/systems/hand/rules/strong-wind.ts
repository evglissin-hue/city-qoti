// A Good Strong Wind: a seat in the open is a poor thing unless there is something to put your back to.
// The card's own effect takes the draw off everywhere; here it is given back wherever the wind goes round.
import type { Place, WorldState } from '../../../contracts';
import { crowdAt, crowdOf, openPlaces, piecesNear, tagged } from '../measure';
import { bestEvening, bestFull, drawAt } from './crowd';
import type { CardRule } from './rule';

const FOLK = 0;
/** What stops a wind. */
const BREAKS = ['hedge', 'wall', 'fence'];

/** Places out of the wind: under a roof, or with enough hedge, wall or fence close round the seats. */
function sheltered(state: WorldState, pieces: number, near: number): Place[] {
  return openPlaces(state).filter((p) => p.sheltered || breaksAt(state, p, near) >= pieces);
}

function breaksAt(state: WorldState, p: Place, near: number): number {
  let n = 0;
  for (const d of piecesNear(state, p.tile, near)) if (BREAKS.some((tag) => tagged(d.def, tag))) n++;
  return n;
}

export const strongWind: CardRule = {
  ask(state, def) {
    const folk = crowdOf(state, def.n.percent!, def.n.least!, def.n.most!);
    const out = sheltered(state, def.n.pieces!, def.n.near!);
    const has = bestFull(state, out, folk);
    if (openPlaces(state).length < def.n.places! + 1) return null;
    return { target: Math.max(def.n.places!, has + 1), data: [folk] };
  },
  count: (state, u, def) =>
    bestEvening(
      state,
      u,
      () =>
        sheltered(state, def.n.pieces!, def.n.near!).filter((p) => crowdAt(state, p.id) >= u.data[FOLK]!)
          .length,
    ),
  live: true,
  bends: (state, _u, def) => drawAt(sheltered(state, def.n.pieces!, def.n.near!), def.n.shelter!),
  words: (state, u, def) => [
    ['folk', String(u.data[FOLK])],
    ['pieces', String(def.n.pieces)],
    ['near', String(def.n.near)],
    ['out', String(sheltered(state, def.n.pieces!, def.n.near!).length)],
  ],
};
