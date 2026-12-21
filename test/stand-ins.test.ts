// The Town's stand-ins (docs/build/i4-wave-notes.md, Stand-ins): the contracts cycle wired every
// reader the wave changes to a stub that keeps today's game, marked in code with
// `// I4 stand-in (<cycle>): what it does now`, where the cycle is the one that writes the real body.
// Every marker must name a cycle of the wave, so none is orphaned; a cycle deletes its markers as it
// replaces them, and the integration makes this hold that none is left.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = execFileSync('git', ['ls-files', '-z', 'apps', 'packages', 'tools'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter((f) => f !== '' && /\.(ts|tsx|mts|mjs|js|css)$/.test(f));

/** The cycles of the Town's first wave that replace stand-ins. */
const WAVE = ['I4A', 'I4B', 'I4C', 'I4D', 'I4E', 'I4F', 'I4G', 'I4H', 'V5A', 'V5B'];

const MARKER = /I4 stand-in \(([^)]*)\)/;

interface Marker {
  at: string;
  cycle: string;
  line: string;
}

function markers(): Marker[] {
  const found: Marker[] = [];
  for (const f of files) {
    readFileSync(f, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        const m = MARKER.exec(line);
        if (m) found.push({ at: `${f}:${i + 1}`, cycle: m[1]!, line: line.trim().slice(0, 100) });
      });
  }
  return found;
}

describe('the Town stand-ins', () => {
  const all = markers();

  it('each name the wave cycle that replaces it, and say what it does now', () => {
    const wrong = all
      .filter((m) => !WAVE.includes(m.cycle) || !/\): \S/.test(m.line))
      .map((m) => `${m.at}: ${m.line}`);
    expect(wrong).toEqual([]);
  });

  it('are comments, never words a player or a save could see', () => {
    const notComments = all.filter((m) => !/^(\/\/|\*|\/\*)/.test(m.line)).map((m) => `${m.at}: ${m.line}`);
    expect(notComments).toEqual([]);
  });
});
