// The hand of undertakings (docs/spec/23-two-at-the-table.md, 6): keep a card and pass the rest, lay one down.
import type { HandlerFor } from './util';

export const keep: HandlerFor<'hand.keep'> = {
  type: 'hand.keep',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const lay: HandlerFor<'hand.lay'> = {
  type: 'hand.lay',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};
