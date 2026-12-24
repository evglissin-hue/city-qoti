// The small ones' calendar: who is about, by season, hour and weather, and what each looks like.
import { flyerParts, FLYERS, swimmerParts, SWIMMERS } from '@qoti/art';
import { describe, expect, it } from 'vitest';
import {
  broodOf,
  BUTTERFLIES,
  butterfliesOf,
  butterflyOf,
  crittersAbout,
  FLY,
  FLY_SHAPE,
  followSeed,
  SONGBIRDS,
  songbirdOf,
  SWIM,
} from './smallOnes';

describe('the small ones', () => {
  it('keep their hours, seasons and weather', () => {
    expect(crittersAbout(1, 12, 0, false).has('butterfly')).toBe(true);
    expect(crittersAbout(1, 12, 1, false).has('butterfly')).toBe(false);
    expect(crittersAbout(3, 12, 0, false).has('bee')).toBe(false);
    // The lamps' company is out on mild nights, never in winter.
    expect(crittersAbout(1, 22, 0, false).has('moth')).toBe(true);
    expect(crittersAbout(1, 22, 0, false).has('bat')).toBe(true);
    expect(crittersAbout(3, 22, 0, false).has('moth')).toBe(false);
    expect(crittersAbout(1, 12, 0, false).has('bat')).toBe(false);
    // Glow worms: the first week of summer, after dark.
    expect(crittersAbout(1, 22, 0, false, 2).has('glowworm')).toBe(true);
    expect(crittersAbout(1, 22, 0, false, 5).has('glowworm')).toBe(false);
    // Fish rise morning and evening; nothing swims on ice.
    expect(crittersAbout(1, 19, 0, false).has('fish')).toBe(true);
    expect(crittersAbout(1, 13, 0, false).has('fish')).toBe(false);
    for (const k of ['duck', 'swan', 'fish'] as const)
      expect(crittersAbout(0, 18, 0, true).has(k)).toBe(false);
  });

  it('have butterflies for every week of the warm half of the year, and none in winter', () => {
    for (let d = 0; d < 16; d++)
      expect(butterfliesOf(Math.floor(d / 6), (d % 6) + 1).length, `day ${d}`).toBeGreaterThan(0);
    for (let day = 1; day <= 6; day++) expect(butterfliesOf(3, day)).toEqual([]);
    expect(butterfliesOf(0, 1)).toContain('brimstone');
    expect(butterfliesOf(2, 3)).toContain('red admiral');
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add(butterflyOf(1, 4, i / 200));
    expect(seen.size).toBeGreaterThan(3);
    for (const k of seen) expect(butterfliesOf(1, 4)).toContain(BUTTERFLIES[k]);
    for (let i = 0; i < 100; i++)
      for (let s = 0; s < 4; s++) expect(SONGBIRDS[songbirdOf(s, i / 100)]).toBeTruthy();
  });

  it('have young on the water in spring, each a moment behind its mother', () => {
    let most = 0;
    for (let i = 0; i < 50; i++) most = Math.max(most, broodOf('duck', 0, 4, i / 50));
    expect(most).toBe(7);
    expect(broodOf('duck', 2, 4, 0.5)).toBe(0);
    expect(broodOf('swan', 0, 6, 0.5)).toBeGreaterThan(1);
    // The shader's clock runs 40 to a seed: the first follows closest, all behind.
    let last = 0.5;
    for (let j = 0; j < 7; j++) {
      const s = followSeed(0.5, j, 1.2, false);
      expect(s).toBeLessThan(last);
      expect((0.5 - s) * 40 * 1.2).toBeLessThan(1);
      last = s;
    }
  });

  it('are two batches, each shape in them whole and small', () => {
    const shapes = (g: ReturnType<typeof flyerParts>): Map<number, number> => {
      const who = g.getAttribute('who');
      const out = new Map<number, number>();
      for (let i = 0; i < who.count; i++) out.set(who.getX(i), (out.get(who.getX(i)) ?? 0) + 1 / 3);
      for (const k of ['position', 'normal', 'color', 'uv', 'hinge'])
        expect(g.getAttribute(k).count).toBe(who.count);
      return out;
    };
    const flyers = shapes(flyerParts());
    expect(flyers.size).toBe(FLYERS.length);
    for (const s of FLY_SHAPE) expect(flyers.get(s)).toBeGreaterThan(1);
    expect(FLY_SHAPE).toHaveLength(Object.keys(FLY).length);
    expect([...flyers.values()].reduce((a, b) => a + b)).toBeLessThan(520);
    const swimmers = shapes(swimmerParts());
    expect(swimmers.size).toBe(SWIMMERS.length);
    expect(swimmers.get(SWIM.duck)).toBeLessThan(480);
  });
});
