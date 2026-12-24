// The card's line about something that takes two whose moment has come (docs/spec/23-two-at-the-table.md, 8):
// what is lying there, and that it takes the both of you (or one of you and somebody who would lend a hand).
// It keeps, so it does not press: it lies while there is nothing better for two to do, and steps back when a
// partner is away, unless the valley has only ever had one founder.
import { DUETS, duetById } from '@qoti/content';
import type { Ask, DuetReady, WorldState } from '../../../contracts';
import { dayIndex } from '../../economy/time';
import { actById } from '../../duets/acts';
import { doneRow } from '../../duets/act';
import { lineOf, waitingWords } from '../../duets/words';
import { soloValley } from '../../guide/tasks';
import { type AskSource, subjectOf } from '../source';
import { alone } from '../standIn';

/** What it weighs: a moment that passes by itself more, and one that has waited a day a little less. */
const WEIGHT = { passing: 72, fresh: 64, waiting: 52 } as const;

function weightOf(state: WorldState, [act, day]: DuetReady): number {
  if (actById.get(act)?.passing) return WEIGHT.passing;
  return dayIndex(state.tick) <= day + 1 ? WEIGHT.fresh : WEIGHT.waiting;
}

function askOf(state: WorldState, row: DuetReady): Ask | null {
  const def = duetById.get(row[0]);
  if (!def) return null;
  const day = dayIndex(state.tick);
  const words = waitingWords(state, row);
  return {
    key: `duets:${def.id}`,
    lane: 'both',
    weight: weightOf(state, row),
    text: lineOf(state, def, def.ask, 'ask', day, words),
    closes: lineOf(state, def, soloValley(state) ? def.closes.solo : def.closes.pair, 'closes', day, words),
    ref: { kind: 'panel', panel: 'duet', page: def.id },
    about: 'together',
  };
}

export const duetAsks: AskSource = {
  id: 'duets',
  rest: DUETS.askRest,
  asks(state) {
    // With one of the two away it can wait: the line is for both of them.
    if (alone(state) && !soloValley(state)) return [];
    return state.duets.ready.flatMap((r) => askOf(state, r) ?? []);
  },
  look(state, key) {
    const act = subjectOf(key);
    const done = doneRow(state, act);
    if (done) return { standing: 'done', by: done.seats };
    return { standing: state.duets.ready.some((r) => r[0] === act) ? 'open' : 'gone' };
  },
};
