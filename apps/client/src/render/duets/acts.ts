// The acts as the screen has them, by the sim's own ids: one line each, sorted (systems/duets/acts).
import { frame } from './frame';
import { lamps } from './lamps';
import type { Act } from './scene';

// prettier-ignore
export const ACTS: Readonly<Record<string, Act>> = {
  frame: frame as Act,
  lamps: lamps as Act,
};
