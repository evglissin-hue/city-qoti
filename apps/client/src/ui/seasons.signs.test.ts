// P12C: every sign a raid can show has words in the Watch panel's list and the season card (both read
// `signWord`), the scout's two readings included.
import { SIGN_IDS } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { SIGN_WORD, signWord } from './seasons';

describe('sign words', () => {
  it('every sign id has its own words, without an em dash', () => {
    expect(SIGN_IDS).toContain('scout');
    expect(SIGN_IDS).toContain('scout-seen');
    for (const id of SIGN_IDS) {
      expect(SIGN_WORD[id], id).toBeTruthy();
      expect(signWord(id)).toBe(SIGN_WORD[id]);
      expect(signWord(id)).not.toMatch(/\u2014/);
    }
  });
});
