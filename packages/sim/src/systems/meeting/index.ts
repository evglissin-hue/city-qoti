// The town meeting's clock (docs/spec/23-two-at-the-table.md, 5). On the hour, from the day the meeting
// opens (`table.opened`): the season's petition goes up in the morning of its first day, the hall opens at
// two on the third, and what nobody settled by the end of the fifth is taken in. Between those it looks at
// the clock and goes back to sleep.
import { MEETING, meetingWords } from '@qoti/content';
import type { System } from '../../contracts';
import { TICKS_PER_HOUR } from '../../constants';
import { dayIndex, hourOf } from '../economy/time';
import { hasOpened } from '../table/features';
import { choosePetition } from './choose';
import { changed, dealHands, post, putOff, sayOf } from './course';
import { benchOfTheSeason } from './benches';
import { dayOfSeason, hasMet } from './rules';
import { readTown } from './town';

/** Papers go up from this hour, when there is somebody about to see it done. */
const MORNING = 6;

export const meeting: System = {
  id: 'meeting',
  order: 104,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick(state, ctx) {
    const m = state.meeting.now;
    const day = dayIndex(state.tick);
    const hour = hourOf(state.tick);
    if (hour === MEETING.bench.hour) benchOfTheSeason(state, ctx, day);
    if (m) {
      if (day > m.closes) return putOff(state, ctx, m);
      if (day === m.opens && hour === MEETING.openHour) {
        ctx.events.push({ e: 'notify', kind: 'meeting', text: sayOf(state, m, meetingWords.open, 'open') });
        dealHands(state, m);
        return changed(state, ctx);
      }
      if (dealHands(state, m)) changed(state, ctx);
      return;
    }
    if (hour < MORNING || dayOfSeason(day) > MEETING.postLatest) return;
    if (!hasOpened(state, 'meeting') || hasMet(state, day)) return;
    const t = readTown(state);
    const choice = choosePetition(t);
    if (choice) post(state, ctx, t, choice);
  },
};
