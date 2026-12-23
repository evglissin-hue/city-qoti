// What the customs settled at the meeting bend in the town's rules (systems/effects/sources.ts reads it).
import type { TownEffect } from '@qoti/content';
import type { WorldState } from '../../contracts';

const NONE: readonly TownEffect[] = [];

/** The effects in force from the customs settled at the meeting. */
export function meetingEffects(_state: WorldState): readonly TownEffect[] {
  return NONE;
}
