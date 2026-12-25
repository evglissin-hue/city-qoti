// The card's line about a petition waiting to be heard (docs/spec/23-two-at-the-table.md, 5): on the days
// the hall is open, and heavier on the last of them. It wants both of you, so it steps back when the one
// thing left to do is somebody else's: a hand already down, and the other seat away.
import { MEETING, meetingWords, petitionById } from '@qoti/content';
import type { Ask, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { dayIndex, hourOf } from '../../economy/time';
import { soloValley } from '../../guide/tasks';
import { isOpen } from '../../meeting/rules';
import { fillWords } from '../../meeting/words';
import { type AskSource, subjectOf } from '../source';

/** What it weighs: on the morning of its first day, while it is heard, and on its last day. */
const WEIGHT = { today: 58, open: 66, last: 82 } as const;

/** Whether somebody here can still do something about it. */
function wants(state: WorldState): boolean {
  const m = state.meeting.now!;
  const here = state.seats.filter((s) => state.time.connected.includes(s.seat));
  return here.length === state.seats.length || here.some((s) => !m.hands.some(([seat]) => seat === s.seat));
}

function askOf(state: WorldState): Ask {
  const m = state.meeting.now!;
  const w = meetingWords.ask;
  const day = dayIndex(state.tick);
  const when = day >= m.closes ? 'last' : isOpen(state) ? 'open' : 'today';
  const closes = soloValley(state) ? w.solo : w.pair;
  const title = fillWords(petitionById.get(m.petition)?.title ?? '', m.words);
  return {
    key: `meeting:${m.petition}`,
    lane: 'both',
    weight: WEIGHT[when],
    text: fillWords(w[when][roll(state, 'meeting-ask', w[when].length, day)]!, [['title', title]]),
    closes: closes[roll(state, 'meeting-closes', closes.length, day)]!,
    ref: { kind: 'panel', panel: 'meeting' },
  };
}

export const meetingAsks: AskSource = {
  id: 'meeting',
  asks(state) {
    const m = state.meeting.now;
    if (!m) return [];
    // Dealt at six, heard from two: on its first day it is on the card from the morning.
    const today = dayIndex(state.tick) === m.opens && hourOf(state.tick) < MEETING.openHour;
    return (today || isOpen(state)) && wants(state) ? [askOf(state)] : [];
  },
  look(state, key) {
    const petition = subjectOf(key);
    const row = state.meeting.settled.find((s) => s.petition === petition);
    if (row) return { standing: 'done', by: row.seats };
    if (state.meeting.now?.petition !== petition) return { standing: 'gone' };
    return { standing: wants(state) ? 'open' : 'gone' };
  },
};
