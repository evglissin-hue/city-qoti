// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import {
  folkColor,
  HAIR_GREY,
  HAIR_STYLES,
  HAIR_WHITE,
  HAT_KINDS,
  residentLook,
  SPECIES_IDS,
  type ResidentLookInput,
} from '@qoti/art';
import { content } from '@qoti/content';
import { h, render } from 'preact';
import { describe, expect, it } from 'vitest';
import { frameOf, hatOf, Portrait } from './Portrait';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

function draw(who: ResidentLookInput, size = 64, mood = 3): SVGElement {
  const root = document.createElement('div');
  render(h(Portrait, { who, size, mood }), root);
  return root.querySelector('svg.portrait')!;
}

const fill = (svg: Element, part: string) => svg.querySelector(`[data-part="${part}"]`)?.getAttribute('fill');

/** Someone the look function makes with these traits, searched by id (the same search a valley makes). */
function find(
  test: (who: ResidentLookInput) => boolean,
  base: Partial<ResidentLookInput> = {},
): ResidentLookInput {
  for (let id = 1; id < 20000; id++) {
    const who: ResidentLookInput = {
      species: SPECIES_IDS[id % SPECIES_IDS.length]!,
      look: id * 31,
      stage: 'adult',
      id,
      family: ['Burrows', 'Quill', 'Reed', 'Marsh', 'Fenwick'][id % 5]!,
      ...base,
    };
    if (test(who)) return who;
  }
  throw new Error('nobody like that');
}

const noHat = (who: ResidentLookInput) => !residentLook(who).extras.some((e) => e.kind.startsWith('hat:'));

describe("Portrait (P9K): a person, from the figure's own look", () => {
  it('takes skin, hair, shirt and the neckerchief from residentLook, the function the figure calls', () => {
    for (let i = 0; i < 40; i++) {
      const who: ResidentLookInput = {
        species: SPECIES_IDS[i % 7]!,
        look: 1000 + i * 17,
        stage: ['child', 'young', 'adult', 'elder'][i % 4],
        id: 500 + i,
        family: ['Burrows', 'Quill', 'Reed'][i % 3],
        given: 'Hazel',
      };
      const look = residentLook(who);
      const svg = draw(who);
      expect(fill(svg, 'skin')).toBe(hex(look.skin));
      expect(fill(svg, 'cloth')).toBe(hex(look.cloth));
      const hairs = [...svg.querySelectorAll('[data-part="hair"]')].map((e) => e.getAttribute('fill'));
      expect(hairs).toContain(hex(look.hair));
      const neck = svg.querySelector('[data-part="neck"] path')!;
      expect(neck.getAttribute('fill')).toBe(hex(folkColor(who.species)));
      expect(svg.getAttribute('data-style')).toBe(look.hairStyle);
    }
  });

  it('draws each of the six heads of hair differently, and a thinning crown as its own', () => {
    const shapes = new Map<string, string>();
    for (const style of HAIR_STYLES) {
      const who = find((w) => {
        const l = residentLook(w);
        return l.hairStyle === style && !l.bald && noHat(w) && l.build === 'middling';
      });
      const svg = draw(who);
      const hair = [...svg.querySelectorAll('[data-part="hair"], [data-part="bun"], [data-part="braid"]')]
        .map((e) => e.outerHTML.replace(/fill="#[0-9a-f]{6}"/g, ''))
        .join('');
      expect(hair.length).toBeGreaterThan(0);
      shapes.set(style, hair);
    }
    expect(new Set(shapes.values()).size).toBe(HAIR_STYLES.length);
    const bald = find((w) => residentLook(w).bald && noHat(w));
    const baldHair = [...draw(bald).querySelectorAll('[data-part="hair"]')].map((e) => e.outerHTML).join('');
    for (const s of shapes.values()) expect(baldHair).not.toBe(s);
  });

  it('gives a beard and a mustache their own shapes', () => {
    const beard = draw(find((w) => residentLook(w).beard === 'beard'));
    const stache = draw(find((w) => residentLook(w).beard === 'mustache'));
    const none = draw(find((w) => residentLook(w).beard === 'none'));
    expect(beard.querySelector('[data-part="beard"]')).not.toBeNull();
    expect(stache.querySelector('[data-part="mustache"]')).not.toBeNull();
    expect(none.querySelector('[data-part="beard"], [data-part="mustache"]')).toBeNull();
  });

  it('draws every hat kind, each its own shape, and the everyday hat a resident wears', () => {
    const f = frameOf(residentLook(find(() => true)), 'adult');
    const marks = new Set<string>();
    for (const kind of HAT_KINDS) {
      const root = document.createElement('div');
      render(h('svg', null, hatOf(kind, 0x886644, f, false)), root);
      const g = root.querySelector('[data-part="hat"]')!;
      expect(g.getAttribute('data-hat')).toBe(kind);
      expect(g.children.length).toBeGreaterThan(1);
      marks.add(g.innerHTML);
    }
    expect(marks.size).toBe(HAT_KINDS.length);
    const baker = find(() => true, { job: 'bakery' });
    expect(draw(baker).querySelector('[data-part="hat"]')?.getAttribute('data-hat')).toBe('baker');
    const patron = find(() => true, { tier: 'patron' });
    expect(draw(patron).querySelector('[data-part="hat"]')?.getAttribute('data-hat')).toBe('top');
  });

  it('draws a child smaller and rounder than the adult they grow into, and an elder grey or white', () => {
    const base = { species: 'otter', look: 321, id: 77, family: 'Reed', given: 'Wade' };
    const child = draw({ ...base, stage: 'child' });
    const adult = draw({ ...base, stage: 'adult' });
    expect(child.querySelector('[data-part="skin"]')!.getAttribute('d')).not.toBe(
      adult.querySelector('[data-part="skin"]')!.getAttribute('d'),
    );
    expect(child.querySelector('[data-part="cloth"]')!.getAttribute('d')).not.toBe(
      adult.querySelector('[data-part="cloth"]')!.getAttribute('d'),
    );
    for (let id = 1; id < 30; id++) {
      const who = { ...base, id, stage: 'elder' };
      expect([hex(HAIR_GREY), hex(HAIR_WHITE)]).toContain(hex(residentLook(who).hair));
      const svg = draw(who);
      const hairs = [...svg.querySelectorAll('[data-part="hair"]')].map((e) => e.getAttribute('fill'));
      for (const c of hairs) if (c) expect([hex(HAIR_GREY), hex(HAIR_WHITE)]).toContain(c);
    }
  });

  it('keeps a quiet mouth for every mood, no blush and no catchlights, at list size and card size', () => {
    const who = find(() => true);
    const mouths = new Set<string>();
    for (const size of [26, 64])
      for (let mood = 0; mood <= 4; mood++) {
        const svg = draw(who, size, mood);
        mouths.add(`${size}:${svg.querySelector('[data-part="mouth"]')!.getAttribute('d')}`);
        for (const c of svg.querySelectorAll('circle, ellipse'))
          expect(['#fff', '#ffffff', '#e89a8c']).not.toContain(c.getAttribute('fill'));
      }
    // Up, flat, down at each size.
    expect(mouths.size).toBe(6);
  });

  it('says the folk, never the species, to a screen reader', () => {
    for (const sp of content.species) {
      const svg = draw({ species: sp.id, look: 5, id: 5, family: 'Reed' });
      expect(svg.getAttribute('aria-label')).toBe(`One of the ${sp.plural}`);
    }
  });

  it('leaves no animal face in the portrait: no species table, ears, muzzle or whiskers', () => {
    const src = readFileSync(`${process.cwd()}/apps/client/src/ui/Portrait.tsx`, 'utf8');
    expect(src).not.toMatch(/\bLOOKS\b|muzzle|whisker|snout|\bfur\b|\bpaw/i);
    for (const sp of SPECIES_IDS) expect(src).not.toMatch(new RegExp(`\\b${sp}\\s*:`));
  });
});
