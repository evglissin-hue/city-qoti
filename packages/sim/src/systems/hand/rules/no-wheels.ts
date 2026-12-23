// No Wheels in the Old Streets: the carts stay in, and at six of an evening every counter has supper on it
// and something sweet beside it.
import type { Building, WorldState } from '../../../contracts';
import { outletFood } from '../../economy/outlets';
import { sellsTreats, treatsOnShelf } from '../../market/round';
import { countEvening } from './crowd';
import type { CardRule } from './rule';

const HELD = 0;

/** Counters that sell treats of an evening (the ones a crowd looks for): each wants supper too where it sells it. */
function counters(state: WorldState): Building[] {
  return state.buildings.filter((b) => sellsTreats(state, b));
}

function stocked(state: WorldState, b: Building): boolean {
  if (!treatsOnShelf(state, b)) return false;
  // A tavern pours and does not sell suppers.
  return b.def === 'tavern' || outletFood(state, b.id) > 0;
}

export const noWheels: CardRule = {
  ask(state, def) {
    const all = counters(state);
    return all.length < 2 ? null : { target: def.n.evenings!, data: [-1] };
  },
  hour(state, _ctx, u, def, hour) {
    if (hour === def.n.hour)
      countEvening(
        state,
        u,
        HELD,
        counters(state).every((b) => stocked(state, b)),
      );
  },
};
