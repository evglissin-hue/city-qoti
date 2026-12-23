// More than anybody ordered (a yield hook, systems/production/modifiers.ts): the nets come up half as full
// again while it is the river's turn, and the orchards give double in a season of windfalls.
import { undertakingById } from '@qoti/content';
import type { YieldModifier } from '../production/modifiers';
import { seasonTerm } from './api';

const FISH = undertakingById.get('rivers-turn')!.n.fish!;

export const glut: YieldModifier = (state, _b, _def, method) => {
  if (method.kind !== 'gather' || state.hand.season === null) return 1000;
  if (seasonTerm(state, 'good-fishing') && method.outputs.some(([g]) => g === 'fish'))
    return 1000 + 10 * FISH;
  if (seasonTerm(state, 'windfall') && method.outputs.some(([g]) => g === 'fruit')) return 2000;
  return 1000;
};
