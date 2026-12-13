// Story characters and life lines (C4D): well-formed arcs, characters made of real species and
// compatible traits, letters that use only {town}, hints with no placeholders, and clean words.
import { describe, expect, it } from 'vitest';
import { type Condition, content, lifePhrases, stories } from './index';

/**
 * Counters one founder can never move. Four take a second seat (pieces or credit from two seats);
 * `plansApproved` takes a plan, and nobody can draw one since the Plans book left the interface.
 */
const PARTNER_ONLY: ReadonlySet<string> = new Set([
  'builtTogether',
  'gapsClosedEachSeat',
  'pagesTogether',
  'plansApproved',
  'togetherSites',
]);

/** True when every way to meet the condition runs through a partner-only counter. */
function needsPartner(cond: Condition): boolean {
  if ('all' in cond) return cond.all.some(needsPartner);
  if ('any' in cond) return cond.any.every(needsPartner);
  if ('count' in cond) return PARTNER_ONLY.has(cond.count.what) && (cond.count.atLeast ?? 0) > 0;
  return false;
}

const EM_DASH = /—|–/;
const BRITISH = /\b(colour|favour|honour|neighbour|centre|grey|travell|organis|realis|fulfil\b|whilst)/i;

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
}

function clean(text: string, allowed: readonly string[], where: string): void {
  expect(text, where).not.toMatch(EM_DASH);
  expect(text, where).not.toMatch(BRITISH);
  expect(text, where).not.toMatch(/ {2}/);
  for (const p of placeholders(text)) expect(allowed, `${where}: {${p}}`).toContain(p);
}

// C5.0: the I3 arcs are stubs until C5A (herbalist) and C5D (stonemason) write them; C5X drops this.
const STUBS = new Set(['herbalist', 'stonemason']);
const written = stories.filter((a) => !STUBS.has(a.id) || a.steps.length > 0);

describe('story arcs', () => {
  it('append new arcs after the I2 ones, so arc ids never move', () => {
    expect(stories.map((a) => a.id).slice(0, 3)).toEqual(['inventor', 'merchant', 'musician']);
    for (const a of stories) if (a.steps.length === 0) expect(STUBS.has(a.id), a.id).toBe(true);
  });

  it('have unique ids, four to six steps and a finale that gives something', () => {
    expect(new Set(stories.map((a) => a.id)).size).toBe(stories.length);
    for (const a of written) {
      expect(a.steps.length, a.id).toBeGreaterThanOrEqual(4);
      expect(a.steps.length, a.id).toBeLessThanOrEqual(6);
      expect(a.finale.unlock?.length ?? 0, a.id).toBeGreaterThan(0);
      for (const s of a.steps) expect(Object.keys(s.reward).length, a.id).toBeGreaterThan(0);
    }
  });

  it('are about real species with compatible traits and their own names', () => {
    const names = new Set<string>();
    for (const a of stories) {
      const c = a.character;
      expect(content.speciesById.has(c.species), a.id).toBe(true);
      expect(c.traits.length, a.id).toBe(3);
      for (const t of c.traits) {
        const def = content.traitById.get(t);
        expect(def, `${a.id} ${t}`).toBeDefined();
        for (const u of c.traits) expect(def!.clashes, `${a.id}: ${t} and ${u}`).not.toContain(u);
      }
      names.add(`${c.given} ${c.family}`);
      clean(c.bio, [], `${a.id} bio`);
    }
    expect(names.size).toBe(stories.length);
  });

  it('write letters that only use {town}, and hints that use nothing', () => {
    for (const a of written) {
      const letters = [a.hello, ...a.steps.map((s) => s.letter), a.finale.letter];
      for (const l of letters) {
        clean(l, ['town'], a.id);
        // A greeting, a body and a sign-off, one per line.
        expect(l.split('\n').length, a.id).toBeGreaterThanOrEqual(4);
      }
      expect(new Set(letters).size, a.id).toBe(letters.length);
      for (const s of a.steps) clean(s.hint, [], `${a.id} hint`);
    }
  });

  it('tells a goal that needs a partner from one with another way round', () => {
    const together: Condition = { count: { what: 'togetherSites', atLeast: 1 } };
    const plan: Condition = { count: { what: 'plansApproved', atLeast: 1 } };
    const gap: Condition = { count: { what: 'requestsFulfilled', atLeast: 1 } };
    expect(needsPartner(together)).toBe(true);
    expect(needsPartner(plan)).toBe(true);
    expect(needsPartner(gap)).toBe(false);
    expect(needsPartner({ all: [gap, together] })).toBe(true);
    expect(needsPartner({ any: [plan, gap] })).toBe(false);
    expect(needsPartner({ any: [plan, together] })).toBe(true);
    expect(needsPartner({ count: { what: 'builtTogether', atMost: 0 } })).toBe(false);
  });

  it('never ask one founder for a second pair of hands', () => {
    for (const a of stories) {
      expect(needsPartner(a.arrival), `${a.id} arrival needs a partner`).toBe(false);
      a.steps.forEach((s, i) => {
        const where = `${a.id} step ${i + 1}`;
        if (!s.solo) {
          expect(needsPartner(s.goal), `${where} needs a partner and has no solo goal`).toBe(false);
          return;
        }
        // A solo ask is for a step whose own goal needs a partner, and needs none itself.
        expect(needsPartner(s.goal), `${where} has a solo ask it does not need`).toBe(true);
        expect(needsPartner(s.solo.goal), `${where}: the solo goal needs a partner`).toBe(false);
        // The view's parts are the pair's, so a step told in parts has no solo ask.
        expect(s.parts, `${where} has parts and a solo ask`).toBeUndefined();
        clean(s.solo.hint, [], `${where} solo hint`);
        expect(s.solo.hint, where).not.toBe(s.hint);
      });
    }
  });
});

describe('life lines', () => {
  it('have variety and only the placeholders the sim fills', () => {
    const lists: [string, readonly string[], string[]][] = [
      ['couple', lifePhrases.couple, ['a', 'b', 'town']],
      ['movedIn', lifePhrases.movedIn, ['place']],
      ['together', lifePhrases.together, ['a', 'b', 'place']],
      ['apprentice', lifePhrases.apprentice, ['name', 'place']],
      ['trained', lifePhrases.trained, ['name', 'place']],
      ['retired', lifePhrases.retired, ['name', 'place']],
      ['charterReady', lifePhrases.charterReady, ['rank']],
      ['charterCrate.letter', lifePhrases.charterCrate.letter, ['candles', 'lanterns', 'nights', 'town']],
      ['charterCrate.none', lifePhrases.charterCrate.none, ['town']],
      ['charterCrate.news', lifePhrases.charterCrate.news, []],
    ];
    for (const [name, list, allowed] of lists) {
      expect(list.length, name).toBeGreaterThanOrEqual(
        name === 'charterReady' || name.startsWith('charterCrate') ? 1 : 2,
      );
      for (const t of list) clean(t, allowed, name);
    }
    for (const t of [lifePhrases.planApproved, lifePhrases.planPartly, lifePhrases.planNone]) {
      clean(t, ['who', 'plan', 'applied', 'skipped'], 'plans');
    }
    clean(lifePhrases.requestDone, ['what'], 'requests');
  });
});
