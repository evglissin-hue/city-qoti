// What what the valley's turn left behind bend in the town's rules (systems/effects/sources.ts reads it).
import type { TownEffect } from '@qoti/content';
import type { WorldState } from '../../contracts';

const NONE: readonly TownEffect[] = [];

/** The effects in force from what the valley's turn left behind. */
export function wildsEffects(_state: WorldState): readonly TownEffect[] {
  return NONE;
}
