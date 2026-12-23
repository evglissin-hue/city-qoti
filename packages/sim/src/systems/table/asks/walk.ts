// The card's lines about what was noticed on the evening walk.
import type { AskSource } from '../source';

export const walkAsks: AskSource = {
  id: 'walk',
  asks: () => [],
  look: () => ({ standing: 'gone' }),
};
