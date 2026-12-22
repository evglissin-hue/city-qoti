import { describe, expect, it } from 'vitest';
import { NO_FLOWS, NO_MEALS, NO_TOWN } from './townRecord';
import { formatRoad, goalsOn, lastGoal, settlersColumn, townWords, type RoadRow } from './townRoad';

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
  town: NO_TOWN,
  decisions: 0,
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

  it('tells what a claimed Town made of itself, and nothing of one never claimed', () => {
    expect(townWords(row({}))).toBeNull();
    const town = {
      ...NO_TOWN,
      claimDay: 55,
      trials: [
        { day: 61, status: 'failed' as const, stolen: 12 },
        { day: 67, status: 'passed' as const, stolen: 0 },
      ],
      merchantsDay: 80,
      merchantsBest: 2,
      kept: 3,
      short: 1,
      residents: 200,
      owed: 3000,
      flows: { ...NO_FLOWS, contracts: 4200, coal: 900 },
      meals: { homes: 1000, hungry: 12, bad: 1, worstDay: 97, worst: 14 },
    };
    expect(townWords(row({ town }))).toBe(
      'trials d61 failed (12 stolen), d67 passed; Merchants d80 (2 at best); contracts 3 kept, 1 missed; ' +
        'no engine; guests 0 in the best season; pages none; feats none; ' +
        '98.8% of breakfasts eaten, 1 bad morning (worst day 97, 14% of homes without); ' +
        '200 folk owe 15.0 each; contracts +42; coal -9',
    );
    expect(townWords(row({ town: { ...town, meals: NO_MEALS } }))).toContain('no breakfast read');
    const text = formatRoad([row({ town, decisions: 140 })]);
    expect(text).toContain('140 commands');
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
