import { personLook, residentLook, SKIN_TONES } from '@qoti/art';
import { ResidentFlags, type ResidentView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON } from '@qoti/sim';
import { ERA_BEGAN, tickAtHour } from './eraMoment';
import { dressEra, eraDressDay, lookFamily, lookInput, type LookSource } from './lookInput';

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

describe("the era's clothes, household by household", () => {
  /** A valley whose Age of Steam began in the small hours of day 40, seen at noon on `day`. */
  const steam = (day: number): LookSource =>
    source({
      era: { value: { era: 'steam', since: 40 } },
      chronicle: { value: [{ kind: ERA_BEGAN, tick: tickAtHour(40, 3) }] },
      tick: { value: tickAtHour(day, 12) },
    });

  it('gives every household a day in the season after the moment, and no household the day itself', () => {
    const days = Array.from({ length: 300 }, (_, i) => eraDressDay(i + 1));
    expect(Math.min(...days)).toBe(1);
    expect(Math.max(...days)).toBe(DAYS_PER_SEASON);
    // A few households a day: no day takes more than a third of the valley.
    for (let d = 1; d <= DAYS_PER_SEASON; d++) {
      const n = days.filter((x) => x === d).length;
      expect(n, `day ${d}`).toBeGreaterThan(300 / DAYS_PER_SEASON / 2);
      expect(n, `day ${d}`).toBeLessThan(100);
    }
    expect(dressEra('steam', 0, 7)).toBe('old');
    expect(dressEra('steam', -1, 7)).toBe('old');
    expect(dressEra('steam', DAYS_PER_SEASON, 7)).toBe('steam');
    expect(dressEra('bright', 0, 7)).toBe('steam');
  });

  it('dresses a household in the Old Age until its day, and everyone in the new era a season on', () => {
    const r = resident({ householdId: 3 });
    const day = eraDressDay(3);
    expect(lookInput(steam(40), r).era).toBeUndefined();
    expect(lookInput(steam(40 + day - 1), r).era).toBeUndefined();
    expect(lookInput(steam(40 + day), r).era).toBe('steam');
    for (let h = 1; h <= 60; h++)
      expect(lookInput(steam(40 + DAYS_PER_SEASON), resident({ householdId: h })).era).toBe('steam');
    // A household changes together; one with no household goes by their own id.
    expect(lookInput(steam(40 + day), resident({ id: 99, householdId: 3 })).era).toBe('steam');
    const lodger = resident({ id: 99, householdId: 0 });
    expect(lookInput(steam(40 + eraDressDay(99) - 1), lodger).era).toBeUndefined();
    expect(lookInput(steam(40 + eraDressDay(99)), lodger).era).toBe('steam');
  });

  it('keeps the Old Age valley, and a source with no clock, in the Old Age', () => {
    expect(lookInput(source(), resident()).era).toBeUndefined();
    expect(
      lookInput(source({ era: { value: { era: 'old', since: 0 } }, tick: { value: 9e6 } }), resident()).era,
    ).toBeUndefined();
    expect(
      lookInput(source({ era: { value: { era: 'steam', since: 40 } } }), resident()).era,
    ).toBeUndefined();
  });

  it('is the one input the figure and the portrait share, so they change on the same day', () => {
    const r = resident({ householdId: 3, look: 4242 });
    const before = residentLook(lookInput(steam(40), r));
    const after = residentLook(lookInput(steam(40 + DAYS_PER_SEASON), r));
    expect(before).toEqual(residentLook(lookInput(source(), r)));
    expect(after).toEqual(residentLook({ ...lookInput(source(), r), era: 'steam' }));
  });
});
