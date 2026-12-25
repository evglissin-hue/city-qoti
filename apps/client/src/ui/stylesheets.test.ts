// The interface reads its type sizes and its colors from the theme. theme.css's first :root block
// holds the type scale (seven steps, a display size for the title, and a print scale for the
// Storybook) and every color: the named ones (paper, ink, sage, ochre and their kin), the paint box
// (the rest, named by family and lightness), the season's paper and the goods' marks. Every
// stylesheet in the client uses those names; a raw font size or a raw color anywhere else fails
// here with its file and line, so the 74 sizes and 222 colors of December 2026 cannot quietly grow
// back. The one exception is an @property's initial value, which CSS wants literal; a test below
// keeps it equal to the theme's.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const THEME = join(SRC, 'ui', 'theme.css');

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return files(path, ext);
    return ext.test(e.name) ? [path] : [];
  });
}

/** Where the theme's own block ends: the first `:root` rule of theme.css. */
function themeEnd(css: string): number {
  const start = css.indexOf(':root {');
  return css.indexOf('\n}\n', start) + 3;
}

/** The stylesheet with its comments blanked, line breaks kept so line numbers stay true. */
function code(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
}

/** The theme's tokens, name to value. */
function tokens(): Map<string, string> {
  const css = readFileSync(THEME, 'utf8');
  const block = code(css.slice(0, themeEnd(css)));
  return new Map([...block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

const blank = (s: string) => s.replace(/[^\n]/g, ' ');

/** An @property rule: its initial value must be a literal, so it is checked against the theme instead. */
const PROPERTY = /@property\s+(--[a-z0-9-]+)\s*\{([^}]*)\}/g;

/** Each stylesheet's text that must read the theme: all of it but theme.css's own block and @property rules. */
function sheets(): { file: string; text: string }[] {
  return files(SRC, /\.css$/).map((path) => {
    const css = readFileSync(path, 'utf8');
    // Blanked rather than cut, so the lines after keep their numbers.
    const text = path === THEME ? blank(css.slice(0, themeEnd(css))) + css.slice(themeEnd(css)) : css;
    return { file: relative(SRC, path), text: code(text).replace(PROPERTY, blank) };
  });
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

/** A color written out rather than named: a hex, or a color function given numbers. */
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*[\d.]/g;

/** A font size is a step of the scale, or relative to its parent (which is on the scale). */
const SIZE = /^(?:var\(--(?:text|print)-[a-z0-9]+\)|inherit|\d*\.?\d+em)$/;

describe('the stylesheets read the theme', () => {
  it('names every color rather than writing it out', () => {
    const raw: string[] = [];
    for (const { file, text } of sheets()) {
      for (const m of text.matchAll(RAW_COLOR)) raw.push(`${file}:${lineOf(text, m.index)} ${m[0]}`);
    }
    expect(raw).toEqual([]);
  });

  it('sets every font size from the type scale', () => {
    const raw: string[] = [];
    for (const { file, text } of sheets()) {
      for (const rule of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        // Text inside a drawing (an SVG's <text>) is sized in the drawing's own units, which its
        // viewBox scales with the picture: that is a measure of the drawing, not of the type.
        const drawing = rule[1]!
          .split(',')
          .every((s) => /(?:^|[\s>+~])(?:text|tspan)(?:[.:[]|$)/.test(s.trim()));
        for (const m of rule[2]!.matchAll(/font-size\s*:\s*([^;}]+)/g)) {
          const value = m[1]!.trim();
          if (SIZE.test(value) || (drawing && /^\d*\.?\d+px$/.test(value))) continue;
          raw.push(`${file}:${lineOf(text, rule.index + rule[1]!.length + 1 + m.index)} ${value}`);
        }
      }
      // The shorthand: `font: [style] [weight] <size>[/<line height>] <family>`. Only `inherit` or a
      // value that names its size from the scale passes.
      for (const m of text.matchAll(/(?<![-\w])font\s*:\s*([^;}]+)/g)) {
        const value = m[1]!.trim();
        if (value !== 'inherit' && !/var\(--(?:text|print)-[a-z0-9]+\)/.test(value)) {
          raw.push(`${file}:${lineOf(text, m.index)} font: ${value}`);
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it('keeps inline font sizes on the scale too', () => {
    const raw: string[] = [];
    for (const path of files(SRC, /\.tsx?$/)) {
      if (/\.test\.tsx?$/.test(path)) continue;
      const text = readFileSync(path, 'utf8');
      for (const m of text.matchAll(/fontSize\s*:\s*['"`]([^'"`]+)['"`]/g)) {
        if (!SIZE.test(m[1]!.trim())) raw.push(`${relative(SRC, path)}:${lineOf(text, m.index)} ${m[1]}`);
      }
    }
    expect(raw).toEqual([]);
  });

  it('names only tokens the theme defines', () => {
    // A misspelt token is a silent transparent: catch it here instead of in a screenshot. A var()
    // with a fallback is a hook a rule may fill (a good's own highlight) and may stand unset.
    const defined = tokens();
    const local = new Set<string>();
    const sheetsText = sheets();
    for (const { text } of sheetsText) {
      for (const m of text.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)) local.add(m[1]!);
    }
    const missing: string[] = [];
    for (const { file, text } of sheetsText) {
      for (const m of text.matchAll(
        /var\(\s*(--(?:text|print|blue|clay|gold|moss|orange|plum|red|rose|stone|straw|tan|teal|umber|good)-[a-z0-9-]+)\s*\)/g,
      )) {
        const name = m[1]!;
        if (!defined.has(name) && !local.has(name)) missing.push(`${file}:${lineOf(text, m.index)} ${name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('gives a class that is styled by itself to one feature', () => {
    // Every stylesheet is loaded in every screen, so a rule for `.place` alone, written for a hand's place
    // on the meeting's table, once laid the card of every place in town out as one. A class two features
    // both lead with needs a longer name, its element's (`button.place`), or a line here saying why not.
    const MEANT = new Map([
      ['.chip-row', 'the cards’ own row of chips, which the place card sets a line in'],
      ['.cover-bar', 'the same bar in the top bar and in the Balances, which dresses its own'],
      ['.lane-both', 'which lens a thing is of: one color, set by whoever wears it'],
      ['.lane-hearth', 'which lens a thing is of: one color, set by whoever wears it'],
      ['.lane-ledger', 'which lens a thing is of: one color, set by whoever wears it'],
      ['.np-bark', 'one paint of the title’s painting and its gate'],
      ['.table-corner', 'the corner the card lies in, which the guide makes room beside'],
      ['.tip', 'the hover card: its look in one file, when it shows in the other'],
    ]);
    const alone = new Map<string, Set<string>>();
    const leads = new Map<string, Set<string>>();
    const note = (map: Map<string, Set<string>>, key: string, file: string) =>
      map.set(key, (map.get(key) ?? new Set()).add(file));
    for (const { file, text } of sheets()) {
      if (/^ui\/(?:styles\/|theme\.css)/.test(file)) continue;
      for (const rule of text.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
        for (const selector of rule[1]!.split(',').map((s) => s.trim())) {
          if (/^\.[\w-]+$/.test(selector)) note(alone, selector, file);
          for (const [name] of selector.split(/[\s>+~]/)[0]!.matchAll(/\.[\w-]+/g)) note(leads, name, file);
        }
      }
    }
    const shared: string[] = [];
    for (const [name, files] of alone) {
      const all = new Set([...files, ...leads.get(name)!]);
      if (all.size > 1 && !MEANT.has(name)) shared.push(`${name}: ${[...all].sort().join(', ')}`);
    }
    expect(shared).toEqual([]);
  });

  it('holds a type scale of seven steps and a paint box with no two tokens alike', () => {
    const defined = tokens();
    const steps = [...defined.keys()].filter((k) => /^--text-(?:xs|sm|md|base|lg|xl|2xl)$/.test(k));
    expect(steps).toHaveLength(7);
    const rem = steps.map((k) => Number.parseFloat(defined.get(k)!));
    expect(rem).toEqual([...rem].sort((a, b) => a - b));
    // Two paint-box tokens of one value are one color under two names.
    const seen = new Map<string, string>();
    const twins: string[] = [];
    for (const [name, value] of defined) {
      if (!/^--[a-z]+-\d+(?:-\d+)?$/.test(name)) continue;
      const other = seen.get(value);
      if (other) twins.push(`${other} and ${name} are both ${value}`);
      else seen.set(value, name);
    }
    expect(twins).toEqual([]);
  });

  it('never defines a custom property by itself', () => {
    // `--paper: var(--paper)` is a cycle: the property, and every rule that reads it under that
    // element, goes invalid (the season's paper did once, and the books lost their pages).
    const cycles: string[] = [];
    for (const path of files(SRC, /\.css$/)) {
      const text = code(readFileSync(path, 'utf8'));
      for (const m of text.matchAll(/(?<![\w-])(--[a-z0-9-]+)\s*:\s*([^;}]+)/g)) {
        if (new RegExp(`var\\(\\s*${m[1]}\\s*[,)]`).test(m[2]!)) {
          cycles.push(`${relative(SRC, path)}:${lineOf(text, m.index)} ${m[1]}`);
        }
      }
    }
    expect(cycles).toEqual([]);
  });

  it('starts each registered color where the theme does', () => {
    // ui/styles/seasonPaper.css registers the paper colors so they can ease at dusk; CSS wants a literal for the
    // initial value, and it must be the theme's, or the paper flashes as a page loads.
    const defined = tokens();
    const off: string[] = [];
    for (const path of files(SRC, /\.css$/)) {
      for (const m of code(readFileSync(path, 'utf8')).matchAll(PROPERTY)) {
        const initial = /initial-value\s*:\s*([^;]+);/.exec(m[2]!)?.[1]?.trim();
        const theme = defined.get(m[1]!);
        if (theme && initial !== theme)
          off.push(`${relative(SRC, path)} ${m[1]} starts ${initial}, the theme has ${theme}`);
      }
    }
    expect(off).toEqual([]);
  });
});
