// Homes by the hour: shutters by the hour and the storm, washing by the hour, the weather and
// the season, wash days that take turns, and weathering by age from the shared Mirror.
import type { BuildingView } from '@qoti/sim';
import { PerspectiveCamera } from 'three';
import { DOORS_AJAR } from '@qoti/art';
import { describe, expect, it } from 'vitest';
import { createWorldEnv } from './env';
import {
  ajarShare,
  AGE_OLD,
  AGE_SETTLED,
  homeAges,
  homeUniforms,
  NIGHT_SHUT,
  setHomeShares,
  shutterShare,
  washDay,
  washingShare,
  type WashWeather,
} from './homes';

const FINE: WashWeather = { wet: 0, storm: 0, snowfall: 0, fog: 0, overcast: 0 };

describe('shutters by the hour (P5F)', () => {
  it('are open by day and through the lamplit evening, close at bedtime and open after dawn', () => {
    for (const h of [8.5, 10, 13, 17, 18.5, 20, 21.5]) expect(shutterShare(h), `${h}`).toBe(0);
    expect(shutterShare(23)).toBeGreaterThan(0);
    expect(shutterShare(23)).toBeLessThan(NIGHT_SHUT);
    for (const h of [0, 3, 5]) expect(shutterShare(h), `${h}`).toBeCloseTo(NIGHT_SHUT, 6);
    expect(shutterShare(6.5)).toBeGreaterThan(0);
    expect(shutterShare(6.5)).toBeLessThan(NIGHT_SHUT);
    // Closing is steady through dusk, opening steady through dawn.
    for (let h = 21.75; h < 23.75; h += 0.25)
      expect(shutterShare(h + 0.25)).toBeGreaterThanOrEqual(shutterShare(h));
    for (let h = 5.5; h < 8; h += 0.25) expect(shutterShare(h + 0.25)).toBeLessThanOrEqual(shutterShare(h));
  });

  it('a few night owls keep theirs open, and a storm shuts every one, day or night', () => {
    expect(NIGHT_SHUT).toBeLessThan(1);
    for (const h of [3, 11, 15, 21]) expect(shutterShare(h, 1)).toBe(1);
  });

  it('a hot afternoon shuts some against the sun', () => {
    expect(shutterShare(14.5, 0, 1)).toBeGreaterThan(0.2);
    expect(shutterShare(10, 0, 1)).toBe(0);
  });
});

describe('doors ajar on a warm evening', () => {
  const fine = { wet: 0, storm: 0, snowfall: 0, fog: 0, overcast: 0 };

  it('stand open from the end of the working day until the first households go up', () => {
    expect(ajarShare(19, 1, fine)).toBeCloseTo(DOORS_AJAR, 3);
    expect(ajarShare(23, 1, fine)).toBe(0);
    expect(ajarShare(4, 1, fine)).toBe(0);
    // A few at noon in high summer, none at noon in spring.
    expect(ajarShare(13, 1, fine)).toBeGreaterThan(0);
    expect(ajarShare(13, 1, fine)).toBeLessThan(ajarShare(19, 1, fine));
    expect(ajarShare(13, 0, fine)).toBe(0);
  });

  it('are shut in winter and in the rain', () => {
    expect(ajarShare(19, 3, fine)).toBe(0);
    expect(ajarShare(19, 1, { ...fine, wet: 0.6 })).toBe(0);
    expect(ajarShare(19, 1, { ...fine, storm: 1 })).toBe(0);
    expect(ajarShare(19, 2, fine)).toBeLessThan(ajarShare(19, 0, fine));
  });
});

describe('washing by the hour and the weather (P5F)', () => {
  it('goes out in the morning and comes in by evening', () => {
    expect(washingShare(6, 1, FINE)).toBe(0);
    expect(washingShare(8.5, 1, FINE)).toBeGreaterThan(0);
    expect(washingShare(12, 1, FINE)).toBeCloseTo(0.8, 6);
    expect(washingShare(17, 1, FINE)).toBeLessThan(washingShare(12, 1, FINE));
    for (const h of [18.5, 21, 23, 2]) expect(washingShare(h, 1, FINE), `${h}`).toBe(0);
  });

  it('none in rain, snow or a storm; fewer under cloud and fog; few in winter and none on snow', () => {
    expect(washingShare(12, 1, { ...FINE, wet: 1 })).toBe(0);
    expect(washingShare(12, 1, { ...FINE, storm: 1 })).toBe(0);
    expect(washingShare(12, 1, { ...FINE, snowfall: 1 })).toBe(0);
    expect(washingShare(12, 1, { ...FINE, overcast: 1 })).toBeLessThan(washingShare(12, 1, FINE));
    expect(washingShare(12, 1, { ...FINE, fog: 1 })).toBeLessThan(
      washingShare(12, 1, { ...FINE, overcast: 1 }),
    );
    expect(washingShare(12, 3, FINE)).toBeLessThan(washingShare(12, 2, FINE));
    expect(washingShare(12, 3, FINE)).toBeGreaterThan(0);
    expect(washingShare(12, 3, FINE, 1)).toBe(0);
  });

  it('wash days take turns: each day a new turn, the same on every seat', () => {
    const turns = Array.from({ length: 10 }, (_, d) => washDay(100 + d));
    for (const t of turns) {
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThan(1);
    }
    expect(new Set(turns.map((t) => t.toFixed(3))).size).toBe(10);
    expect(washDay(123)).toBe(washDay(123));
  });
});

describe('setHomeShares (P5F)', () => {
  function env(hour: number) {
    const e = createWorldEnv(new PerspectiveCamera());
    e.shown.hour = hour;
    return e;
  }

  it('sets the shares from the hour shown and reports a change only when the picture changes', () => {
    const e = env(12);
    // The first setting is the picture's start, not a change.
    expect(setHomeShares(e, 100, 1)).toBe(false);
    const u = homeUniforms(e);
    expect(u.uShutters.value).toBe(0);
    expect(u.uWashing.value).toBeGreaterThan(0.5);
    // A held hour holds still.
    expect(setHomeShares(e, 100, 1)).toBe(false);
    // Bedtime: the shutters step.
    e.shown.hour = 23;
    expect(setHomeShares(e, 100, 1)).toBe(true);
    expect(u.uShutters.value).toBeGreaterThan(0);
    // A new day at night, nothing out: no change to see.
    e.shown.hour = 2;
    setHomeShares(e, 100, 1);
    expect(setHomeShares(e, 101, 1)).toBe(false);
  });

  it('two seats showing the same hour, day and weather set the same shares', () => {
    const a = env(9);
    const b = env(9);
    for (const e of [a, b]) {
      e.wet.value = 0.1;
      e.overcast.value = 0.3;
      setHomeShares(e, 57, 2);
    }
    const ua = homeUniforms(a);
    const ub = homeUniforms(b);
    expect([ua.uShutters.value, ua.uWashing.value, ua.uWashDay.value]).toEqual([
      ub.uShutters.value,
      ub.uWashing.value,
      ub.uWashDay.value,
    ]);
  });
});

describe('weathering by age (P5F)', () => {
  const home = (id: number, stage: BuildingView['stage'] = 'built'): BuildingView =>
    ({ id, def: 'cottage', stage }) as BuildingView;
  const shed = (id: number): BuildingView => ({ id, def: 'woodcutter', stage: 'built' }) as BuildingView;
  const isHome = (def: string): boolean => def === 'cottage';

  it('never weathers a fresh home, and ages an older one by the buildings raised after it', () => {
    const buildings = [home(1), home(2), ...Array.from({ length: 60 }, (_, i) => shed(10 + i)), home(500)];
    const ages = homeAges(buildings, isHome);
    expect(ages.get(500)).toBeUndefined();
    // Homes 1 and 2 have 61 and 60 raised after them: old, unless their seeded share keeps them up.
    for (const id of [1, 2]) expect([undefined, 2]).toContain(ages.get(id));
  });

  it('steps from crisp to settled to old as the village grows past it', () => {
    let settled = 0;
    let old = 0;
    for (let id = 1; id <= 200; id++) {
      const after = (n: number): BuildingView[] => [
        home(id),
        ...Array.from({ length: n }, (_, i) => shed(1000 + i)),
      ];
      expect(homeAges(after(AGE_SETTLED - 1), isHome).get(id)).toBeUndefined();
      const s = homeAges(after(AGE_SETTLED), isHome).get(id);
      const o = homeAges(after(AGE_OLD), isHome).get(id);
      if (s !== undefined) {
        expect(s).toBe(1);
        settled++;
      }
      if (o !== undefined) {
        expect(o).toBe(2);
        old++;
      }
      // A home that shows its age at one step shows it at the next (the share is by id alone).
      expect(s === undefined).toBe(o === undefined);
    }
    // A seeded share of homes: most, not all.
    expect(settled).toBeGreaterThan(120);
    expect(settled).toBeLessThan(180);
    expect(old).toBe(settled);
  });

  it('counts only built buildings, in any order, and the same for the same Mirror', () => {
    const list = [home(3), ...Array.from({ length: 40 }, (_, i) => shed(100 + i)), home(7, 'construction')];
    const a = homeAges(list, isHome);
    const b = homeAges([...list].reverse(), isHome);
    expect([...a]).toEqual([...b]);
    expect(a.has(7)).toBe(false);
  });
});
