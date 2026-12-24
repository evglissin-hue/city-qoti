// The valley takes a turn (docs/spec/23-two-at-the-table.md, 7). On the hour: a regard is made up when a
// month turns; on the second morning of autumn each of the three says what it means to do, and every
// morning after that looks at it again; in the night before the fourth day of winter they do it, one after
// another; that morning it is written down; and at the thaw it is history. The rest of the year it looks at
// the clock and goes back to sleep. (Deeds are counted where they are done: ./deeds.ts.)
import { WILDS } from '@qoti/content';
import { TICKS_PER_HOUR } from '../../constants';
import type { System } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { seasonAt } from '../../state/seasons';
import { rankAtLeast } from '../../state/village';
import { dayIndex, hourOf } from '../economy/time';
import { foretell, lookAgain } from './foretell';
import { introduce } from './letter';
import { melt, morningAfter, moveAt, thaw, wildsChanged } from './night';
import { turnOfMonth } from './regard';

/** The hour the town finds what was done. */
const MORNING = 7;

export const wilds: System = {
  id: 'wilds',
  order: 13,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    const hour = hourOf(state.tick);
    const w = state.wilds;
    if (hour === 0) {
      const { season, day } = seasonAt(state.tick);
      const month = dayIndex(state.tick) % WILDS.monthDays === 0;
      if (month) turnOfMonth(state);
      if (season === 0 && day === 1) thaw(state);
      if (season === 0 && day === WILDS.meltDay) melt(state, ctx);
      if (month) wildsChanged(state, ctx);
    }
    if (hour === WILDS.toldHour) {
      const { season, day } = seasonAt(state.tick);
      if (season === 2 && day === WILDS.toldDay && w.moves.length === 0 && rankAtLeast(state, 'village')) {
        foretell(state);
        if (w.past.length === 0 && w.moves.length > 0) introduce(state, ctx);
        wildsChanged(state, ctx);
        return;
      }
      if (w.moves.length > 0 && lookAgain(state)) wildsChanged(state, ctx);
    }
    if (w.moves.length === 0) return;
    moveAt(state, ctx, hour);
    if (hour === MORNING) morningAfter(state, ctx);
  },
};
