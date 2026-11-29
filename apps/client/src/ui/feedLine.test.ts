// P4B: a feed row is one line of at most eight words; the whole sentence is in the tooltip.
import { describe, expect, it } from 'vitest';
import { brief, ROW_WORDS, rowTitle } from './feedLine';

const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

describe('brief', () => {
  it('leaves a short line alone', () => {
    expect(brief('Paprika would like a bench near home.')).toBe('Paprika would like a bench near home.');
  });

  it('takes the first sentence when the line is long', () => {
    expect(brief('Food for about a day in store. Newcomers wait till there is enough to share.')).toBe(
      'Food for about a day in store.',
    );
  });

  it('falls back to the first clause, then to eight words', () => {
    expect(brief('Flour is dear at the stalls: 12 coins, usually 8, which is steep for a Tuesday.')).toBe(
      'Flour is dear at the stalls',
    );
    const long = 'A very long sentence with no clause breaks that goes on and on and on for ages and ages.';
    expect(brief(long)).toBe('A very long sentence with no clause breaks...');
  });

  it('never returns more than eight words of text', () => {
    for (const t of [
      'The town wants more Homes zoned. Homes are wanted.',
      'Mara asks: could somebody send two loaves of bread and a jug of milk to the mill by Friday?',
      'One two three four five six seven eight nine ten',
    ]) {
      expect(words(brief(t).replace(/\.\.\.$/, ''))).toBeLessThanOrEqual(ROW_WORDS);
    }
  });

  it('does not cut a request to "Mara asks"', () => {
    expect(brief('Mara asks: could somebody send two loaves of bread to the mill?')).not.toBe('Mara asks');
  });
});

describe('rowTitle', () => {
  it('says the whole sentence with the hint under it, or the alert\'s own title', () => {
    expect(rowTitle({ text: 'A', note: 'B' })).toBe('A\nB');
    expect(rowTitle({ text: 'A' })).toBe('A');
    expect(rowTitle({ text: 'A', note: 'B', title: 'C' })).toBe('C');
  });
});
