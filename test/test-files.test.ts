// Keeps the unit tests' two tiers honest (vitest.config.ts): every test file sits in an area's
// project, no file imports a test file (the importer would run the imported file's tests again, as
// the village sign's did three times over until P13), and every snapshot file has its test beside it
// (a test renamed without its snapshots writes fresh ones and compares against nothing).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter((f) => f !== '');

const AREAS = [
  'packages/content/',
  'packages/sim/',
  'packages/protocol/',
  'packages/art/',
  'apps/client/src/',
  'tools/',
  'test/',
];
const IMPORTS_A_TEST = /\bfrom\s+['"][^'"]+\.test(?:\.tsx?)?['"]/;

describe('the unit test files', () => {
  it('each sit in an area the test projects run', () => {
    const tests = files.filter((f) => /\.test\.tsx?$/.test(f));
    expect(tests.length).toBeGreaterThan(100);
    expect(tests.filter((f) => !f.endsWith('.ts') || !AREAS.some((a) => f.startsWith(a)))).toEqual([]);
  });

  it('keep their snapshots beside them, under the same name', () => {
    const orphans = files
      .filter((f) => /\/__snapshots__\/[^/]+\.snap$/.test(f))
      .filter((f) => !existsSync(f.replace(/__snapshots__\/([^/]+)\.snap$/, '$1')));
    expect(orphans).toEqual([]);
  });

  it('never import another test file', () => {
    const sources = files.filter((f) => /\.(ts|tsx|mts)$/.test(f) && !f.startsWith('docs/'));
    const offenders = sources.filter((f) => IMPORTS_A_TEST.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
