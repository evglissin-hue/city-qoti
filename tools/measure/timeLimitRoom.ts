// A Playwright reporter: after a run, the browser tests that passed with little room under their
// time limit.
//
// A browser test's time limit is there to end a test that hangs, so it needs room for the slowest
// host CI hands out. Such a host runs a test up to MAX_RELIEF times longer than an ordinary one, the
// same 2.5 the unit tests and the bench allow a slow host (hostSpeed.ts). On 2026-12-21 a shard on a
// host that took 1.2 to 2.9 times the ordinary time cut off three tests that an ordinary host passes
// at 57, 65 and 90% of their limits, then ran into the job's own limit.
//
// The rule (docs/spec/22-quality.md, CI): a limit is at least MAX_RELIEF times the test's time on an
// ordinary CI host, which is the test taking at most 40% of its limit there.
//
// This lists and never fails a run: from one run it cannot tell a tight limit from a slow host. On
// an ordinary host the list names limits to raise. On a slow one, where the whole run is long, the
// list is the host's and the tests in it are the ones that had the room they needed.
//
// Imported by apps/client/playwright.config.ts by path. Nothing in the game imports this.
import { basename } from 'node:path';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { MAX_RELIEF } from './hostSpeed';

/** One test that passed: how long it took and the limit it ran under. */
export interface TimedTest {
  name: string;
  ms: number;
  /** 0 is no limit. */
  limitMs: number;
}

/** The share of its limit a test may take and still leave a slow host its room. */
export const ROOMY_SHARE = 1 / MAX_RELIEF;

/** The tests a host MAX_RELIEF times slower would have cut off, the tightest first. */
export function tightLimits(tests: readonly TimedTest[], share: number = ROOMY_SHARE): TimedTest[] {
  return tests
    .filter((t) => t.limitMs > 0 && t.ms > t.limitMs * share)
    .sort((a, b) => b.ms / b.limitMs - a.ms / a.limitMs);
}

/** The limit that gives a test its room at the time it took, rounded up to half a minute. */
export function roomyLimitSeconds(ms: number, share: number = ROOMY_SHARE): number {
  return Math.ceil((ms * (1 / share)) / 30_000) * 30;
}

const seconds = (ms: number): string => `${Math.round(ms / 1000)} s`;

/** What the run prints after its summary. */
export function describeLimits(tests: readonly TimedTest[], share: number = ROOMY_SHARE): string[] {
  const percent = Math.round(share * 100);
  const times = Math.round((1 / share) * 10) / 10;
  const limited = tests.filter((t) => t.limitMs > 0);
  const tight = tightLimits(tests, share);
  if (tight.length === 0) {
    return [
      `Time limits: all ${limited.length} tests that passed took ${percent}% of their limit or less, so a host ${times} times slower has room.`,
    ];
  }
  return [
    `Time limits: ${tight.length} of the ${limited.length} tests that passed took more than ${percent}% of their limit, so a host ${times} times slower would have cut them off.`,
    ...tight.map(
      (t) =>
        `  ${String(Math.round((t.ms / t.limitMs) * 100)).padStart(3)}%  ${seconds(t.ms)} of ${seconds(t.limitMs)} (room at ${roomyLimitSeconds(t.ms, share)} s)  ${t.name}`,
    ),
    `  On an ordinary host, raise these limits (test.setTimeout) to ${times} times the test's time. On a slow host, where the whole run is long, the list is the host's.`,
  ];
}

/** Where a test is and what it is called: "plan-edit.spec.ts:7 › a plan can be edited in place". */
function nameOf(test: TestCase): string {
  // titlePath is the root, the project, the file, then the describes and the title.
  const titles = test.titlePath().slice(3);
  return `${basename(test.location.file)}:${test.location.line} › ${titles.join(' › ')}`;
}

export default class TimeLimitRoom implements Reporter {
  private readonly passed = new Map<string, TimedTest>();

  onTestEnd(test: TestCase, result: TestResult): void {
    // A test that failed is the list reporter's to show. One that passed on a retry counts by the
    // run that passed, under the limit that run had (test.timeout follows test.setTimeout).
    if (result.status !== 'passed') return;
    this.passed.set(test.id, { name: nameOf(test), ms: result.duration, limitMs: test.timeout });
  }

  onEnd(): void {
    console.log(['', ...describeLimits([...this.passed.values()])].join('\n'));
  }

  printsToStdio(): boolean {
    return true;
  }
}
