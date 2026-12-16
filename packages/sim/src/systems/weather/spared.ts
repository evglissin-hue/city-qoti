// What a flood spares (P12.0's hook; docs/build/cycle-p12-one-valley.md). The flood asks each
// building standing on the floodplain whether something keeps the water off it, one reason at a time
// in the order below, and the first yes is the reason given. A spared building loses nothing: no
// condition, no goods, and it does not stand in water.
//
// One line per reason. P12D answers `sandbags` (a turn-out's hands), P12F answers `shelter` (the
// bank's reeds, ponds, hedges and trees).
import type { Building, SparedBy, WeatherEvent, WorldState } from '../../contracts';
import { sandbagged } from '../projects/turnout';
import { sheltered } from './shelter';

export type SparedAsk = (state: WorldState, b: Building, v: WeatherEvent) => boolean;

// prettier-ignore
export const SPARED_ASKS: readonly (readonly [SparedBy, SparedAsk])[] = [
  ['sandbags', sandbagged],
  ['shelter', sheltered],
];

/** Why this flood leaves the building alone, or null when it does not. */
export function sparedBy(state: WorldState, b: Building, v: WeatherEvent): SparedBy | null {
  for (const [by, ask] of SPARED_ASKS) if (ask(state, b, v)) return by;
  return null;
}
