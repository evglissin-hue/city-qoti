// What the season's undertakings bend in the town's rules (systems/effects/sources.ts reads it): the list
// the season keeps, which is a new one whenever it changes and the same one while it does not.
import type { TownEffect } from '@qoti/content';
import type { WorldState } from '../../contracts';

const NONE: readonly TownEffect[] = [];

/** The effects in force from the season's undertakings. */
export function handEffects(state: WorldState): readonly TownEffect[] {
  return state.hand.season?.force ?? NONE;
}
