// The marks system (P12E): hourly, a few minutes past the hour, and only once a trouble has cost the
// valley something (an empty `state.marks` returns at once, so a valley never troubled runs nothing).
// It settles which piece stands for each mark (a piece taken up or moved by any road), says on the
// morning of an anniversary that it is the day, judges the evening after 21:00's tally, and sends
// `marks.updated` when what the lenses read has moved (a place renamed or gone, the next day turned).
import { TICKS_PER_HOUR } from '../../constants';
import type { System } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { hourOf } from '../economy/time';
import { ANNIVERSARY_JUDGE_HOUR, ANNIVERSARY_MORNING_HOUR } from './api';
import { anniversaryMorning, judgeAnniversaries, marksIfMoved, settleMemorials } from './write';

/** Ticks past the hour it runs: after the evening's close at 21:00 (gaps, order 79) has run. */
export const MARKS_OFFSET = 10;

export const marks: System = {
  id: 'marks',
  order: 61,
  every: TICKS_PER_HOUR,
  offset: MARKS_OFFSET,
  tick(state, ctx) {
    if (!isStandard(state) || state.marks.length === 0) return;
    settleMemorials(state);
    const h = hourOf(state.tick);
    if (h === ANNIVERSARY_MORNING_HOUR) anniversaryMorning(state, ctx);
    if (h === ANNIVERSARY_JUDGE_HOUR) judgeAnniversaries(state, ctx);
    marksIfMoved(state, ctx);
  },
};
