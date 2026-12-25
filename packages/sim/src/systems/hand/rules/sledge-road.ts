// The Sledge Road: the pass stays open while somebody is using it, and somebody has to: how much of
// anything went down it, against what the road was taking before the snow.
import { CARRIER_HOUR } from '../../../constants';
import type { WorldState } from '../../../contracts';
import type { CardRule } from './rule';

/** A load is asked for in fives. */
const FIVES = 5;
/** Days of the season the cart still goes, whenever the card is laid. */
const DAYS = 5;

function units(row: readonly number[] | undefined): number {
  let n = 0;
  for (const x of row ?? []) n += x;
  return n;
}

/** What went down the road on a day of the last few. */
function aDay(state: WorldState): number {
  const rows = state.carrier.sold;
  let n = 0;
  for (const row of rows) n += units(row);
  return n / Math.max(1, rows.length);
}

export const sledgeRoad: CardRule = {
  ask(state, def) {
    const more = Math.max(def.n.least!, (aDay(state) * DAYS * def.n.percent!) / 100);
    return { target: Math.ceil(more / FIVES) * FIVES, data: [] };
  },
  hour(state, _ctx, u, _def, hour) {
    if (hour === CARRIER_HOUR) u.value += units(state.carrier.sold[state.carrier.sold.length - 1]);
  },
};
