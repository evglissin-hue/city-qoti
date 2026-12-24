// What the title loads (docs/spec/22-quality.md, Load). The valley comes with the GameView, on demand; one
// small import from the settings or the letters into a panel is enough to bring all of it to the title, so
// this walks the static imports from the entry and says by which way a file came.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));

/** The file an import names, when it is one of the client's own. */
function fileOf(from: string, name: string): string | null {
  if (!name.startsWith('.')) return null;
  const base = resolve(dirname(from), name.split('?')[0]!);
  for (const end of ['', '.ts', '.tsx', '/index.ts', '/index.tsx'])
    if (existsSync(base + end) && statSync(base + end).isFile()) return base + end;
  return null;
}

/** The names a file imports and is run with: not types, and not what it asks for later with `import()`. */
function importsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const out: string[] = [];
  for (const m of text.matchAll(
    /^\s*(?:import|export)\s+(?!type\b)(?:([^'";]*?)\sfrom\s+)?['"]([^'"]+)['"]/gm,
  )) {
    const names = /^\{([^}]*)\}$/.exec((m[1] ?? '').trim());
    const onlyTypes = names?.[1]!.split(',').every((n) => n.trim() === '' || /^type\s/.test(n.trim()));
    if (!onlyTypes) out.push(m[2]!);
  }
  return out;
}

/** Every file of the client the entry loads at once, with the file that asked for it. */
function loadedAtOnce(entry: string): Map<string, string | null> {
  const by = new Map<string, string | null>([[entry, null]]);
  for (const file of by.keys())
    if (/\.tsx?$/.test(file))
      for (const name of importsOf(file)) {
        const next = fileOf(file, name);
        if (next && !by.has(next)) by.set(next, file);
      }
  return by;
}

describe('the title', () => {
  const by = loadedAtOnce(join(SRC, 'main.tsx'));
  const way = (file: string): string => {
    const steps: string[] = [];
    for (let at: string | null | undefined = file; at; at = by.get(at)) steps.push(at.slice(SRC.length));
    return steps.reverse().join(' > ');
  };

  it('is walked from its entry', () => {
    expect(by.size).toBeGreaterThan(40);
    expect([...by.keys()].some((f) => f.endsWith('app/Title.tsx'))).toBe(true);
  });

  it('loads nothing of the valley: no session, no panel list, no layer', () => {
    const valley = [...by.keys()].filter((f) =>
      /\/(app\/(GameView|session)\.tsx?|ui\/(GameUI|panels\/index|table\/TableCard)\.tsx?|render\/(renderer|layers\/index)\.ts)$/.test(
        f,
      ),
    );
    expect(valley.map(way)).toEqual([]);
  });
});
