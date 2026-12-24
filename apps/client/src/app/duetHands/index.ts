// The hands of every act, by the sim's own ids: one line each, sorted.
import { bellsHands } from './bells';
import { bridgeHands } from './bridge';
import { frameHands } from './frame';
import { lampsHands } from './lamps';
import { oakHands } from './oak';
import type { HandsMaker } from './types';

// prettier-ignore
export const HANDS: Readonly<Record<string, HandsMaker>> = {
  bells: bellsHands,
  bridge: bridgeHands,
  frame: frameHands,
  lamps: lampsHands,
  oak: oakHands,
};
