import { describe, expect, it } from 'vitest';
import {
  dayNumber,
  geeseAt,
  planSwallows,
  shootingStarAt,
  skeinSlot,
  storkAt,
  storkChimney,
  storkSoar,
  swallowAt,
  swallowsAbout,
  type Chimney,
} from './birdsPlan';
import { SWALLOW_CAP } from './layers/birds';

const chimneys = (ids: number[]): Chimney[] => ids.map((id) => ({ id, x: id * 3, y: 2, z: id * 5 }));

describe('P7E the storks', () => {
  it('keep one chimney, year after year, whatever is built later and whoever asks', () => {
    for (const seed of [1, 77, 4242, 60001]) {
      const town = chimneys([12, 15, 21, 30, 44, 51, 60, 73]);
      const home = storkChimney(town, seed)!;
      expect(home).not.toBeNull();
      // The other seat lists the same homes in another order.
      expect(storkChimney([...town].reverse(), seed)!.id).toBe(home.id);
      // Houses built later (higher ids) never take the nest.
      expect(storkChimney([...town, ...chimneys([80, 91, 102, 110, 123])], seed)!.id).toBe(home.id);
      // Nor does losing another house.
      expect(
        storkChimney(
          town.filter((c) => c.id === home.id || c.id % 2 === 0),
          seed,
        )!.id,
      ).toBe(home.id);
      // When the house itself goes, the pair finds another.
      const moved = storkChimney(
        town.filter((c) => c.id !== home.id),
        seed,
      )!;
      expect(moved.id).not.toBe(home.id);
    }
    expect(storkChimney([], 5)).toBeNull();
  });

  it('come in spring and leave in summer, clatter at dawn, and raise young', () => {
    expect(storkAt(0, 1, 10, 9).here).toBe(false);
    expect(storkAt(0, 2, 10, 9).here).toBe(true);
    expect(storkAt(1, 5, 10, 9).here).toBe(true);
    expect(storkAt(1, 6, 10, 9).here).toBe(false);
    for (const season of [2, 3])
      for (let d = 1; d <= 6; d++) expect(storkAt(season, d, 6, 9).here).toBe(false);
    expect(storkAt(0, 3, 6, 9).clatter).toBe(true);
    expect(storkAt(0, 3, 12, 9).clatter).toBe(false);
    expect(storkAt(2, 3, 6, 9).clatter).toBe(false);
    expect(storkAt(0, 5, 12, 9).brooding).toBe(true);
    expect(storkAt(0, 5, 12, 9).chicks).toBe(0);
    expect(storkAt(1, 2, 12, 9).chicks).toBeGreaterThanOrEqual(1);
    // Both are home by night; by day the mate is away on some spells and not others.
    let away = 0;
    let spells = 0;
    for (let d = 2; d <= 6; d++)
      for (let h = 0; h < 24; h += 1.5) {
        const s = storkAt(0, d, h + 0.1, 9);
        if (h < 7.5 || h >= 19.5) expect(s.away).toBe(false);
        else {
          spells++;
          if (s.away) away++;
        }
      }
    expect(away).toBeGreaterThan(spells * 0.2);
    expect(away).toBeLessThan(spells * 0.8);
  });

  it('soar out from the nest and back to it', () => {
    const st = { ...storkAt(0, 3, 9, 9), away: true };
    const at = (u: number) => storkSoar({ ...st, u }, 9, 1.3);
    for (const u of [0, 1]) expect(Math.hypot(at(u).x, at(u).y, at(u).z)).toBe(0);
    const mid = at(0.5);
    expect(Math.hypot(mid.x, mid.z)).toBeGreaterThan(1.5);
    expect(mid.y).toBeGreaterThan(2);
  });
});

describe('P7E the geese', () => {
  it('cross in autumn only, on about two days in three, the same for both seats', () => {
    let days = 0;
    let all = 0;
    for (let year = 1; year <= 20; year++)
      for (let day = 1; day <= 6; day++) {
        all++;
        let seen = false;
        for (let h = 5; h < 22; h += 0.25) {
          const s = geeseAt(2, day, h, year, 314);
          if (!s) continue;
          seen = true;
          expect(s).toEqual(geeseAt(2, day, h, year, 314));
          expect(s.n).toBeGreaterThanOrEqual(9);
          expect(s.y).toBeGreaterThan(12);
          expect(Math.hypot(s.dx, s.dz)).toBeCloseTo(1, 6);
          expect(h < 10 || h > 16.8).toBe(true);
        }
        if (seen) days++;
        for (const season of [0, 1, 3]) expect(geeseAt(season, day, 7.5, year, 314)).toBeNull();
      }
    expect(days / all).toBeGreaterThan(0.5);
    expect(days / all).toBeLessThan(0.82);
  });

  it('fly in a V: nobody on top of anybody, the leader in front', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 16; i++) {
      const s = skeinSlot(i, 4);
      if (i > 0) expect(s.back).toBeGreaterThan(0.3);
      const key = `${Math.round(s.back * 4)}|${Math.round(s.side * 4)}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });
});

describe('P7E the swallows', () => {
  it('are out on summer evenings and after rain, never in autumn or winter', () => {
    expect(swallowsAbout(1, 3, 19, 0)).toBe(true);
    expect(swallowsAbout(1, 3, 12, 0)).toBe(false);
    expect(swallowsAbout(1, 3, 12, 0.6)).toBe(true);
    expect(swallowsAbout(0, 2, 19, 0)).toBe(false);
    expect(swallowsAbout(0, 6, 19, 0)).toBe(true);
    for (const season of [2, 3]) expect(swallowsAbout(season, 3, 19, 1)).toBe(false);
    expect(swallowsAbout(1, 3, 23, 1)).toBe(false);
  });

  it('are planned over open ground near the focus, the same for the same view, and not at all on Low', () => {
    const open = { open: (x: number, z: number) => x < 96 && z > 4 };
    const a = planSwallows(open, 60, 60, 31, 7, 2);
    expect(a).toEqual(planSwallows(open, 60, 60, 31, 7, 2));
    expect(a.length).toBeGreaterThan(0);
    expect(a.length).toBeLessThanOrEqual(2);
    for (const f of a) {
      expect(f.x).toBeLessThan(96);
      expect(f.n).toBeGreaterThanOrEqual(5);
      expect(f.n).toBeLessThanOrEqual(8);
    }
    // Nothing over the town (no open ground), and nothing on Low.
    expect(planSwallows({ open: () => false }, 60, 60, 31, 7, 2)).toEqual([]);
    expect(SWALLOW_CAP.none).toBe(0);
    expect(planSwallows(open, 60, 60, 31, 7, SWALLOW_CAP.none)).toEqual([]);
  });

  it('skim low and stay about their meadow', () => {
    for (let i = 0; i < 8; i++)
      for (let t = 0; t < 60; t += 0.7) {
        const p = swallowAt(i, 99, t);
        expect(p.y).toBeGreaterThan(0.15);
        expect(p.y).toBeLessThan(1.6);
        expect(Math.hypot(p.x, p.z)).toBeLessThan(8);
      }
  });
});

describe('P7E the shooting star', () => {
  it('falls on about one night in four, once, at one tick, the same for both seats', () => {
    let nights = 0;
    const N = 400;
    for (let n = 1; n <= N; n++) {
      let count = 0;
      // The evening of day n and the small hours of day n + 1 are one night.
      for (const [dn, h] of [
        [n, 21],
        [n, 22],
        [n, 23],
        [n + 1, 0],
        [n + 1, 1],
        [n + 1, 2],
        [n + 1, 3],
      ] as const) {
        const s = shootingStarAt(dn, h + 0.4, 808);
        if (!s) continue;
        count++;
        expect(s).toEqual(shootingStarAt(dn, h + 0.9, 808));
        expect(s.tick).toBeGreaterThanOrEqual(0);
        expect(s.tick).toBeLessThan(200);
        // Inside the street view's sky, over the hills.
        expect(s.elevation - s.down).toBeGreaterThan((4 * Math.PI) / 180);
        expect(s.elevation).toBeLessThan((7.5 * Math.PI) / 180);
      }
      expect(count).toBeLessThanOrEqual(1);
      if (count) nights++;
    }
    expect(nights / N).toBeGreaterThan(0.18);
    expect(nights / N).toBeLessThan(0.36);
    // Never by day.
    for (let h = 4; h < 21; h++) expect(shootingStarAt(dayNumber(2, 1, 3), h, 808)).toBeNull();
  });
});
