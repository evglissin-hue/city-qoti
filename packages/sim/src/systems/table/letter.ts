// The letter that comes with the first card (docs/spec/23-two-at-the-table.md, How they arrive): from
// whoever in town thinks best of the two of you, once in a valley's life, and never a popup. Only a valley
// that has been getting on without one is written to: where the surveyor shows somebody round, the card has
// lain on the table since the first morning and needs no introduction.
import { cardLetter } from '@qoti/content';
import type { TickCtx, WorldState } from '../../contracts';
import { residentName } from '../../view/hamlet';
import { soloValley } from '../guide/tasks';
import { guiding } from './index';
import { otherHand } from './standIn';
import { fillAsk } from './words';

export function introduce(state: WorldState, ctx: TickCtx): void {
  if (guiding(state)) return;
  const who = otherHand(state);
  const text = soloValley(state) ? cardLetter.solo : cardLetter.pair;
  ctx.events.push({
    e: 'notify',
    kind: 'letter',
    text: fillAsk(text, [['name', who ? residentName(who) : cardLetter.nobody]]),
  });
}
