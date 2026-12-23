// Things that take two (docs/spec/23-two-at-the-table.md, 8): a hand on a rope, the other hand, what a hand did on the beat, letting go.
import type { HandlerFor } from './util';

export const act: HandlerFor<'duet.act'> = {
  type: 'duet.act',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const begin: HandlerFor<'duet.begin'> = {
  type: 'duet.begin',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const join: HandlerFor<'duet.join'> = {
  type: 'duet.join',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const stop: HandlerFor<'duet.stop'> = {
  type: 'duet.stop',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};
