import { describe, expect, it } from 'vitest';
import { formatRoad, goalsOn, lastGoal, settlersColumn, type RoadRow } from './townRoad';

const day = (d: number, residents: number, patterns: number) => ({
  day: d,
  goals: [
    { id: 'residents', value: residents, target: 120 },
    { id: 'patterns', value: patterns, target: 8 },
  ],
});
const row = (o: Partial<RoadRow>): RoadRow => ({
  seed: 'willow',
  profile: 'tuned',
  claimDay: 0,
  goals: [],
  settlers: [],
  books: [],
  ...o,
});

describe('the road to the Town', () => {
  it('names the goal met last, or the one furthest off', () => {
    expect(lastGoal([])).toBeNull();
    expect(lastGoal([day(60, 100, 6), day(61, 118, 8), day(62, 121, 8)])).toMatchObject({ id: 'residents' });
    expect(lastGoal([day(60, 110, 4)])).toMatchObject({ id: 'patterns', value: 4 });
    expect(lastGoal([day(60, 120, 8)])).toBeNull();
  });

  it('says what is open on a day, and when there is no board or a claimed Town', () => {
    const r = row({ goals: [day(60, 100, 8)], claimDay: 80 });
    expect(goalsOn(r, 60)).toBe('residents 100/120');
    expect(goalsOn(r, 70)).toBe('no board');
    expect(goalsOn(r, 90)).toBe('claimed');
  });

  it('sorts a household by what alone keeps it back', () => {
    expect(settlersColumn(['a little more put by'])).toBe('savings');
    expect(settlersColumn(['good evenings out'])).toBe('evenings');
    expect(settlersColumn(['good evenings out', 'a little more put by'])).toBe('both');
    expect(settlersColumn(['good evenings out', 'fuel'])).toBe('other');
  });

  it('prints the season with signs, and its upkeep by building', () => {
    const books = [
      {
        endDay: 66,
        lines: [
          ['taxes', 90],
          ['upkeep', -120],
        ],
        upkeep: [['tavern', 4]],
      },
    ];
    const text = formatRoad([row({ books: books as RoadRow['books'] })]);
    expect(text).toContain('willow to day 66: taxes +90, upkeep -120');
    expect(text).toContain('upkeep: tavern 4');
  });
});
