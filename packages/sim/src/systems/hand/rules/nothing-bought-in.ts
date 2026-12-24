// Nothing Bought In: the carrier buys nothing for the town, and on the last evening it has so many days of
// nearly everything it uses put by, by the measure the Balances book keeps (all but one of the five shelves:
// a town that is growing never has its materials standing still). The neighbors pay more for all of it
// meanwhile, which is the trouble. The term lapses with the card, the morning the larder is down to a day,
// so nobody goes hungry for a principle.
import { content } from '@qoti/content';
import { CARRIER_HOUR, GOOD_FAMILIES } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { carrierBrought } from '../../carrier/api';
import { listJoin } from '../../chronicle/text';
import { familyCover, familyUse } from '../../market/balances';
import { larder } from '../../seasons/stores';
import type { CardRule } from './rule';

/** Days of the carrier's record the card looks back over. */
const LATELY = 6;

/** Days of eating in the larder, in hundredths (pantries and all). */
export function larderDays(state: WorldState): number {
  return Math.floor((larder(state) * 100) / Math.max(1, state.residents.length));
}

function broughtLately(state: WorldState): number {
  let n = 0;
  for (let g = 0; g < content.goods.length; g++) n += carrierBrought(state, g, LATELY);
  return n;
}

/** The families with less than so many days of them in store (one the town has no use for is never thin). */
function thin(state: WorldState, days: number): string[] {
  return GOOD_FAMILIES.filter((_, f) => familyUse(state, f) > 0 && familyCover(state, f) < days * 100);
}

export const nothingBoughtIn: CardRule = {
  ask(state, def) {
    // A town that buys nothing anyway undertakes nothing; one with a bare larder should not.
    if (broughtLately(state) < def.n.bought! || larderDays(state) < def.n.start!) return null;
    // Nor one that has as many shelves full already as the card would ask for.
    const full = GOOD_FAMILIES.length - thin(state, def.n.days!).length;
    return full < def.n.shelves! ? { target: def.n.shelves!, data: [] } : null;
  },
  hour(state, _ctx, u, def, hour) {
    // An hour before the cart comes, so that it comes with something on it.
    if (hour === CARRIER_HOUR - 1 && larderDays(state) < def.n.larder!) u.broken = true;
  },
  count: (state, u, def) => Math.min(u.target, GOOD_FAMILIES.length - thin(state, def.n.days!).length),
  words(state, _u, def) {
    const short = thin(state, def.n.days!);
    return [
      ['days', String(def.n.days)],
      ['thin', short.length > 0 ? listJoin(short) : 'none'],
    ];
  },
};

/** "two and a half": days in hundredths, to the nearest half, in words. */
export function daysText(hundredths: number): string {
  const halves = Math.round(hundredths / 50);
  const whole = Math.floor(halves / 2);
  const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const w = words[whole] ?? String(whole);
  if (halves % 2 === 0) return w;
  return whole === 0 ? 'half' : `${w} and a half`;
}
