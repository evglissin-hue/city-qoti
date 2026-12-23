// What the season's undertakings bend in the town's rules (systems/effects/sources.ts reads it).
import type { TownEffect } from '@qoti/content';
import type { WorldState } from '../../contracts';

const NONE: readonly TownEffect[] = [];

/** The effects in force from the season's undertakings. */
export function handEffects(_state: WorldState): readonly TownEffect[] {
  return NONE;
}
