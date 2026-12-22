// @vitest-environment happy-dom
// The schematic cards show goods as their icon and a count (the name on hover), so a good without
// a drawing reads as a blank dot. Every good the content defines has its own drawing.
// The drawings are painted marks, a flat fill inside a darker outline. A mark with no color of
// its own falls back to a grey, a shape with no tone class draws nothing at all, and a pale good
// whose outline is as pale as its fill is a ghost on the paper. Each of those is checked for every
// mark, so a new good cannot arrive half drawn.
import { content } from '@qoti/content';
import { h } from 'preact';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { GoodIcon, hasGoodIcon } from './goodIcons';
import { mount, type Mounted } from './test/dom';
import { FAMILY_ICON } from './topbar/families';

const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

/** Every mark the game draws: the goods, then the family marks that are not goods. */
const GOOD_IDS = content.goods.map((g) => g.id);
const MARKS = [...new Set([...GOOD_IDS, ...Object.values(FAMILY_ICON)])];
/** The marks the top bar shows, which dim when their store sits easy. */
const BAR_MARKS = [...new Set([...Object.values(FAMILY_ICON), 'timber', 'stone', 'brick'])];

const TONES = ['gf', 'gp', 'ga', 'gh', 'gd', 'gl', 'gk'];

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
/** color-mix(in srgb, a share, b): a straight blend of the channels. */
const mix = (a: Rgb, share: number, b: Rgb): Rgb => a.map((v, i) => v * share + b[i]! * (1 - share)) as Rgb;
function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** The WCAG contrast ratio of two colors, 1 (the same) to 21. */
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Each mark's colors as styles/goods.css gives them, in the order the rules stand. */
function colors() {
  const css = source('./styles/goods.css');
  // The colors are tokens in theme.css's palette; a rule names its good's.
  const theme = source('./theme.css');
  const token = (v: string | undefined) =>
    v && /^var\(--[a-z0-9-]+\)$/.test(v)
      ? new RegExp(`${v.slice(4, -1)}: (#[0-9a-f]{6});`).exec(theme)?.[1]
      : v;
  // The outline, where a good names none: the rule on .good-icon svg mixes it from the fill.
  const outline =
    /--ink-of-good: var\(--good-ink, color-mix\(in srgb, var\(--good, [^)]+\)\) (\d+)%, (var\(--[a-z0-9-]+\))\)\)/.exec(
      css,
    )!;
  const share = Number(outline[1]) / 100;
  const dark = rgb(token(outline[2])!);
  const found: { id: string; good: Rgb; ink: Rgb }[] = [];
  for (const m of css.matchAll(/^\.good-([a-z-]+) \{([^}]*)\}/gm)) {
    const good = token(/--good: ([^;]+);/.exec(m[2]!)?.[1]);
    if (!good) continue;
    const own = token(/--good-ink: ([^;]+);/.exec(m[2]!)?.[1]);
    found.push({ id: m[1]!, good: rgb(good), ink: own ? rgb(own) : mix(rgb(good), share, dark) });
  }
  return found;
}

function papers() {
  const theme = source('./theme.css');
  const of = (name: string) => rgb(new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(theme)![1]!);
  return { paper: of('paper'), light: of('paper-light'), deep: of('paper-deep') };
}

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

describe('good icons', () => {
  it('draws every good', () => {
    expect(content.goods.filter((g) => !hasGoodIcon(g.id)).map((g) => g.id)).toEqual([]);
  });

  it("draws every family's mark in the top bar", () => {
    expect(Object.values(FAMILY_ICON).filter((id) => !hasGoodIcon(id))).toEqual([]);
  });

  it('falls back to a dot for a good it has never met', async () => {
    expect(hasGoodIcon('turnips')).toBe(false);
    view = await mount(h(GoodIcon, { good: 'turnips' }));
    expect(view.root.querySelector('.good-icon.good-turnips .good-dot')).not.toBeNull();
    expect(view.root.querySelector('svg')).toBeNull();
  });

  it('keeps the class names the stylesheets hang on', async () => {
    view = await mount(h(GoodIcon, { good: 'bread', class: 'big' }));
    const span = view.root.querySelector('span')!;
    expect([...span.classList]).toEqual(['good-icon', 'good-bread', 'big']);
    expect(span.getAttribute('aria-hidden')).toBe('true');
    expect(span.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 24 24');
  });

  it('gives every shape of every mark a tone, and no hairlines', async () => {
    const bad: string[] = [];
    for (const id of MARKS) {
      view = await mount(h(GoodIcon, { good: id }));
      const shapes = [...view.root.querySelectorAll('svg path, svg rect, svg circle')];
      if (shapes.length === 0) bad.push(`${id}: nothing drawn`);
      // Any other element (a line, an ellipse) would slip past the checks below.
      const all = [...view.root.querySelectorAll('svg *')].filter((e) => e.tagName.toLowerCase() !== 'g');
      if (all.length !== shapes.length) bad.push(`${id}: a shape that is not a path, rect or circle`);
      for (const s of shapes) {
        const tones = (s.getAttribute('class') ?? '').split(' ').filter(Boolean);
        // One tone each: a shape with none takes the SVG's "fill: none" and no stroke, so it vanishes.
        if (tones.length !== 1 || !TONES.includes(tones[0]!)) bad.push(`${id}: class "${tones.join(' ')}"`);
        // Colors come from the stylesheet alone, so a mark cannot stray from its good's palette.
        for (const attr of ['fill', 'stroke', 'style', 'opacity'])
          if (s.hasAttribute(attr)) bad.push(`${id}: its own ${attr}`);
        // The outline is 1.5 of 24; a line under 1.2 is less than a pixel at 20.
        const w = s.getAttribute('stroke-width');
        if (w !== null && Number(w) < 1.2) bad.push(`${id}: a ${w} line`);
      }
      view.unmount();
      view = null;
    }
    expect(bad).toEqual([]);
  });

  it('gives every mark a color of its own, in one place and in order', () => {
    const ids = colors().map((c) => c.id);
    expect(MARKS.filter((id) => !ids.includes(id))).toEqual([]);
    // No stale rule for a good that is gone, and none said twice.
    expect(ids.filter((id) => !MARKS.includes(id))).toEqual([]);
    expect(ids).toEqual([...new Set(ids)].sort());
    // styles/goods.css is the one home of the goods' colors.
    const ui = dirname(fileURLToPath(import.meta.url));
    const sheets = readdirSync(ui, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css'));
    expect(sheets).toContain(join('styles', 'goods.css'));
    for (const file of sheets.filter((f) => f !== join('styles', 'goods.css')))
      expect(source(`./${file}`), file).not.toMatch(/--good(-ink|-hi|-2)?:/);
  });

  it('lists the marks one sorted line each', () => {
    const ids = [...source('./goodIcons.tsx').matchAll(/^ {2}'?([a-z-]+)'?: \[.*\],$/gm)].map((m) => m[1]!);
    expect(ids).toEqual([...MARKS].sort());
  });

  it('outlines every mark in an ink that reads on every paper', () => {
    const { paper, light, deep } = papers();
    const weak: string[] = [];
    for (const { id, good, ink } of colors()) {
      const worst = Math.min(contrast(ink, paper), contrast(ink, light), contrast(ink, deep));
      if (worst < 4) weak.push(`${id}: outline ${worst.toFixed(2)} to 1 on the paper`);
      // Two tones, not one: the fill has to stand apart from its own outline.
      if (contrast(good, ink) < 2)
        weak.push(`${id}: fill ${contrast(good, ink).toFixed(2)} to 1 on its outline`);
    }
    expect(weak).toEqual([]);
  });

  it('keeps the top bar readable when a store sits easy: the mark holds and only its figure rests', () => {
    const css = source('./topbar/topbar.css');
    const theme = source('./theme.css');
    const color = (token: string) => rgb(new RegExp(`${token}: (#[0-9a-f]{6});`).exec(theme)![1]!);
    // A mark stands on its cream roundel at full strength, whatever the store: nothing dims it.
    expect(css).not.toMatch(/\.balance-chip\.easy \.good-icon/);
    const weak: string[] = [];
    for (const roundel of ['--roundel', '--roundel-lamp'])
      for (const { id, ink } of colors()) {
        if (!BAR_MARKS.includes(id)) continue;
        const seen = contrast(ink, color(roundel));
        if (seen < 3) weak.push(`${id}: ${seen.toFixed(2)} to 1 on ${roundel}`);
      }
    expect(weak).toEqual([]);
    // Its figure goes to the quiet lettering, which still reads as text on the enamel.
    const quiet = /\.balance-chip\.easy \.chip-amount \{\s*color: var\((--[a-z-]+)\);/.exec(css)![1]!;
    expect(contrast(color(quiet), color('--enamel'))).toBeGreaterThan(4.5);
    expect(
      contrast(color(`${quiet.replace('-soft', '')}-lamp-soft`), color('--enamel-lamp')),
    ).toBeGreaterThan(4.5);
  });
});
