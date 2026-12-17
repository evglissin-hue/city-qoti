// Turn-out days (P12D; docs/build/cycle-p12-one-valley.md). turnOut.call sets the town's hands
// against a forecast flood, early frost or raid: either seat, either lens, once a season. The rules
// and the day's work are in systems/projects/turnout.ts.
import { TURN_OUT_KINDS } from '../constants';
import { callTurnOut, turnOutBlocked } from '../systems/projects/turnout';
import type { HandlerFor } from './util';

export const call: HandlerFor<'turnOut.call'> = {
  type: 'turnOut.call',
  validate(state, _seat, cmd) {
    if (!(TURN_OUT_KINDS as readonly string[]).includes(cmd.kind)) return 'INVALID';
    return turnOutBlocked(state, cmd.kind);
  },
  apply(state, seat, cmd, ctx) {
    callTurnOut(state, ctx, seat, cmd.kind);
  },
};
