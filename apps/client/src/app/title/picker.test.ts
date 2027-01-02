import { content } from '@qoti/content';
import { createWorld, defaultSettings, generateValley, LEAN_IDS, valleyNameFor } from '@qoti/sim';
import { normalizeSettings } from '@qoti/protocol';
import { describe, expect, it } from 'vitest';
import { hasGoodIcon } from '../../ui/goodIcons';
import { iconIds } from '../../ui/icons';
import { createBody, type NewValleyForm } from './actions';
import { leanCopy } from './leanCopy';
import { EMBLEMS, ORDINARY_EMBLEM, PICTURES, SURVEY_MARKS } from './kinds';
import { dealAround, dealValleys, offerFor, OFFERED, wordsFor } from './picker';
import { cardInput } from './valleyCardInput';

const form = (over: Partial<NewValleyForm> = {}): NewValleyForm => ({
  seed: '',
  town: '',
  creative: false,
  economy: 'standard',
  threat: 'standard',
  guide: true,
  ...over,
});

const stepTitle = (id: string) => content.guide.steps.find((s) => s.id === id)!.title;

/** A fixed sequence for the deal's shuffle, and seeds counted up. */
function dealer() {
  let r = 0;
  let n = 0;
  return {
    rand: () => (r = (r * 9301 + 49297) % 233280) / 233280,
    seed: () => `card-${n++}`,
  };
}

describe('P12H: the three valleys on offer', () => {
  it('always offers three that differ in lean, with the name the sim gives the seed', () => {
    const d = dealer();
    for (let k = 0; k < 40; k++) {
      const offers = dealValleys(d.seed, d.rand);
      expect(offers).toHaveLength(OFFERED);
      expect(new Set(offers.map((o) => o.lean)).size).toBe(OFFERED);
      for (const o of offers) {
        expect(LEAN_IDS).toContain(o.lean);
        expect(o.name).toBe(valleyNameFor(o.seed));
        expect(o.line.startsWith(`${o.name}: `)).toBe(true);
        expect(o.line).not.toMatch(/\u2014|!|\{valley\}/);
        expect(o.goods.length).toBe(content.leanById.get(o.lean)!.goods.length);
      }
    }
  });

  it('deals every lean in time', () => {
    const d = dealer();
    const seen = new Set<string>();
    for (let k = 0; k < 20; k++) for (const o of dealValleys(d.seed, d.rand)) seen.add(o.lean);
    expect([...seen].sort()).toEqual([...LEAN_IDS].sort());
  });

  it('keeps the valley picked first when the step is opened again', () => {
    const d = dealer();
    const offers = dealAround({ seed: 'kept', lean: 'shrine' }, d.seed, d.rand);
    expect(offers[0]).toMatchObject({ seed: 'kept', lean: 'shrine' });
    expect(new Set(offers.map((o) => o.lean)).size).toBe(OFFERED);
  });

  it('never lays two valleys of one name side by side, kept one and all', () => {
    const d = dealer();
    for (let k = 0; k < 200; k++) {
      const offers = dealValleys(d.seed, d.rand);
      expect(new Set(offers.map((o) => o.name)).size).toBe(OFFERED);
      const again = dealAround(offers[1]!, d.seed, d.rand);
      expect(again[0]).toEqual(offers[1]);
      expect(new Set(again.map((o) => o.name)).size).toBe(OFFERED);
      expect(new Set(again.map((o) => o.lean)).size).toBe(OFFERED);
    }
    // A dealer with a single seed up his sleeve still deals three, and does not go round for ever.
    expect(dealValleys(() => 'only', d.rand)).toHaveLength(OFFERED);
  });

  it('has a kind, an emblem, a picture and a first thing to do for every lean', () => {
    for (const lean of LEAN_IDS) {
      const o = offerFor('card-1', lean);
      const words = wordsFor(o);
      expect(words.kind, lean).toBe(leanCopy.kinds[lean]);
      expect(words.kind.endsWith('village'), lean).toBe(true);
      expect(PICTURES[lean], lean).toMatch(/\.webp/);
      expect(iconIds, lean).toContain(EMBLEMS[lean]);
      expect(
        [words.good, words.mind].every((t) => t.length > 20),
        lean,
      ).toBe(true);
      // The first days guide's own first three, by their titles, after what the first family asks for.
      const steps = content.guide.lists![lean]!.slice(1, 4).map((id) => stepTitle(id));
      expect(words.first, lean).toEqual(steps);
    }
    expect(iconIds).toContain(ORDINARY_EMBLEM);
    for (const icon of Object.values(SURVEY_MARKS))
      expect(icon.startsWith('good:') ? hasGoodIcon(icon.slice(5)) : iconIds.includes(icon), icon).toBe(true);
  });

  it('reads an ordinary valley out until one is picked, in words no lean is named by', () => {
    const words = wordsFor(null);
    expect(words.lean).toBeUndefined();
    expect(words.kind).toBe('An ordinary valley');
    expect(words.first).toEqual(content.guide.lists!.ordinary!.slice(1, 4).map((id) => stepTitle(id)));
    expect(leanCopy.firstThings(['Build a fishery', 'Lay a path to the water', 'Set out a bench'])).toBe(
      'Build a fishery, then lay a path to the water, then set out a bench.',
    );
    // The player's chair, P12: "a plain seed" sat under a card headed PLAIN. Nothing said of the
    // ordinary valley uses a lean's name as an everyday word.
    const { kind, name, good, mind } = leanCopy.ordinary;
    for (const lean of content.leans)
      for (const text of [kind, name, mind, leanCopy.deal, leanCopy.pickHeading])
        expect(text.toLowerCase()).not.toMatch(new RegExp(`\\b${lean.name.toLowerCase()}\\b`));
    expect(leanCopy.knownFor(['Honey', 'Cider', 'Jam'])).toBe('Known for honey, cider, and jam');
    for (const text of [kind, name, good, mind, leanCopy.deal, leanCopy.pickHeading])
      expect(text).not.toMatch(/\u2014|!/);
  });
});

describe('P12H: the picked valley reaches the sim', () => {
  it('carries the seed and the lean through createBody and the protocol into the settings', () => {
    const body = createBody(form({ seed: 'card-7', lean: 'garden' }));
    expect(body.seed).toBe('card-7');
    expect(body.settings.lean).toBe('garden');
    const settings = normalizeSettings(body.settings);
    expect(settings.lean).toBe('garden');
    const world = createWorld(body.seed!, settings);
    expect(world.settings.lean).toBe('garden');
    // The valley founded is the card's: the map the card painted from.
    const card = cardInput(generateValley('card-7', { ...defaultSettings(), lean: 'garden' }));
    expect(world.map.height).toEqual(card.heights);
    expect(world.map.water).toEqual(card.water);
    expect(world.map.terrain).toEqual(card.terrain);
    expect(card.roofs).toHaveLength(1);
  });

  it('founds a plain seed with no lean: typed, or left to chance', () => {
    expect('lean' in createBody(form({ seed: 'typed' })).settings).toBe(false);
    expect('lean' in createBody(form()).settings).toBe(false);
    // A lean with no seed (none on offer) founds nothing leaned either.
    expect('lean' in createBody(form({ lean: 'river' })).settings).toBe(false);
  });
});
