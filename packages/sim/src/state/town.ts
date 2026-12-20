// The state slices of the Town (save version 14; src/contracts/town.ts). A fresh valley, sandbox or
// standard, is in the Old Age from founding, with no districts, no trade contracts and no guests.
import type { WorldState } from '../contracts';

/** The I4 slices of a fresh WorldState. */
export function emptyTownSlices(): Pick<WorldState, 'era' | 'districts' | 'agreements' | 'tourism'> {
  return {
    era: { now: 'old', since: 0 },
    districts: { list: [] },
    agreements: { list: [], next: 1, kept: 0, short: 0 },
    tourism: { guests: [], next: 1, season: { guests: 0, pennies: 0 } },
  };
}
