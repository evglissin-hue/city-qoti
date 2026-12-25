// What the title loads (docs/spec/22-quality.md, Load). The valley comes with the GameView, on demand; one
// small import from the settings or the letters into a panel is enough to bring all of it to the title, so
// this walks the static imports from the entry and says by which way a file came.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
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

/** The packages a file imports and is run with. */
const packagesOf = (file: string): string[] =>
  importsOf(file).filter((n) => !n.startsWith('.') && !n.startsWith('/'));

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

  it('loads no renderer: neither three nor the art kits, which weigh more than the menu does', () => {
    const heavy = [...by.keys()].filter((f) =>
      packagesOf(f).some((n) => n === 'three' || n.startsWith('three/') || n === '@qoti/art'),
    );
    expect(heavy.map(way)).toEqual([]);
  });

  it('loads no room and no fixture: a solo valley brings the sim when it is founded', () => {
    const rooms = [...by.keys()].filter((f) => /\/(net\/(local|online)|app\/fixture)\.ts$/.test(f));
    expect(rooms.map(way)).toEqual([]);
  });
});

/**
 * The packages say in their package.json that loading a file of theirs does nothing by itself, so a build
 * leaves out what nobody uses: the menu takes a random id from the protocol and not the sim behind it. A file
 * imported for its effect alone would be left out with the rest, without a word.
 */
describe('the packages', () => {
  const ROOT = fileURLToPath(new URL('../../../../packages', import.meta.url));
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name)) : /(?<!\.test)\.ts$/.test(e.name) ? [join(dir, e.name)] : [],
    );

  it.each(['art', 'content', 'protocol', 'sim'])('%s has no import for its effect alone', (name) => {
    expect(JSON.parse(readFileSync(join(ROOT, name, 'package.json'), 'utf8')).sideEffects).toBe(false);
    const bare = files(join(ROOT, name, 'src')).filter((f) =>
      /^import\s+['"]/m.test(readFileSync(f, 'utf8')),
    );
    expect(bare.map((f) => f.slice(ROOT.length + 1))).toEqual([]);
  });
});

describe('the ground, the grass and the light map', () => {
  // Each writes numbers of the others' into its shader as it is loaded, so whoever is asked for first must find
  // the rest ready. A ring of imports passes every unit test and the bundle, and stops the development server cold.
  it('load in an order: none of them leads back to itself', () => {
    for (const name of [
      'ground',
      'lightMap',
      'groundPlan',
      'planRead',
      'stickers',
      'turf',
      'layers/meadow',
      'wallSigns',
    ]) {
      const file = join(SRC, `render/${name}.ts`);
      const by = new Map<string, string | null>();
      for (const next of importsOf(file).map((n) => fileOf(file, n))) if (next) by.set(next, file);
      for (const at of by.keys())
        for (const n of importsOf(at)) {
          const next = fileOf(at, n);
          if (next && !by.has(next)) by.set(next, at);
        }
      const ring: string[] = [];
      for (let at = by.get(file); at && at !== file; at = by.get(at)) ring.push(at.slice(SRC.length));
      expect(by.has(file) ? [...ring.reverse(), `render/${name}.ts`].join(' > ') : null).toBeNull();
    }
  });
});
