// What each act has on the screen besides the valley, by the sim's own ids: one line each, sorted.
import { BellsUi } from './Bells';
import { BridgeUi } from './Bridge';
import { FrameUi } from './Frame';
import { LampsUi } from './Lamps';
import { OakUi } from './Oak';
import type { ActUi } from './types';

// prettier-ignore
export const ACT_UI: Readonly<Record<string, ActUi>> = {
  bells: BellsUi,
  bridge: BridgeUi,
  frame: FrameUi,
  lamps: LampsUi,
  oak: OakUi,
};
