// The town meeting (docs/spec/23-two-at-the-table.md, 5): a hand on a side; two hands on one side seal it.
import { changed, dealHands, layHand, seal } from '../systems/meeting/course';
import { agreed, isOpen } from '../systems/meeting/rules';
import type { HandlerFor } from './util';

export const hand: HandlerFor<'meeting.hand'> = {
  type: 'meeting.hand',
  validate(state, _seat, cmd) {
    if (cmd.side !== 0 && cmd.side !== 1 && cmd.side !== null) return 'INVALID';
    return isOpen(state) ? null : 'NOT_YET';
  },
  apply(state, seat, cmd, ctx) {
    const m = state.meeting.now!;
    dealHands(state, m);
    layHand(m, seat, cmd.side);
    const side = agreed(state, m);
    if (side !== null) seal(state, ctx, m, side);
    else changed(state, ctx);
  },
};
