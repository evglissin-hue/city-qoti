// The card on the table (docs/spec/23-two-at-the-table.md, 1): not tonight.
import { TABLE_LANES } from '../constants';
import { isStandard } from '../state/hamlet';
import { putLineAway } from '../systems/table/deal';
import { openLine } from '../systems/table/lines';
import type { HandlerFor } from './util';

export const setAside: HandlerFor<'table.setAside'> = {
  type: 'table.setAside',
  validate(state, _seat, cmd) {
    if (!isStandard(state)) return 'NOT_ALLOWED';
    if (!TABLE_LANES.includes(cmd.lane) || (cmd.key !== undefined && typeof cmd.key !== 'string'))
      return 'INVALID';
    // Stamped, gone, or put away by the other hand a moment before.
    return openLine(state, cmd.lane, cmd.key) ? null : 'NOT_FOUND';
  },
  apply(state, _seat, cmd, ctx) {
    putLineAway(state, ctx, cmd.lane, cmd.key);
  },
};
