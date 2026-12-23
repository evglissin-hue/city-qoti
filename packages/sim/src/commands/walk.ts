// The evening walk (docs/spec/23-two-at-the-table.md, 3): laying the way, setting off, coming along, going home, noticing.
import type { HandlerFor } from './util';

export const join: HandlerFor<'walk.join'> = {
  type: 'walk.join',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const leave: HandlerFor<'walk.leave'> = {
  type: 'walk.leave',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const notice: HandlerFor<'walk.notice'> = {
  type: 'walk.notice',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const point: HandlerFor<'walk.point'> = {
  type: 'walk.point',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const setOff: HandlerFor<'walk.setOff'> = {
  type: 'walk.setOff',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const unpoint: HandlerFor<'walk.unpoint'> = {
  type: 'walk.unpoint',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};

export const usual: HandlerFor<'walk.usual'> = {
  type: 'walk.usual',
  validate: () => 'NOT_YET',
  apply() {
    // Nothing of it yet.
  },
};
