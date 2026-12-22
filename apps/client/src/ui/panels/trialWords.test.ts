// The Town trial's words: when the gang comes, what the telegraph has shown, what holds a door, the
// muster on the Peaceful dial, and what the seal brought. Raid words, never the winter's "stock up".
import {
  calendar,
  DAYS_PER_SEASON,
  TICKS_PER_DAY,
  TRIAL_RAID_DAY,
  type EraView,
  type ThreatView,
  type TrialView,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { goalLine, raidTrialWords } from '../GoalPill';
import {
  daysToDusk,
  duskWords,
  inTrialSeason,
  isMuster,
  MUSTER_HELP,
  RAID_FAILED,
  RAID_HELPS,
  raidPassed,
  raidProgress,
  telegraphLine,
  whenLine,
} from './trialWords';

const trial = (status: TrialView['status'], measured: [string, number][] = []): TrialView => ({
  kind: 'raid',
  name: 'The Gang at the Gate',
  blurb: 'A gang has heard the town is worth the walk.',
  charter: 'town',
  season: 1,
  year: 1,
  status,
  measured,
});

/** The first tick of a day (1-based) of the trial's season, and of the season before it. */
const inSeason = (day: number) => ((1 * 4 + 1) * DAYS_PER_SEASON + day - 1) * TICKS_PER_DAY;
const seasonBefore = (1 * 4 + 0) * DAYS_PER_SEASON * TICKS_PER_DAY;

const threat = (over: Partial<ThreatView>): ThreatView => ({
  band: null,
  side: null,
  daysLeft: null,
  signs: [],
  wolvesTonight: false,
  ...over,
});

const steam: EraView = { era: 'steam', since: 44, opens: { hearth: [], ledger: [] } };

describe('when the gang comes', () => {
  it('reads the calendar the way the trial does', () => {
    const c = calendar(inSeason(3));
    expect([c.season, c.year, c.day]).toEqual([1, 2, 3]);
    expect(inTrialSeason(trial('running'), inSeason(3))).toBe(true);
    expect(inTrialSeason(trial('upcoming'), seasonBefore)).toBe(false);
  });

  it('names the dusk, and counts down to it', () => {
    const t = trial('running');
    expect(duskWords(t)).toBe(`dusk on day ${TRIAL_RAID_DAY} of Summer`);
    expect(whenLine(trial('upcoming'), seasonBefore)).toBe('Dusk on day 5 of Summer, when the season comes.');
    expect(whenLine(t, inSeason(2))).toBe('Dusk on day 5 of Summer: in 3 days.');
    expect(whenLine(t, inSeason(4))).toBe('Dusk on day 5 of Summer: tomorrow.');
    expect(whenLine(t, inSeason(5))).toBe('Dusk on day 5 of Summer: this evening.');
    expect(daysToDusk(t, inSeason(5))).toBe(0);
    expect(daysToDusk(t, inSeason(6))).toBeNull();
    expect(daysToDusk(t, seasonBefore)).toBeNull();
  });

  it('says what the telegraph has shown, and no more', () => {
    const t = trial('running');
    expect(telegraphLine(trial('upcoming'), null, seasonBefore)).toContain('No sign of them yet');
    expect(telegraphLine(t, threat({}), inSeason(1))).toContain('No sign of them yet');
    expect(telegraphLine(t, threat({ band: 'medium', side: 'e', daysLeft: 2 }), inSeason(3))).toBe(
      'The signs say a middling band from the east, in 2 days.',
    );
    expect(telegraphLine(t, threat({ band: 'medium', side: 'n', daysLeft: 0 }), inSeason(5))).toBe(
      'The signs say a middling band from the north, tonight.',
    );
  });
});

describe('what helps on the night', () => {
  it('says plainly what holds a door: the posted Watch, the watchtower, the lanterns', () => {
    const ids = RAID_HELPS.map((h) => h.id);
    expect(ids.slice(0, 3)).toEqual(['posted', 'tower', 'lanterns']);
    expect(ids).toEqual(expect.arrayContaining(['walls', 'held', 'turn-out']));
    expect(RAID_HELPS.find((h) => h.id === 'posted')!.opens).toBe('watch');
    expect(RAID_HELPS.find((h) => h.id === 'turn-out')!.opens).toBe('turn-out');
  });

  it('keeps the house voice: no em dashes, no exclamation marks, no partner, no stocking up', () => {
    const lines = [
      ...RAID_HELPS.map((h) => h.text),
      MUSTER_HELP,
      RAID_FAILED,
      raidPassed(trial('passed'), steam),
      raidPassed(trial('passed', [['muster', 1]]), null),
      ...raidProgress(trial('running'), false, inSeason(2)),
      ...raidProgress(trial('running'), true, inSeason(5)),
      whenLine(trial('running'), inSeason(2)),
    ];
    for (const line of lines) {
      expect(line, line).not.toMatch(/\u2014|!/);
      expect(line, line).not.toMatch(/stock up|partner|you both|two of you/i);
    }
    expect(new Set(lines).size).toBe(lines.length);
  });
});

describe('the muster on the Peaceful dial', () => {
  it('is a muster when the dial is Peaceful or the County called one, never once a gang has come', () => {
    expect(isMuster(trial('upcoming'), true)).toBe(true);
    expect(isMuster(trial('upcoming'), false)).toBe(false);
    expect(isMuster(trial('passed', [['muster', 1]]), false)).toBe(true);
    expect(isMuster(trial('running', [['raid', 1]]), true)).toBe(false);
  });

  it('reads as a muster in the progress and the pill', () => {
    const t = trial('running');
    expect(raidProgress(t, true, inSeason(2))[0]).toContain('takes the muster at dusk on day 5');
    expect(raidProgress(t, true, inSeason(5))[0]).toContain('at dusk today');
    expect(raidTrialWords(t, inSeason(2), true)).toBe('the muster is in 3 days');
    expect(raidTrialWords(trial('upcoming'), seasonBefore, true)).toBe('a muster at dusk on day 5 of Summer');
  });
});

describe('how it went', () => {
  it('counts the evening while the trial runs', () => {
    expect(raidProgress(trial('running'), false, inSeason(2))).toEqual([
      `Day 2 of ${DAYS_PER_SEASON}: the gang has not come yet.`,
    ]);
    const seenOff: [string, number][] = [
      ['raid', 1],
      ['repelled', 1],
      ['stolen', 0],
      ['captured', 2],
    ];
    expect(raidProgress(trial('running', seenOff), false, inSeason(6))).toEqual([
      'The gang came and was seen off.',
      'Nothing stolen',
      '2 of them caught',
    ]);
    const robbed: [string, number][] = [
      ['raid', 1],
      ['repelled', 0],
      ['stolen', 14],
    ];
    expect(raidProgress(trial('running', robbed), false, inSeason(6))).toEqual([
      'The gang came, and had the better of it.',
      '14 goods carried off',
    ]);
  });

  it('says what the seal brought', () => {
    expect(raidPassed(trial('passed'), steam)).toContain('with it the Age of Steam began');
    expect(raidPassed(trial('passed'), null)).toMatch(/It sealed the Town Charter\.$/);
    expect(raidPassed(trial('passed', [['muster', 1]]), steam)).toContain('counted the Watch twice');
    expect(RAID_FAILED).toContain('come back next season');
  });
});

describe('the goal pill through the Town trial', () => {
  const claimed = {
    rank: 'town' as const,
    next: null,
    charter: '',
    goals: [],
    ready: false,
    history: [],
    sealed: ['village'],
  };

  it('leads to the trial with raid words, the bar filling toward its dusk', () => {
    const ahead = goalLine(claimed, trial('upcoming'), seasonBefore);
    expect(ahead).toMatchObject({
      text: 'The Gang at the Gate: a gang at dusk on day 5 of Summer',
      opens: 'trial',
      progress: 0,
    });
    const running = goalLine(claimed, trial('running'), inSeason(3));
    expect(running?.words).toBe('the gang comes in 2 days');
    expect(running?.progress).toBeCloseTo(3 / TRIAL_RAID_DAY);
    expect(goalLine(claimed, trial('running'), inSeason(5))?.words).toBe('the gang comes this evening');
    expect(goalLine(claimed, trial('running'), inSeason(7))?.words).toBe(
      'the County is counting what is left',
    );
    expect(goalLine(claimed, trial('running'), inSeason(3), true)?.words).toBe('the muster is in 2 days');
  });

  it('reads the Town chapter again once it is sealed', () => {
    const sealed = goalLine({ ...claimed, sealed: ['village', 'town'] }, trial('passed'), inSeason(6));
    expect(sealed).toMatchObject({ text: 'Town chapter complete', opens: 'chapter', chapter: 'town' });
  });
});
