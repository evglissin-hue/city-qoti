// Things that take two (docs/spec/23-two-at-the-table.md, 8): a hand on it, the other hand, what a hand did
// on the beat, letting go. An act is judged in counts of its own (systems/duets/course.ts); a hand's word
// carries the count its own screen stood at, so nobody misses a beat to the length of a wire.
import { DUETS } from '@qoti/content';
import type { WorldState } from '../contracts';
import { isInt } from '../rules/geometry';
import { actById } from '../systems/duets/acts';
import { doneRow, isOpen } from '../systems/duets/act';
import { begin as takeHold, changed, join as takeOther, letGo } from '../systems/duets/course';
import { closing, handOf } from '../systems/duets/hands';
import { soloValley } from '../systems/guide/tasks';
import { otherHand } from '../systems/table/standIn';
import type { HandlerFor } from './util';

/** An act that waits for its other hand, and whether a seat is the one waiting. */
const waiting = (state: WorldState): boolean => state.duets.now !== null && state.duets.now.count < 0;

export const act: HandlerFor<'duet.act'> = {
  type: 'duet.act',
  validate(state, seat, cmd) {
    const d = state.duets.now;
    if (!isInt(cmd.n) || (cmd.at !== undefined && !isInt(cmd.at))) return 'INVALID';
    if (!d || d.count < 0) return 'NOT_FOUND';
    const hand = handOf(d, seat);
    if (hand === null) return 'NOT_ALLOWED';
    if (d.slack > 0 || closing(d)) return 'NOT_READY';
    return actById.get(d.act)!.may(state, d, hand, cmd.n) ? null : 'NOT_READY';
  },
  apply(state, seat, cmd, ctx) {
    const d = state.duets.now!;
    // What the player saw is what counts, as far back as the longest wire and never ahead of now.
    const at = Math.max(d.count - DUETS.lag, Math.min(d.count, cmd.at ?? d.count));
    actById.get(d.act)!.does(state, ctx, d, handOf(d, seat)!, cmd.n, at);
    changed(state, ctx);
  },
};

export const begin: HandlerFor<'duet.begin'> = {
  type: 'duet.begin',
  validate(state, seat, cmd) {
    if (typeof cmd.act !== 'string' || !actById.has(cmd.act)) return 'INVALID';
    if (cmd.helper !== undefined && typeof cmd.helper !== 'boolean') return 'INVALID';
    if (doneRow(state, cmd.act)) return 'ALREADY_SET';
    const d = state.duets.now;
    if (d && (d.act !== cmd.act || d.count >= 0)) return 'TOO_MANY';
    if (!state.duets.ready.some((r) => r[0] === cmd.act)) return 'NOT_FOUND';
    if (!isOpen(state, actById.get(cmd.act)!)) return 'NOT_YET';
    // Asking somebody to take the other end: the seat that waits may, and there has to be somebody.
    if (d && cmd.helper && handOf(d, seat) === null) return 'NOT_ALLOWED';
    if (d && !cmd.helper && handOf(d, seat) !== null) return 'ALREADY_SET';
    return (cmd.helper || soloValley(state)) && !otherHand(state) ? 'NOT_READY' : null;
  },
  apply(state, seat, cmd, ctx) {
    const d = state.duets.now;
    if (!d) return takeHold(state, ctx, cmd.act, seat, cmd.helper === true || soloValley(state));
    // Both of you reached for the first rope at once: the second of you has the other.
    if (handOf(d, seat) === null) return takeOther(state, ctx, d, seat);
    takeHold(state, ctx, cmd.act, seat, true);
  },
};

export const join: HandlerFor<'duet.join'> = {
  type: 'duet.join',
  validate(state, seat) {
    const d = state.duets.now;
    if (!d) return 'NOT_FOUND';
    if (handOf(d, seat) !== null) return 'ALREADY_SET';
    if (d.count >= 0 && closing(d)) return 'TOO_LATE';
    if (waiting(state) && !isOpen(state, actById.get(d.act)!)) return 'NOT_YET';
    return d.hands.some((h) => h === null || h === -1) ? null : 'TOO_MANY';
  },
  apply(state, seat, _cmd, ctx) {
    takeOther(state, ctx, state.duets.now!, seat);
  },
};

export const stop: HandlerFor<'duet.stop'> = {
  type: 'duet.stop',
  validate(state, seat) {
    const d = state.duets.now;
    return d && handOf(d, seat) !== null ? null : 'NOT_FOUND';
  },
  apply(state, seat, _cmd, ctx) {
    letGo(state, ctx, state.duets.now!, seat);
  },
};
