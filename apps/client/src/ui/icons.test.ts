// @vitest-environment happy-dom
// The pictograms are written in a small language of their own (icons.tsx). A slip in one draws
// nothing, or a line to nowhere, and no type catches it: this draws every one.
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { Glyph, iconIds, toolIcon } from './icons';
import { mount, type Mounted } from './test/dom';

const css = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
const pictograms = css('./styles/pictograms.css');
const paints = new Set([...css('./theme.css').matchAll(/--paint-([a-z]+):/g)].map((m) => m[1]!));

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

/** Every coordinate-bearing number in a path, and the letters between them. */
const wellFormed = (d: string) =>
  /^M/.test(d) && !/NaN|undefined|[@#^|]/.test(d) && !/[^\d\s.,\-a-zA-Z]/.test(d);

describe('the pictograms', () => {
  it('all draw, every layer a whole path', async () => {
    view = await mount(
      h('div', null, ...iconIds.map((id) => h('p', { id: `icon-${id}` }, h(Glyph, { id })))),
    );
    const wrong: string[] = [];
    for (const id of iconIds) {
      const paths = [...document.querySelectorAll(`#icon-${CSS.escape(id)} path`)];
      if (paths.length === 0) wrong.push(`${id}: nothing drawn`);
      for (const p of paths)
        if (!wellFormed(p.getAttribute('d') ?? '')) wrong.push(`${id}: ${p.getAttribute('d')}`);
    }
    expect(wrong).toEqual([]);
  });

  it('only use the paints the theme mixes, and words the stylesheet knows', async () => {
    view = await mount(
      h('div', null, ...iconIds.map((id) => h('p', { id: `icon-${id}` }, h(Glyph, { id })))),
    );
    const wrong = new Set<string>();
    for (const path of document.querySelectorAll('path')) {
      for (const cls of path.classList) {
        const paint = /^of-(.+)$/.exec(cls)?.[1];
        const known = paint ? paint === 'ink' || paints.has(paint) : true;
        if (!known || !pictograms.includes(`.${cls}`)) wrong.add(cls);
      }
    }
    expect([...wrong]).toEqual([]);
  });

  it('come by a tool id, or by the icon the tool names', () => {
    expect(toolIcon('lane', 'cart')).toBe(toolIcon('cart', 'cart'));
    expect(toolIcon('terrain', 'earthworks')).toBe(toolIcon('earthworks', 'earthworks'));
    expect(toolIcon('nothing', 'no such icon')).toBeNull();
  });
});
