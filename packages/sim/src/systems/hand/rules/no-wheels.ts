// No Wheels in the Old Streets: the carts stay in, and at six of an evening every counter has supper on it
// and something sweet beside it.
import type { Building, WorldState } from '../../../contracts';
import { hasTag } from '../../../state/zones';
import { outletFood } from '../../economy/outlets';
import { sellsTreats, treatsOnShelf } from '../../market/round';
import { countEvening } from './crowd';
import type { CardRule } from './rule';

const HELD = 0;

/** The counters that sell suppers (a tavern pours, and is not one). */
function counters(state: WorldState): Building[] {
  return state.buildings.filter((b) => sellsTreats(state, b) && !hasTag(b, 'tavern'));
}

function stocked(state: WorldState, b: Building): boolean {
  return treatsOnShelf(state, b) && outletFood(state, b.id) > 0;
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
