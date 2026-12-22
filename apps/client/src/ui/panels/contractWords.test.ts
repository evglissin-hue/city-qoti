import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { dayDate } from '../format';
import { mockAgreement } from '../mocks/contracts';
import {
  coinWord,
  declinedLine,
  holdsLine,
  offerFeedLine,
  offerLine,
  ownedNote,
  postLine,
  progressLine,
  resultFeedLine,
  resultLine,
  takeOnReason,
  WINTER_CAUTION,
} from './contractWords';

const all = (): string[] => {
  const a = mockAgreement();
  const kept = mockAgreement({ status: 'kept', delivered: 20 });
  const short = mockAgreement({ status: 'short', delivered: 12 });
  return [
    offerLine(a),
    holdsLine(a),
    holdsLine(mockAgreement({ holds: 0 })),
    holdsLine(mockAgreement({ holds: 0, keeps: 9 })),
    holdsLine(mockAgreement({ holds: 3, keeps: 9 })),
    progressLine(mockAgreement({ delivered: 6 })),
    progressLine(a),
    resultLine(kept),
    resultLine(short),
    declinedLine(a),
    offerFeedLine(a),
    resultFeedLine(kept),
    resultFeedLine(short),
    postLine(a),
    postLine(mockAgreement({ status: 'accepted', delivered: 6 })),
    ownedNote(8, ['Port Amberly']),
    ownedNote(8, ['A', 'B']),
    WINTER_CAUTION,
    takeOnReason(content.agreements.acceptedMax) ?? '',
  ];
};

describe('contract words', () => {
  it('says an offer in one line: who, how many, by when, at what, and the fee', () => {
    const a = mockAgreement();
    expect(offerLine(a)).toBe(
      `Port Amberly asks for 20 glass by ${dayDate(40)}, at 6.25 coins each. Short, it is 3.13 coins a unit.`,
    );
    expect(offerLine(a)).toMatch(/by (Spring|Summer|Autumn|Winter) \d+/);
  });

  it('says whether the town holds it now, against what is left', () => {
    expect(holdsLine(mockAgreement({ holds: 14 }))).toBe('The town holds 14 to spare now.');
    expect(holdsLine(mockAgreement({ holds: 24 }))).toBe(
      'The town holds 24 to spare now, enough for all of it.',
    );
    expect(holdsLine(mockAgreement({ holds: 12, delivered: 8 }))).toContain('enough for all of it');
    expect(holdsLine(mockAgreement({ holds: 0 }))).toBe(
      'Nothing to spare right now; it would have to be made.',
    );
  });

  it('says what the town keeps back only when what is to spare falls short', () => {
    expect(holdsLine(mockAgreement({ holds: 0, keeps: 24 }))).toBe(
      'The 24 in town are its own reserve. Make more, or keep less.',
    );
    expect(holdsLine(mockAgreement({ holds: 7, keeps: 17 }))).toBe(
      'The town holds 7 to spare now, and keeps 17 in reserve.',
    );
    expect(holdsLine(mockAgreement({ holds: 20, keeps: 17 }))).toBe(
      'The town holds 20 to spare now, enough for all of it.',
    );
  });

  it('says progress and results', () => {
    expect(progressLine(mockAgreement({ delivered: 6 }))).toBe(`6 of 20 sent, due ${dayDate(40)}`);
    expect(progressLine(mockAgreement())).toBe(`None of 20 sent yet, due ${dayDate(40)}`);
    expect(resultLine(mockAgreement({ status: 'kept', delivered: 20 }))).toBe(
      'Kept: all 20 glass reached Port Amberly.',
    );
    expect(resultLine(mockAgreement({ status: 'short', delivered: 12 }))).toBe(
      'Short: 12 of 20 glass reached Port Amberly, and the fee came due.',
    );
  });

  it('gives the reason Take it on is off only at the cap', () => {
    expect(takeOnReason(content.agreements.acceptedMax - 1)).toBeNull();
    expect(takeOnReason(content.agreements.acceptedMax)).toMatch(/under way/);
  });

  it('says a contract load by name, or by count with several', () => {
    expect(ownedNote(8, ['Port Amberly'])).toBe("8 owed to Port Amberly's contract go first");
    expect(ownedNote(8, ['A', 'B'])).toBe('8 owed on contracts go first');
  });

  it('prices in coins with pennies as decimals', () => {
    expect(coinWord(100)).toBe('1 coin');
    expect(coinWord(250)).toBe('2.5 coins');
  });

  it('keeps to the house style: no em dashes, no exclamation marks, no partner words', () => {
    for (const line of all()) expect(line, line).not.toMatch(/\u2014|!|partner|your friend/i);
  });
});
