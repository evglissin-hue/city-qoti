// Nothing Bought In: the carrier buys nothing for the town (the term lapses with the card, the morning the
// larder is down to a day, so nobody goes hungry for a principle).
import { content } from '@qoti/content';
import { CARRIER_HOUR } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { carrierBrought } from '../../carrier/api';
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

export const nothingBoughtIn: CardRule = {
  ask(state, def) {
    // A town that buys nothing anyway undertakes nothing; one with a bare larder should not.
    if (broughtLately(state) < def.n.bought! || larderDays(state) < def.n.start!) return null;
    return { target: def.n.days!, data: [] };
  },
  hour(state, _ctx, u, def, hour) {
    if (u.broken) return;
    // An hour before the cart comes, so that it comes with something on it.
    if (hour === CARRIER_HOUR - 1 && larderDays(state) < def.n.larder!) u.broken = true;
    else if (hour === CARRIER_HOUR) u.value += 1;
  },
  words: (state) => [['larder', daysText(larderDays(state))]],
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
