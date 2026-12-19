// Names say what code is, never when it was built (CLAUDE.md, Hard rules). A file or folder named
// for the cycle that made it (`r1.ts`, `test/r3a/`, `flowers.p8g.test.ts`) tells a reader nothing
// about what is in it, and a comment that opens with one ("// R1D: the steward") narrates history
// that git and the cycle briefs already keep. Mid-sentence mentions are left to judgment.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = execFileSync('git', ['ls-files', '-z', 'apps', 'packages', 'tools', 'scripts', 'test'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter((f) => f !== '');

/** A cycle's id: C4F, I2, P12H, R1.0, R3X, V4A and the like. */
const ID =
  '(?:C\\d(?:\\.\\d)?[A-Z]?|I[0-5](?:\\.\\d)?[A-Z]?|P(?:1[0-3]|[1-9])(?:\\.\\d)?[A-Z]?|R[0-3](?:\\.\\d)?[A-Z]?|V[0-4](?:\\.\\d)?[A-Z]?)';

/** The golden scripts keep their names: pinned data that docs, the bench and the e2e name. */
const PINNED = 'packages/sim/test/golden/';

/** A path part named for a cycle: the whole part, its first word, or a dotted middle word. */
const CYCLE_PART = new RegExp(`^${ID}(?:-\\d)?(?:$|[-.])|\\.${ID}\\.`, 'i');

/** A comment line that opens with a cycle's id as its tag: "// R1D: ", " * P9 (P9B): ", "/* V4A: ". */
const CYCLE_TAG = new RegExp(`^\\s*(?://+|/\\*\\*?|\\*)\\s*-*\\s*${ID}(?:\\s*\\([^)]*\\))?:\\s`);

describe('names and comments', () => {
  it('name files and folders for what they hold, not the cycle that made them', () => {
    const named = files.filter(
      (f) => !f.startsWith(PINNED) && f.split('/').some((part) => CYCLE_PART.test(part)),
    );
    expect(files.length).toBeGreaterThan(1000);
    expect(named).toEqual([]);
  });

  it('open no comment with a cycle id', () => {
    const tagged: string[] = [];
    for (const f of files.filter(
      (f) => /\.(ts|tsx|mts|mjs|js|cjs|css)$/.test(f) && !f.endsWith('.generated.ts'),
    )) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (CYCLE_TAG.test(line)) tagged.push(`${f}:${i + 1}: ${line.trim().slice(0, 80)}`);
        });
    }
    expect(tagged).toEqual([]);
  });

  it('tells a cycle tag and a cycle name when it sees one', () => {
    expect(CYCLE_PART.test('r1.ts')).toBe(true);
    expect(CYCLE_PART.test('r3a')).toBe(true);
    expect(CYCLE_PART.test('flowers.p8g.test.ts')).toBe(true);
    expect(CYCLE_PART.test('p12-0')).toBe(true);
    expect(CYCLE_PART.test('v12-hazel-day14.json')).toBe(false);
    expect(CYCLE_PART.test('carrier')).toBe(false);
    expect(CYCLE_PART.test('i18n.ts')).toBe(false);
    expect(CYCLE_TAG.test('// R1D: the steward')).toBe(true);
    expect(CYCLE_TAG.test(' * P9 (P9B): goods')).toBe(true);
    expect(CYCLE_TAG.test('/* V4A: the still frame */')).toBe(true);
    expect(CYCLE_TAG.test('// The steward reads R1D-era saves too.')).toBe(false);
  });
});
