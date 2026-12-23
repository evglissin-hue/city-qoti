// The card on the table (docs/spec/23-two-at-the-table.md, 1): not tonight.
import type { HandlerFor } from './util';

export const setAside: HandlerFor<'table.setAside'> = {
  type: 'table.setAside',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};
