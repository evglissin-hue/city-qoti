// The hands of every act, by the sim's own ids: one line each, sorted.
import { frameHands } from './frame';
import { lampsHands } from './lamps';
import type { HandsMaker } from './types';

// prettier-ignore
export const HANDS: Readonly<Record<string, HandsMaker>> = {
  frame: frameHands,
  lamps: lampsHands,
};
