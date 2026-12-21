import { describe, expect, it } from 'vitest';
import { chooseRecordedPiece, type MusicContext } from './director';
import { seededRand } from './rng';
import type { Track } from './tracks';

// A dated piece (the first snow's harp miniature) plays only on its day, as that phase's first piece.
const piece = (id: string, over: Partial<Track> = {}): Track => ({
  id,
  kind: 'piece',
  era: 'old',
  file: `old/${id}.m4a`,
  bytes: 1,
  phase: 'morning',
  energy: 'gentle',
  seconds: 40,
  lead: 0.5,
  tail: 38,
  gain: 1,
  lufs: -17.7,
  truePeak: -1,
  bpm: 84,
  downbeat: 0.5,
  beatsPerBar: 4,
  key: 'C',
  mode: 'major',
  ...over,
});

const TRACKS: Track[] = [
  piece('morning-a'),
  piece('morning-b', { energy: 'bright' }),
  piece('winter-morning', { season: 3 }),
  piece('moment-first-snow', { season: 3, day: 2 }),
];
const ctx = (day?: number): MusicContext => ({
  era: 'old',
  rank: 0,
  weather: 'snow',
  festival: false,
  valleySeed: 1,
  day,
});

describe('a dated piece', () => {
  it("is winter day 2's first morning piece", () => {
    for (let s = 1; s <= 20; s++)
      expect(chooseRecordedPiece(TRACKS, ctx(2), 8, 3, seededRand(s), [])?.id).toBe('moment-first-snow');
  });

  it('then gives way to the others that morning', () => {
    for (let s = 1; s <= 20; s++)
      expect(chooseRecordedPiece(TRACKS, ctx(2), 9, 3, seededRand(s), ['moment-first-snow'])?.id).not.toBe(
        'moment-first-snow',
      );
  });

  it('never plays on another day, in another season, or at another time of day', () => {
    for (let s = 1; s <= 40; s++) {
      const r = seededRand(s);
      for (const day of [undefined, 1, 3, 4, 5, 6])
        expect(chooseRecordedPiece(TRACKS, ctx(day), 8, 3, r, [])?.id).not.toBe('moment-first-snow');
      for (const season of [0, 1, 2])
        expect(chooseRecordedPiece(TRACKS, ctx(2), 8, season, r, [])?.id).not.toBe('moment-first-snow');
      expect(chooseRecordedPiece(TRACKS, ctx(2), 14, 3, r, [])).toBeUndefined();
    }
  });
});
