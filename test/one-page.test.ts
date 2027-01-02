import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Three pages that every agent reads before anything else (CLAUDE.md): what the game is and is not, how it talks, and
// the good ideas nobody is building. They are only read for as long as they are a page, so they stay one.
const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

/** What goes on a page, in words. */
const PAGE = 480;
const PAGES = ['docs/brief.md', 'docs/voice.md', 'docs/parked.md'] as const;

describe('the three one-page files', () => {
  it('are a page each, with no em dash in them', () => {
    for (const path of PAGES) {
      const text = read(path);
      expect(text.trim().split(/\s+/).length, path).toBeLessThanOrEqual(PAGE);
      expect(text, path).not.toMatch(/\u2014/);
    }
  });

  it('are named to everybody who builds', () => {
    for (const reader of ['CLAUDE.md', '.claude/agents/executor.md', 'docs/spec/31-parallel-development.md'])
      for (const path of PAGES) expect(read(reader), `${reader}: ${path}`).toContain(path);
  });

  it('keep what they are for: a brief with what we are not making, a voice with ten lines to hold yours up against', () => {
    expect(read('docs/brief.md')).toContain('**What we are not making.**');
    const lines = read('docs/voice.md').split('**Ten lines to hold yours up against.**')[1]!;
    expect(lines.match(/^\d+\. /gm)).toHaveLength(10);
    // Every parked idea says what would bring it back.
    const rows = read('docs/parked.md')
      .split('\n')
      .filter((l) => /^\| (?!Idea|---)/.test(l));
    expect(rows.length).toBeGreaterThan(3);
    for (const row of rows) expect(row.split('|').filter((c) => c.trim()).length, row).toBe(3);
  });
});
