// The letter that comes with a seat's first card. The sim writes it once in a valley's life, from whoever
// thinks best of the two of you, and only to whoever is there that morning; a seat that was away gets the
// same letter from the Town Hall the first time it finds a card on the table. It lies with the post.
import { cardLetter } from '@qoti/content';
import type { Session } from '../../app/session';
import { signedLetter } from '../letters';

const KEY = 'qoti.table.introduced.';

const storeKey = (s: Session) => `${KEY}${s.target.valleyId}.${s.seat}`;

/** Whether this seat has had its letter, by this browser's memory of the valley. */
function introduced(session: Session): boolean {
  try {
    return localStorage.getItem(storeKey(session)) !== null;
  } catch {
    // Without storage the letter would come with every visit: better not at all.
    return true;
  }
}

/**
 * Called after each update with the notices it brought: lays the letter on the table with the first card
 * this seat sees. Returns the notices that are left for the feed.
 */
export function introduceCard<N extends { kind: string; text: string }>(
  session: Session,
  notices: readonly N[],
): N[] {
  const m = session.mirror;
  const rest: N[] = [];
  const letters = [];
  for (const n of notices) {
    const letter = n.kind === 'letter' ? signedLetter(n.text, m.tick.value, m.residents.values()) : null;
    if (letter) letters.push(letter);
    else rest.push(n);
  }
  if ((m.table.value?.day ?? -1) >= 0 && !introduced(session)) {
    if (letters.length === 0) {
      const words = session.target.mode === 'solo' ? cardLetter.solo : cardLetter.pair;
      const letter = signedLetter(
        words.replace('{name}', cardLetter.nobody),
        m.tick.value,
        m.residents.values(),
      );
      if (letter) letters.push(letter);
    }
    try {
      localStorage.setItem(storeKey(session), '1');
    } catch {
      // Unreachable: a browser without storage counts as introduced.
    }
  }
  if (letters.length > 0) session.ui.postLetters.value = [...session.ui.postLetters.value, ...letters];
  return rest;
}
