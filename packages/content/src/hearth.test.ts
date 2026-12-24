// Hearth content: enough variety in every text, only placeholders the sim fills, no em
// dashes, and swatches the customize command can validate.
import { describe, expect, it } from 'vitest';
import { chroniclePhrases } from './chronicle';
import { achievements, chronicle, patterns, swatches, wishes } from './index';

const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const EM_DASH = /\u2014|\u2013/;
const BRITISH = /\b(colour|favour|honour|neighbour|centre|grey|travell|organis|realis)/i;

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
}

function clean(text: string, allowed: readonly string[], where: string): void {
  expect(text, where).not.toMatch(EM_DASH);
  expect(text, where).not.toMatch(BRITISH);
  expect(text.trim(), where).toBe(text);
  for (const p of placeholders(text)) expect(allowed, `${where}: {${p}}`).toContain(p);
}

describe('swatches', () => {
  it('cover every customization group with kebab-case ids unique within the group', () => {
    for (const group of ['wall', 'roof', 'roofMaterial', 'accent'] as const) {
      const ids = swatches.filter((s) => s.group === group).map((s) => s.id);
      expect(ids.length, group).toBeGreaterThanOrEqual(4);
      expect(new Set(ids).size, group).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(KEBAB);
    }
    for (const s of swatches) expect(s.token.length, s.id).toBeGreaterThan(0);
  });
});

describe('wishes', () => {
  it('have at least three ways to ask, three ways to thank and three digest lines', () => {
    for (const w of wishes) {
      expect(w.text.length, w.id).toBeGreaterThanOrEqual(3);
      expect(w.thanks.length, w.id).toBeGreaterThanOrEqual(3);
      expect(w.digest?.length ?? 0, w.id).toBeGreaterThanOrEqual(3);
      for (const t of w.text) clean(t, ['name', 'family', 'place', 'work', 'species'], w.id);
      // Letters are signed by the sim, so they do not name the writer themselves.
      for (const t of w.thanks) clean(t, ['family', 'place'], `${w.id} thanks`);
      for (const t of w.digest ?? []) clean(t, ['name', 'family'], `${w.id} digest`);
      for (const t of w.text) expect(t, w.id).toMatch(/\{name\}/);
      expect(w.reward.mood).toBeGreaterThan(0);
    }
  });
});

describe('the Chronicle', () => {
  const PARAMS: Record<string, string[]> = {
    achievement: ['achievement', 'description', 'credit'],
    // An anniversary kept two years earns its page at the back of the Town Book.
    'anniversary-page': ['page', 'place', 'text'],
    'first-of': ['good'],
    founding: ['season', 'founders'],
    // The County Show.
    show: ['show', 'rosettes', 'firsts'],
    'show-best': ['show', 'rosettes', 'firsts', 'prize'],
    'show-none': ['show'],
    'threat-dial': ['who', 'dial'],
    'household-arrived': ['family', 'place'],
    'household-left': ['family', 'place'],
    'master-lost': ['name', 'title', 'why'],
    'master-made': ['name', 'title', 'place'],
    'master-story': ['name', 'title', 'place'],
    'pattern-discovered': ['pattern', 'place', 'credit', 'flavor'],
    'season-summary': ['season', 'year', 'people', 'coins', 'pages', 'wishes', 'books'],
    'wishes-digest': ['wishes', 'examples'],
    // Lives, the rank-up and story characters.
    birth: ['child', 'parents'],
    'rank-up': ['proclamation', 'rank', 'credit'],
    seaside: ['name'],
    'story-arrived': ['name'],
    'story-finale': ['name'],
    wedding: ['a', 'b', 'when'],
    circus: ['place'],
    flood: ['place'],
    'trial-failed': ['trial'],
    'trial-passed': ['trial', 'charter'],
    'commission-done': ['commission', 'from'],
    // The town meeting.
    'bench-asked-for': ['where', 'who', 'other'],
    'custom-settled': ['custom', 'who', 'other'],
    'petition-put-off': ['title', 'season'],
    // The things that take two.
    'duet-bells': ['hands', 'thing', 'part'],
    'duet-bridge': ['hands', 'thing', 'part'],
    'duet-frame': ['hands', 'thing', 'part', 'foreman', 'n'],
    'duet-lamps': ['hands', 'thing', 'part', 'n'],
    'duet-oak': ['hands', 'thing', 'part', 'n'],
    festival: ['festival', 'stars', 'guests', 'place'],
    'first-boat': ['neighbor'],
    // The first picnic and the first tea party.
    'first-picnic': ['n', 'seat'],
    'first-tea': ['n', 'seat'],
    'renown-level': ['level'],
    'shop-opened': ['name', 'shop'],
    'first-sighting': ['species', 'place', 'credit'],
    'bandit-home': ['name'],
    'raid-held': ['side'],
    'raid-lost': ['side', 'stolen'],
    'raid-repelled': ['side', 'stolen'],
    wolves: ['place'],
    'guide-done': ['surveyor'],
    'guide-done-solo': ['surveyor'],
    // P1 (callings)
    calling: ['calling', 'credit'],
    'specialized-grew': ['building', 'level', 'more'],
    'specialized-shrank': ['building', 'level', 'why'],
    'town-book-page': ['page', 'place', 'text', 'credit'],
    'business-grew': ['business', 'level', 'hands'],
    'trade-called': ['business', 'trade', 'path', 'noun'],
    // Village projects
    'barn-dance': [],
    'project-cancelled': ['project', 'credit'],
    'project-done': ['project', 'hands'],
    'project-started': ['project', 'credit'],
    // The hand of undertakings: the season's name and the two cards it is made of.
    'season-named': ['a', 'b', 'name', 'season'],
    'writers-chapter': ['chapter'],
    // The season's riddle, kept between those who solved it.
    'riddle-kept': ['title', 'who'],
    // The era's first page.
    'era-began': ['era'],
    // Something that happened at a place, and is remembered there.
    remembered: ['place', 'what'],
  };

  it('has at least three variants per kind, using only the params its callers pass', () => {
    for (const c of chronicle) {
      // A kind whose page is written where it happens (a riddle's end) is one empty slot here.
      if (c.text.length === 1 && /^\{[a-z]+\}$/.test(c.text[0]!)) continue;
      expect(c.text.length, c.kind).toBeGreaterThanOrEqual(3);
      const allowed = [...(PARAMS[c.kind] ?? []), 'town', 'valley'];
      for (const t of c.text) clean(t, allowed, c.kind);
      // A credit reads "Ada and Bo, between them": it has to end its sentence.
      for (const t of c.text) if (t.includes('{credit}')) expect(t, c.kind).toMatch(/\{credit\}\./);
    }
  });

  it('has phrases for everything the sim stitches together', () => {
    for (const list of [
      chroniclePhrases.booksSurplus,
      chroniclePhrases.booksDeficit,
      chroniclePhrases.booksQuiet,
      chroniclePhrases.letterSignoff,
      chroniclePhrases.curiousPostscript,
      chroniclePhrases.awayDays,
      chroniclePhrases.awayQuiet,
      chroniclePhrases.atHome,
      chroniclePhrases.inTheOpen,
    ]) {
      expect(list.length).toBeGreaterThan(0);
      for (const t of list) clean(t, ['name', 'family', 'hint', 'days', 'building', 'n'], t);
    }
    expect(chroniclePhrases.numbers[12]).toBe('twelve');
  });
});

describe('patterns and achievements', () => {
  it('reveal hints in a fixed order and read cleanly', () => {
    const order = patterns.map((p) => p.hintOrder).sort((a, b) => a! - b!);
    // 21 to 28: the Town's seven pages and Old Town.
    expect(order).toEqual(Array.from({ length: 28 }, (_, i) => i + 1));
    for (const p of patterns) {
      clean(p.hint, [], p.id);
      clean(p.flavor, [], p.id);
      expect(p.flavor.endsWith('.'), p.id).toBe(true);
    }
    for (const a of achievements) {
      clean(a.description, [], a.id);
      expect(a.description.endsWith('.'), a.id).toBe(true);
    }
  });
});
