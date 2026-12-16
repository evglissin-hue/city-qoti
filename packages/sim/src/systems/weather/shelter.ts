// The bank's shelter (P12F: water meadows; docs/build/cycle-p12-one-valley.md). P12.0 declares the
// answer the flood asks for; until P12F counts the reeds, ponds, hedges and trees, no bank shelters.
import type { Building, WeatherEvent, WorldState } from '../../contracts';

/** True when the floodplain about the building is sheltered enough for the flood to spare it. */
export function sheltered(_state: WorldState, _b: Building, _v: WeatherEvent): boolean {
  return false;
}
