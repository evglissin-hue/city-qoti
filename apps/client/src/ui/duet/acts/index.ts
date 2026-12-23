// What each act has on the screen besides the valley, by the sim's own ids: one line each, sorted.
import { FrameUi } from './Frame';
import { LampsUi } from './Lamps';
import type { ActUi } from './types';

// prettier-ignore
export const ACT_UI: Readonly<Record<string, ActUi>> = {
  frame: FrameUi,
  lamps: LampsUi,
};
