// The Town's pages in a scripted Town: the engine finds all seven from Town rank, each site is a
// place with seats and its kind, each page's closest attempt reads in words, the Town's pages are
// hinted first, and a curious resident's letter only names a page of a rank the town has reached.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { hintOrderFor, refillHints, runPatterns } from '../../src/systems/hearth/patterns/engine';
import { patternProgress } from '../../src/systems/hearth/patterns/progress';
import { thankYouLetter } from '../../src/systems/hearth/wishes';
import { buildPlaces } from '../../src/systems/places/build';
import { createTickCtx } from '../../src/turn';
import { hamletFixture } from '../fixtures/hamlet';
import { settle, standardWorld } from './helpers';
import {
  allotmentsScene,
  arcadeScene,
  bandstandScene,
  festivalScene,
  quietScene,
  riversideScene,
  sanctuaryScene,
} from './townScenes';

const TOWN_PAGES = [
  'allotments',
  'arcade-street',
  'bandstand-on-green',
  'festival-ground',
  'old-tree-sanctuary',
  'quiet-lane',
  'riverside-steps',
];

function town(): WorldState {
  const w = standardWorld();
  w.charter.rank = 'town';
  return w;
}

/** Every page's scene in one town, each whole. */
function scriptedTown(): WorldState {
  const w = town();
  arcadeScene(w);
  quietScene(w);
  festivalScene(w);
  allotmentsScene(w);
  riversideScene(w);
  bandstandScene(w);
  sanctuaryScene(w);
  settle(w);
  return w;
}

describe('the Town pages in a scripted Town', () => {
  it('finds all seven, once each, and unlocks their pieces', () => {
    const w = scriptedTown();
    const result = runPatterns(w, createTickCtx(w));
    for (const id of TOWN_PAGES) expect(result.discovered, id).toContain(id);
    for (const id of TOWN_PAGES)
      expect(
        w.hearth.sites.filter((s) => s.pattern === id),
        id,
      ).toHaveLength(1);
    for (const id of TOWN_PAGES)
      for (const piece of content.patternById.get(id)!.unlocks)
        expect(w.hearth.unlocked, id).toContain(piece);
    // A second pass finds the same sites and discovers nothing more.
    const again = runPatterns(w, createTickCtx(w));
    expect(again).toEqual({ added: 0, removed: 0, discovered: [] });
  });

  it('looks for none of them before Town rank', () => {
    const w = scriptedTown();
    w.charter.rank = 'village';
    runPatterns(w, createTickCtx(w));
    expect(w.hearth.sites.filter((s) => TOWN_PAGES.includes(s.pattern))).toHaveLength(0);
  });

  it('makes each site a place with its seats and its kind', () => {
    const w = scriptedTown();
    runPatterns(w, createTickCtx(w));
    const { places } = buildPlaces(w);
    const byPage = new Map(places.filter((p) => p.source === 'site').map((p) => [p.def, p]));
    const kinds: [string, string][] = [
      ['allotments', 'sit'],
      ['arcade-street', 'walk'],
      ['bandstand-on-green', 'meet'],
      ['festival-ground', 'meet'],
      ['old-tree-sanctuary', 'sit'],
      ['quiet-lane', 'walk'],
      ['riverside-steps', 'view'],
    ];
    for (const [id, kind] of kinds) {
      const place = byPage.get(id);
      expect(place, id).toBeDefined();
      expect(place!.kinds, id).toContain(kind);
      // Arcade Street is a stroll past the shopfronts: no seats, strollers' room instead.
      if (id === 'arcade-street') expect(place!.standing, id).toBeGreaterThan(0);
      else expect(place!.seats, id).toBeGreaterThan(0);
    }
  });
});

describe('the Town pages closest attempts', () => {
  it('each page not found says in words what it still wants', () => {
    const w = town();
    arcadeScene(w, { gap: 2 });
    quietScene(w, { homes: 3 });
    festivalScene(w, { seats: 3 });
    allotmentsScene(w, { barrel: false });
    riversideScene(w, { raised: false });
    bandstandScene(w, { trees: 1 });
    sanctuaryScene(w, { flowers: 2 });
    settle(w);
    const wants = new Map(patternProgress(w).map((p) => [p.pattern, p.wants.join(' ')]));
    expect(wants.get('arcade-street')).toContain('1 more building with an arcade');
    expect(wants.get('quiet-lane')).toContain('1 more front door opening onto it');
    expect(wants.get('festival-ground')).toContain('1 more seat on the lawn or at its edge');
    expect(wants.get('allotments')).toContain('a rain barrel within three steps of a bed');
    expect(wants.get('riverside-steps')).toContain('raise the ground');
    expect(wants.get('bandstand-on-green')).toContain('1 more grown tree');
    expect(wants.get('old-tree-sanctuary')).toContain('1 more patch of wildflowers');
  });

  it('a page found is no longer explained', () => {
    const w = scriptedTown();
    runPatterns(w, createTickCtx(w));
    const left = patternProgress(w).map((p) => p.pattern);
    for (const id of TOWN_PAGES) expect(left).not.toContain(id);
  });
});

describe('hints for the Town', () => {
  it('from Town rank the Town pages come first; a Village hears its own as before', () => {
    const t = town();
    refillHints(t, null);
    expect(t.hearth.hints).toEqual(['arcade-street', 'quiet-lane', 'festival-ground']);
    const v = standardWorld();
    v.charter.rank = 'village';
    refillHints(v, null);
    expect(v.hearth.hints).toEqual(['well-gathering-place', 'tree-place', 'kitchen-garden']);
  });

  it('makes room for the Town pages when three old hints are still up, and keeps the oldest', () => {
    const old = ['well-gathering-place', 'tree-place', 'kitchen-garden'];
    const t = town();
    t.hearth.hints = [...old];
    const ctx = createTickCtx(t);
    refillHints(t, ctx);
    expect(t.hearth.hints).toEqual(['well-gathering-place', 'arcade-street', 'quiet-lane']);
    // Every seat hears of the two that went down as well as the two that came up.
    const told = ctx.events.map((e) => (e.e === 'pattern.updated' ? [e.p.id, e.p.hinted] : []));
    expect(told).toEqual([
      ['kitchen-garden', false],
      ['tree-place', false],
      ['arcade-street', true],
      ['quiet-lane', true],
    ]);
    ctx.events.length = 0;
    refillHints(t, ctx);
    expect(ctx.events).toEqual([]);
    // A Village keeps its three.
    const v = standardWorld();
    v.charter.rank = 'village';
    v.hearth.hints = [...old];
    refillHints(v, null);
    expect(v.hearth.hints).toEqual(old);
  });

  it('brings the old hints back as the Town runs out of pages of its own', () => {
    const t = town();
    const own = content.patterns.filter((p) => p.rank === 'town').map((p) => p.id);
    const found = (ids: string[]) =>
      ids.map((pattern) => ({ pattern, tick: 0, seat: 0 as const, together: false, anchor: 0 }));
    t.hearth.hints = ['well-gathering-place', 'tree-place', 'kitchen-garden'];
    // One Town page left takes one place of the three; none left takes none.
    t.hearth.discovered = found(own.filter((id) => id !== 'allotments'));
    refillHints(t, null);
    expect(t.hearth.hints).toEqual(['well-gathering-place', 'tree-place', 'allotments']);
    t.hearth.discovered = found(own);
    refillHints(t, null);
    expect(t.hearth.hints).toHaveLength(3);
    expect(t.hearth.hints.slice(0, 2)).toEqual(['well-gathering-place', 'tree-place']);
    expect(own).not.toContain(t.hearth.hints[2]);
  });

  it('offers only pages of a rank the town has reached', () => {
    const v = standardWorld();
    v.charter.rank = 'village';
    expect(hintOrderFor(v).every((p) => p.rank !== 'town')).toBe(true);
    expect(hintOrderFor(town()).length).toBe(content.patterns.length);
  });

  it("a curious resident's letter never names a page the town has not reached", () => {
    const f = hamletFixture();
    const s = f.state;
    const hamlet = content.patterns.filter((p) => p.rank === 'hamlet');
    // Every Hamlet page but the three the Book shows is found: the next in plain order is the Village's.
    s.hearth.hints = hamlet.slice(0, 3).map((p) => p.id);
    s.hearth.discovered = hamlet
      .slice(3)
      .map((p) => ({ pattern: p.id, tick: 0, seat: 0 as const, together: false, anchor: 0 }));
    const pippa = s.residents.find((r) => r.given === 'Pippa')!;
    expect(pippa.traits).toContain('curious');
    const letter = thankYouLetter(
      s,
      createTickCtx(s),
      pippa,
      content.wishById.get('tree-by-my-window')!,
      undefined,
    );
    for (const p of content.patterns.filter((x) => x.rank !== 'hamlet')) {
      const hint = p.hint.charAt(0).toLowerCase() + p.hint.slice(1);
      expect(letter, p.id).not.toContain(hint);
    }
    const first = content.patternById.get(s.hearth.hints[0]!)!.hint;
    expect(letter).toContain(first.charAt(0).toLowerCase() + first.slice(1));
  });
});
