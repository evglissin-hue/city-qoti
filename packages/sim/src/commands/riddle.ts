// The season's riddle (docs/spec/23-two-at-the-table.md, 4): a clue picked up, somebody asked, the choice made.
import type { HandlerFor } from './util';

export const find: HandlerFor<'riddle.find'> = {
  type: 'riddle.find',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const name: HandlerFor<'riddle.name'> = {
  type: 'riddle.name',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const settle: HandlerFor<'riddle.settle'> = {
  type: 'riddle.settle',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};
