// The Town's stand-ins (docs/build/i4-wave-notes.md, Stand-ins). Its contracts cycle wired every reader
// the wave changes to a stub that kept the game of the day, marked in code with
// `// I4 stand-in (<cycle>): what it does now`, and each cycle deleted its own as it wrote the real body.
// None is left. One coming back is unfinished work, so it fails here with its place.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = execFileSync('git', ['ls-files', '-z', 'apps', 'packages', 'tools'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter((f) => f !== '' && /\.(ts|tsx|mts|mjs|js|css)$/.test(f));

const MARKER = /I4 stand-in/;

describe('the Town stand-ins', () => {
  it('are all replaced', () => {
    expect(files.length).toBeGreaterThan(1000);
    const left = files.flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .flatMap((line, i) => (MARKER.test(line) ? [`${f}:${i + 1}: ${line.trim().slice(0, 100)}`] : [])),
    );
    expect(left).toEqual([]);
  });
});
