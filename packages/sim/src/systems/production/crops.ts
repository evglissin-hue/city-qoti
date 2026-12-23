// How fast every crop comes on, as the town's rules bend it (the 'crops' effect), and what a workday
// makes in every workshop ('making'). Gardens, orchards, hives and workshops take theirs through the
// yield hook (./modifiers). A grain farm cannot: its crew tends every tile it owns already, so a hand
// that works a tenth faster ripens nothing sooner. Its fields take it where the crop grows, a tile at
// a time (fields.ts).
import type { WorldState } from '../../contracts';
import { bendSmall, townEffect } from '../effects/api';
import { isCropMethod } from '../nature/effects';
import type { YieldModifier } from './modifiers';

/** Yield hook: vegetables, fruit and honey. */
export const cropPace: YieldModifier = (state, _b, _def, method) =>
  method.kind === 'gather' && isCropMethod(method) ? 1000 + 10 * townEffect(state, 'crops') : 1000;

/** What a field tile grows on one growing step, of `growth`: the odd point falls on some tiles and steps. */
export function grows(state: WorldState, growth: number, tile: number, step: number): number {
  return bendSmall(state, 'crops', growth, tile, step);
}

/** Yield hook: everything made of something else. */
export const workshopPace: YieldModifier = (state, _b, _def, method) =>
  method.kind === 'craft' ? 1000 + 10 * townEffect(state, 'making') : 1000;
