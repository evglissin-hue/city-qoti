// The Last of the Apples: the orchards give double, and what is still lying about at midnight goes over.
// The count is what the wasps have had.
import { content } from '@qoti/content';
import type { WorldState } from '../../../contracts';
import { methodOf } from '../../../state/zones';
import { availableInTown, takeFromTown } from '../../festivals/api';
import type { CardRule } from './rule';

const FRUIT = content.goodIndex.get('fruit')!;
/** Nights of it, whenever the card is laid: the fruit of the last day is eaten at the festival. */
const NIGHTS = 5;
/** What one orchard hand picks in a day, reckoned low (the count is only for how much there is to lose). */
const PICKED = 5;

/** Hands in the orchards. */
function pickers(state: WorldState): number {
  let n = 0;
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !b.rt) continue;
    if (methodOf(b)?.outputs.some(([g]) => g === 'fruit')) n += b.rt.workers.length;
  }
  return n;
}

/** What would go to the wasps if nobody did anything about it. */
function atRisk(state: WorldState, waste: number): number {
  const picked = 2 * PICKED * pickers(state);
  let heap = availableInTown(state, FRUIT);
  let lost = 0;
  for (let night = 0; night < NIGHTS; night++) {
    heap += Math.floor(picked / 2);
    const gone = Math.floor((heap * waste) / 100);
    lost += gone;
    heap -= gone;
  }
  return lost;
}

export const lastApples: CardRule = {
  ask(state, def) {
    if (pickers(state) === 0) return null;
    const lost = atRisk(state, def.n.waste!);
    return lost < def.n.enough! ? null : { target: Math.round((lost * def.n.percent!) / 100), data: [] };
  },
  hour(state, _ctx, u, def, hour) {
    if (hour !== 0) return;
    const gone = takeFromTown(state, FRUIT, Math.floor((availableInTown(state, FRUIT) * def.n.waste!) / 100));
    u.value += gone;
    state.economy.today.consumed[FRUIT]! += gone;
    state.economy.season.consumed[FRUIT]! += gone;
  },
};
