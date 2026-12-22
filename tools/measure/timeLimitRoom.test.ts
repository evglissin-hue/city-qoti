// The time limit reporter: which passing browser tests a slow host would have cut off, and what the
// run says about them.
import type { TestCase, TestResult } from '@playwright/test/reporter';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_RELIEF } from './hostSpeed';
import TimeLimitRoom, {
  describeLimits,
  ROOMY_SHARE,
  roomyLimitSeconds,
  tightLimits,
  type TimedTest,
} from './timeLimitRoom';

const t = (name: string, seconds: number, limitSeconds: number): TimedTest => ({
  name,
  ms: seconds * 1000,
  limitMs: limitSeconds * 1000,
});

describe('room under a time limit', () => {
  it('is the room the unit tests and the bench allow a slow host', () => {
    expect(ROOMY_SHARE * MAX_RELIEF).toBeCloseTo(1, 12);
  });

  it('lists the tests a slow host would cut off, the tightest first', () => {
    const tests = [
      t('roomy', 40, 120),
      t('tight', 78, 120),
      t('at the line', 48, 120),
      t('tightest', 108, 120),
      t('long and tight', 366, 600),
    ];
    expect(tightLimits(tests).map((x) => x.name)).toEqual(['tightest', 'tight', 'long and tight']);
  });

  it('leaves out a test with no limit', () => {
    expect(tightLimits([t('no limit', 5000, 0)])).toEqual([]);
  });

  it('offers a limit with room at the time the test took, in half minutes', () => {
    expect(roomyLimitSeconds(108_000)).toBe(270);
    expect(roomyLimitSeconds(78_000)).toBe(210);
    expect(roomyLimitSeconds(366_000)).toBe(930);
    // The limit it offers is roomy by its own rule.
    for (const ms of [1, 12_000, 78_000, 108_000, 366_000, 900_000]) {
      expect(tightLimits([{ name: 'x', ms, limitMs: roomyLimitSeconds(ms) * 1000 }])).toEqual([]);
    }
  });
});

describe('what the run prints', () => {
  it('says so in one line when every test had room', () => {
    expect(describeLimits([t('a', 10, 120), t('b', 48, 120), t('no limit', 900, 0)])).toEqual([
      'Time limits: all 2 tests that passed took 40% of their limit or less, so a host 2.5 times slower has room.',
    ]);
  });

  it('names each tight test with its share, its time, its limit and a limit with room', () => {
    const lines = describeLimits([
      t('hamlet.spec.ts:7 › New valley', 78, 120),
      t('audio.spec.ts:22 › sound starts', 26, 120),
      t('plan-edit.spec.ts:7 › a plan can be edited in place', 108, 120),
    ]);
    expect(lines).toEqual([
      'Time limits: 2 of the 3 tests that passed took more than 40% of their limit, so a host 2.5 times slower would have cut them off.',
      '   90%  108 s of 120 s (room at 270 s)  plan-edit.spec.ts:7 › a plan can be edited in place',
      '   65%  78 s of 120 s (room at 210 s)  hamlet.spec.ts:7 › New valley',
      "  On an ordinary host, raise these limits (test.setTimeout) to 2.5 times the test's time. On a slow host, where the whole run is long, the list is the host's.",
    ]);
  });
});

describe('the reporter', () => {
  const testCase = (id: string, file: string, line: number, titles: string[], timeout: number) =>
    ({
      id,
      timeout,
      location: { file, line, column: 1 },
      titlePath: () => ['', 'chromium', file.split('/').pop()!, ...titles],
    }) as unknown as TestCase;
  const result = (status: TestResult['status'], duration: number) =>
    ({ status, duration }) as unknown as TestResult;

  afterEach(() => vi.restoreAllMocks());

  it('counts a test by the run that passed, and leaves the failed ones to the list', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const reporter = new TimeLimitRoom();
    const edit = testCase('1', '/repo/apps/client/e2e/plan-edit.spec.ts', 7, ['a plan'], 120_000);
    const ledger = testCase('2', '/repo/apps/client/e2e/ledger.spec.ts', 14, ['the Ledger'], 360_000);
    const tea = testCase('3', '/repo/apps/client/e2e/tea.spec.ts', 131, ['one seat', 'a key'], 300_000);
    reporter.onTestEnd(edit, result('timedOut', 120_400));
    reporter.onTestEnd(edit, result('passed', 108_000));
    reporter.onTestEnd(ledger, result('timedOut', 361_000));
    reporter.onTestEnd(ledger, result('timedOut', 362_000));
    reporter.onTestEnd(tea, result('passed', 12_800));
    reporter.onEnd();

    expect(reporter.printsToStdio()).toBe(true);
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]![0]).split('\n')).toEqual([
      '',
      'Time limits: 1 of the 2 tests that passed took more than 40% of their limit, so a host 2.5 times slower would have cut them off.',
      '   90%  108 s of 120 s (room at 270 s)  plan-edit.spec.ts:7 › a plan',
      "  On an ordinary host, raise these limits (test.setTimeout) to 2.5 times the test's time. On a slow host, where the whole run is long, the list is the host's.",
    ]);
  });
});
