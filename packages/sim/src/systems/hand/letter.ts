// The letter that comes with a town's first hand of undertakings, from whoever would play the other side
// of it: one for a table with both chairs taken, one for a founder on their own.
import { handWords } from '@qoti/content';
import type { Draft, TickCtx, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { fillText } from '../../view/hamlet';
import { fullName } from './words';

export function introLetter(state: WorldState, ctx: TickCtx, d: Draft): void {
  const text = d.sits.includes(-1) ? handWords.introSolo : handWords.introPair;
  ctx.events.push({
    e: 'notify',
    kind: 'letter',
    text: fillText(text, [['helper', fullName(findById(state.residents, d.helper))]]),
  });
}
