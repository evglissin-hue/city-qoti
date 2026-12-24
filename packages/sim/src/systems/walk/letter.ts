// The letter about the walk (docs/spec/23-two-at-the-table.md, How they arrive): at four in the afternoon of
// the first fair day with a card on the table and a street to walk down, once in a valley's life, and never
// to anybody who has been out already. Whoever writes it is who comes along the first time, if they can.
import { walkLetter } from '@qoti/content';
import type { TickCtx, WorldState } from '../../contracts';
import { residentName } from '../../view/hamlet';
import { soloValley } from '../guide/tasks';
import { guiding } from '../table';
import { fillAsk } from '../table/words';
import { companionFor } from './companion';
import { badNight } from './hours';
import { usualWay } from './way';

export function introduceWalk(state: WorldState, ctx: TickCtx): void {
  const w = state.walk;
  if (w.told >= 0 || guiding(state) || state.table.day < 0) return;
  if (w.walks > 0) {
    w.told = 0;
    return;
  }
  if (badNight(state) || !usualWay(state)) return;
  const who = companionFor(state);
  w.told = who?.id ?? 0;
  ctx.events.push({
    e: 'notify',
    kind: 'letter',
    text: fillAsk(soloValley(state) ? walkLetter.solo : walkLetter.pair, [
      ['name', who ? residentName(who) : walkLetter.nobody],
    ]),
  });
}
