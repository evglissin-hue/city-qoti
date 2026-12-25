// Where town effects come from: one line a source, in alphabetical order. Each answers what it has in
// force now, from the saved state alone, and an empty list as soon as it can tell there is nothing.
import type { TownEffect } from '@qoti/content';
import type { WorldState } from '../../contracts';
import { handEffects } from '../hand/effects';
import { meetingEffects } from '../meeting/effects';
import { wildsEffects } from '../wilds/effects';

export interface EffectSource {
  id: string;
  effects(state: WorldState): readonly TownEffect[];
}

// prettier-ignore
export const sources: readonly EffectSource[] = [
  { id: 'hand', effects: handEffects },
  { id: 'meeting', effects: meetingEffects },
  { id: 'wilds', effects: wildsEffects },
];
