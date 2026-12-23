// The card's lines about what the river, the wood and the hill have foretold.
import type { AskSource } from '../source';

export const wildsAsks: AskSource = {
  id: 'wilds',
  asks: () => [],
  look: () => ({ standing: 'gone' }),
};
