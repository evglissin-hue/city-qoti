// The season's riddle (docs/spec/23-two-at-the-table.md, 4): a clue picked up, a face crossed out in pencil,
// somebody asked, the choice made.
import { dayIndex } from '../systems/economy/time';
import { isDealt, layAnswer, nameThem, ownHalf } from '../systems/riddle/course';
import { emitRiddle } from '../systems/riddle/errand';
import type { HandlerFor } from './util';

export const find: HandlerFor<'riddle.find'> = {
  type: 'riddle.find',
  validate(state, seat, cmd) {
    const now = state.riddle.now;
    if (!now || now.opened < 0) return 'NOT_FOUND';
    const clue = now.clues.find((c) => c.id === cmd.clue);
    if (!clue || !isDealt(clue, dayIndex(state.tick))) return 'NOT_FOUND';
    if (clue.found) return 'CHANGED';
    return ownHalf(now, seat).includes(clue.half) ? null : 'NOT_ALLOWED';
  },
  apply(state, seat, cmd, ctx) {
    const clue = state.riddle.now!.clues.find((c) => c.id === cmd.clue)!;
    clue.found = { seat, tick: state.tick };
    emitRiddle(state, ctx);
  },
};

export const cross: HandlerFor<'riddle.cross'> = {
  type: 'riddle.cross',
  validate(state, _seat, cmd) {
    const now = state.riddle.now;
    if (!now || now.opened < 0) return 'NOT_FOUND';
    if (typeof cmd.on !== 'boolean') return 'INVALID';
    return now.suspects.includes(cmd.who) ? null : 'NOT_FOUND';
  },
  apply(state, seat, cmd, ctx) {
    const now = state.riddle.now!;
    now.crossed = now.crossed.filter(([s, who]) => s !== seat || who !== cmd.who);
    if (cmd.on) now.crossed.push([seat, cmd.who]);
    now.crossed.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    emitRiddle(state, ctx);
  },
};

export const name: HandlerFor<'riddle.name'> = {
  type: 'riddle.name',
  validate(state, _seat, cmd) {
    const now = state.riddle.now;
    if (!now || now.opened < 0) return 'NOT_FOUND';
    if (now.stage !== 'open') return 'CHANGED';
    if (!now.suspects.includes(cmd.who)) return 'NOT_FOUND';
    if (now.asked.some((a) => a.who === cmd.who)) return 'CHANGED';
    // Once a day, for the pair of you.
    return now.asked.some((a) => a.day === dayIndex(state.tick)) ? 'NOT_YET' : null;
  },
  apply(state, seat, cmd, ctx) {
    nameThem(state, ctx, seat, cmd.who);
  },
};

export const settle: HandlerFor<'riddle.settle'> = {
  type: 'riddle.settle',
  validate(state, _seat, cmd) {
    if (cmd.answer !== null && cmd.answer !== 'tell' && cmd.answer !== 'keep') return 'INVALID';
    return state.riddle.now?.stage === 'named' ? null : 'NOT_YET';
  },
  apply(state, seat, cmd, ctx) {
    layAnswer(state, ctx, seat, cmd.answer);
  },
};
