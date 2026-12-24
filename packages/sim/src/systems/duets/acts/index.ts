// The acts, one line each in alphabetical order by id.
import type { DuetAct } from '../act';
import { bells } from './bells';
import { bridge } from './bridge';
import { frame } from './frame';
import { lamps } from './lamps';
import { oak } from './oak';

// prettier-ignore
export const acts: readonly DuetAct[] = [
  bells,
  bridge,
  frame,
  lamps,
  oak,
];

export const actById: ReadonlyMap<string, DuetAct> = new Map(acts.map((a) => [a.id, a]));
