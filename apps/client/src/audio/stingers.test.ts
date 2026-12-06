import { describe, expect, it } from 'vitest';
import { STINGER_CUES, StingerQueue, stingerWay, type StingerState } from './stingers';

const OK: StingerState = { listed: true, ready: true, failed: false, muted: false, band: false };

describe('stinger fallbacks', () => {
  it('plays the recording when it is listed, decoded, audible and not under the band', () => {
    expect(stingerWay(OK)).toBe('recording');
  });

  it('plays the moment tuned cue instead when there is no recording, it failed, it is not ready, the music is muted or the band plays', () => {
    for (const over of [
      { listed: false },
      { failed: true },
      { ready: false },
      { muted: true },
      { band: true },
    ] as Partial<StingerState>[])
      expect(stingerWay({ ...OK, ...over }), JSON.stringify(over)).toBe('cue');
  });

  it('maps each moment to its tuned cue', () => {
    expect(STINGER_CUES).toEqual({
      charter: 'rank-up',
      master: 'achievement',
      pattern: 'pattern',
      project: 'built',
      rosette: 'achievement',
      season: 'ping',
    });
  });
});

describe('the stinger queue', () => {
  it('starts one at once and tells when it ends', () => {
    const q = new StingerQueue();
    expect(q.book('charter', 10, 6)).toEqual({ start: 10, end: 16 });
    expect(q.current(12)).toBe('charter');
    expect(q.current(16)).toBeNull();
  });

  it('makes a second wait for the first, and the wait counts in what it returns', () => {
    const q = new StingerQueue();
    q.book('charter', 10, 6);
    const b = q.book('season', 11, 4);
    expect(b).toEqual({ start: 16, end: 20 });
    expect(b.end - 11).toBe(9);
    expect(q.current(13)).toBe('charter');
    expect(q.current(17)).toBe('season');
    // A third queues behind the second; one booked after both are over starts at once.
    expect(q.book('pattern', 12, 2)).toEqual({ start: 20, end: 22 });
    expect(q.book('master', 40, 3)).toEqual({ start: 40, end: 43 });
  });
});
