// The letter that comes with the first of it (docs/spec/23-two-at-the-table.md, How they arrive): from the
// oldest person in town, who has seen it before somewhere, and never a popup.
import { wildLetter } from '@qoti/content';
import type { Resident, TickCtx, WorldState } from '../../contracts';
import { residentName } from '../../view/hamlet';
import { soloValley } from '../guide/tasks';
import { fillWords } from '../meeting/words';

/** An elder with the most hearts for the town; with no elders, whoever has been here longest. */
function oldest(state: WorldState): Resident | undefined {
  let best: Resident | undefined;
  for (const r of state.residents) {
    if (r.stage === 'child') continue;
    if (!best || rank(r) > rank(best)) best = r;
  }
  return best;
}

function rank(r: Resident): number {
  return (r.stage === 'elder' ? 1_000_000 : 0) + r.bond;
}

export function introduce(state: WorldState, ctx: TickCtx): void {
  const who = oldest(state);
  ctx.events.push({
    e: 'notify',
    kind: 'letter',
    text: fillWords(soloValley(state) ? wildLetter.solo : wildLetter.pair, [
      ['name', who ? residentName(who) : wildLetter.nobody],
    ]),
  });
}
