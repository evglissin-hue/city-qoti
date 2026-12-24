// The acts as the screen has them, by the sim's own ids: one line each, sorted (systems/duets/acts).
import { bells } from './bells';
import { bridge } from './bridge';
import { frame } from './frame';
import { lamps } from './lamps';
import { oak } from './oak';
import type { Act } from './scene';

// prettier-ignore
export const ACTS: Readonly<Record<string, Act>> = {
  bells: bells as Act,
  bridge: bridge as Act,
  frame: frame as Act,
  lamps: lamps as Act,
  oak: oak as Act,
};
