import { content } from '@qoti/content';
import { createWorld, defaultSettings, generateValley, LEAN_IDS, valleyNameFor } from '@qoti/sim';
import { normalizeSettings } from '@qoti/protocol';
import { describe, expect, it } from 'vitest';
import { createBody, type NewValleyForm } from './actions';
import { leanCopy } from './leanCopy';
import { dealAround, dealValleys, OFFERED } from './picker';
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

  it('says how to found a valley with no lean, in words no lean is named by', () => {
    expect(leanCopy.plainNote).toContain('an ordinary valley, no lean');
    // The player's chair, P12: "a plain seed" sat under a card headed PLAIN. No note under the cards
    // uses a lean's name as an everyday word.
    for (const lean of content.leans)
      for (const text of [leanCopy.plainNote, leanCopy.pickedNote, leanCopy.deal, leanCopy.pickHeading])
        expect(text.toLowerCase()).not.toMatch(new RegExp(`\\b${lean.name.toLowerCase()}\\b`));
    expect(leanCopy.knownFor(['Honey', 'Cider', 'Jam'])).toBe('Known for honey, cider, and jam');
    for (const text of [leanCopy.plainNote, leanCopy.pickedNote, leanCopy.deal, leanCopy.pickHeading])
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
