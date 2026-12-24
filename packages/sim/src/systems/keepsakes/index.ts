// Places that remember (docs/spec/23-two-at-the-table.md, 2). Every hour, in the tick of the place pass
// and after it: a memory whose spot is held by something else moves there, one whose spot is held by
// nothing waits, what the hour brought is written down (`happenings.ts`), of an evening a regular tells
// one, and at 06:00 what waited long enough is forgotten.
// What a command moves is settled in its own turn (`keepsakesAfter`), so it shows while the clock stands.
import { KEEPSAKES } from '@qoti/content';
import { DAYS_PER_YEAR, TICKS_PER_HOUR } from '../../constants';
import type { System, TickCtx, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { placesView } from '../../view/places';
import { hourOf } from '../economy/time';
import { PATTERNS_OFFSET } from '../hearth/patterns';
import { dayIndex } from '../residents/time';
import { rememberTheHour } from './happenings';
import { tellMemories, tidyRegulars } from './regulars';
import { forgetOrphans, settleMemories } from './spots';

export const keepsakes: System = {
  id: 'keepsakes',
  order: 102,
  every: TICKS_PER_HOUR,
  offset: PATTERNS_OFFSET,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    const moved = settleMemories(state);
    if (hourOf(state.tick) === KEEPSAKES.goneHour) {
      forgetOrphans(state);
      tidyRegulars(state, dayIndex(state.tick) % DAYS_PER_YEAR === 0);
    }
    rememberTheHour(state, ctx);
    tellMemories(state, ctx);
    if (moved) announce(state, ctx);
  },
};

/** A turn with commands in it was carried out (turn.ts): what they moved, moved away or put back. */
export function keepsakesAfter(state: WorldState, ctx: TickCtx): void {
  if (isStandard(state) && settleMemories(state)) announce(state, ctx);
}

function announce(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'places.updated', p: placesView(state) });
}
