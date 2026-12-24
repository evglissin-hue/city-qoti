// What is cut in a plate: the act, whose hands, and the day by the valley's own calendar.
import type { DuetDone } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { plateDate, plateLines, plateNames } from './plate';

const done = (over: Partial<DuetDone> = {}): DuetDone => ({
  act: 'frame',
  day: 0,
  seats: [0, 1],
  tile: 1,
  subject: 2,
  missed: 0,
  took: 400,
  ...over,
});
const seats = [
  { seat: 0 as const, name: 'Ada' },
  { seat: 1 as const, name: ' Bo ' },
];

describe('a plate', () => {
  it('has the two names on it, first hand first', () => {
    expect(plateNames(done(), seats)).toBe('Ada & Bo');
    expect(plateNames(done({ seats: [1, 0] }), seats)).toBe('Bo & Ada');
  });

  it('has the name of whoever lent a hand, whole', () => {
    expect(plateNames(done({ seats: [0], helper: 'Fern Pinchbeck' }), seats)).toBe('Ada & Fern Pinchbeck');
  });

  it('is dated by the calendar on the wall', () => {
    expect(plateDate(0)).toBe('Spring 1, Year 1');
    expect(plateDate(24 + 6 + 2)).toBe('Summer 3, Year 2');
  });

  it('says what was done over the names', () => {
    expect(plateLines(done(), seats)).toEqual(['This frame was raised by', 'Ada & Bo', 'Spring 1, Year 1']);
  });
});
