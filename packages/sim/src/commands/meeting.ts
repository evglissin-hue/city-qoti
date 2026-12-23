// The town meeting (docs/spec/23-two-at-the-table.md, 5): a hand on a side; two hands on one side seal it.
import type { HandlerFor } from './util';

export const hand: HandlerFor<'meeting.hand'> = {
  type: 'meeting.hand',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};
