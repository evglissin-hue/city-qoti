// The card's lines about the season's riddle.
import type { AskSource } from '../source';

export const riddleAsks: AskSource = {
  id: 'riddle',
  asks: () => [],
  look: () => ({ standing: 'gone' }),
};
