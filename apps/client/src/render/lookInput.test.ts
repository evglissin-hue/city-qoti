import { personLook, residentLook, SKIN_TONES } from '@qoti/art';
import { ResidentFlags, type ResidentView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { lookFamily, lookInput, type LookSource } from './lookInput';

const resident = (over: Partial<ResidentView> = {}): ResidentView => ({
  id: 12,
  given: 'Clover',
  family: 'Thistledown',
  species: 'rabbit',
  stage: 'adult',
  traits: [],
  householdId: 3,
  homeId: 4,
  jobId: 0,
  tier: 'settler',
  wishId: 0,
  moodBand: 3,
  bond: 0,
  look: 77,
  flags: 0,
  ...over,
});

const source = (over: Partial<LookSource> = {}): LookSource => ({
  buildings: new Map([[9, { def: 'bakery' }]]),
  stories: new Map([['clockmaker', { arc: 'clockmaker', residentId: 40 }]]),
  ...over,
});

describe('lookInput (P9K)', () => {
  it('carries who they are: id, names, folk, look seed, stage and tier', () => {
    expect(lookInput(source(), resident())).toEqual({
      species: 'rabbit',
      look: 77,
      stage: 'adult',
      id: 12,
      family: 'Thistledown',
      given: 'Clover',
      tier: 'settler',
    });
  });

  it('names the workplace by its building def, so work clothes and hats follow the trade', () => {
    const who = lookInput(source(), resident({ jobId: 9 }));
    expect(who.job).toBe('bakery');
    expect(residentLook(who).extras.some((e) => e.kind === 'hat:baker')).toBe(true);
    // A job at a building the mirror does not hold yet is no job at all.
    expect(lookInput(source(), resident({ jobId: 99 })).job).toBeUndefined();
  });

  it("dresses a story character in their arc's outfit, or the folk's when the story is not in view", () => {
    const story = resident({ id: 40, species: 'mouse', flags: ResidentFlags.story });
    expect(lookInput(source(), story).story).toBe('clockmaker');
    expect(lookInput(source({ stories: new Map() }), story).story).toBe(true);
    expect(lookInput(source(), resident()).story).toBeUndefined();
  });

  it('keeps a face through a wedding: the look runs in their own family name, a child of a double name takes the first', () => {
    expect(lookFamily('Burrows')).toBe('Burrows');
    expect(lookFamily('Burrows-Quill')).toBe('Burrows');
    const parent = lookInput(source(), resident({ family: 'Burrows' }));
    const child = lookInput(source(), resident({ id: 13, family: 'Burrows-Quill', stage: 'child' }));
    expect(child.family).toBe(parent.family);
  });

  it('gives kin a skin tone within a step of the family tone, for every family name tried', () => {
    for (const family of [
      'Burrows',
      'Quill',
      'Thistledown',
      'Fenwick',
      'Applewhite',
      'Pendle',
      'Reed',
      'Marsh',
    ]) {
      const tones = new Set<number>();
      for (let id = 1; id <= 40; id++) {
        const who = lookInput(source(), resident({ id, family, look: id * 13 }));
        const look = residentLook(who);
        // The figure's look and the person's own look are the same function's answer.
        expect(look.skin).toBe(personLook(id, family, 'adult', 'Clover').skin);
        tones.add(SKIN_TONES.indexOf(look.skin));
      }
      const at = [...tones].sort((a, b) => a - b);
      expect(at[at.length - 1]! - at[0]!).toBeLessThanOrEqual(2);
    }
  });
});
