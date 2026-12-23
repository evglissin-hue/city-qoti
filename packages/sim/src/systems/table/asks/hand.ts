// The card's lines about the draft on the table and the season's undertakings.
import type { AskSource } from '../source';

export const handAsks: AskSource = {
  id: 'hand',
  asks: () => [],
  look: () => ({ standing: 'gone' }),
};
