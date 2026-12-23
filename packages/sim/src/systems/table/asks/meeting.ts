// The card's lines about a petition waiting to be heard.
import type { AskSource } from '../source';

export const meetingAsks: AskSource = {
  id: 'meeting',
  asks: () => [],
  look: () => ({ standing: 'gone' }),
};
