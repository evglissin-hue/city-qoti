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
  BIRD_DAWN,
  BIRD_DUSK,
  KESTREL_HANG,
  kestrelAbout,
  kestrelPath,
  owlAt,
  owlLook,
  planKestrel,
  robinAbout,
  robinPath,
  ROBIN_ROUND,
  rookAt,
  rookFlight,
  rookOnField,
  swallowsLow,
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

describe('the birds of the day and the night', () => {
  /** The longest step of a path sampled finely, in tiles a second. */
  const fastest = (at: (t: number) => { x: number; y: number; z: number }, to: number): number => {
    let most = 0;
    let a = at(0);
    for (let t = 0.05; t < to; t += 0.05) {
      const b = at(t);
      most = Math.max(most, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.05);
      a = b;
    }
    return most;
  };

  it('rooks: on their branches by night, off at first light, home at dusk', () => {
    for (let season = 0; season < 4; season++)
      for (let i = 0; i < 20; i++) {
        expect(rookAt(i, season, 3, 2, 9).at).toBe('branch');
        expect(rookAt(i, season, 3, 23, 9).at).toBe('branch');
        expect(rookAt(i, season, 3, 12, 9).at).toBe('away');
        let flights = 0;
        for (let h = 0; h < 24; h += 0.05) {
          const s = rookAt(i, season, 3, h, 9);
          if (s.at === 'flight') {
            flights++;
            expect(s.home).toBe(h > 12);
          }
        }
        expect(flights).toBeGreaterThan(20);
      }
    // Home ends on its own branch, and out begins there: nobody jumps.
    const [field, branch, wood] = [
      { x: 10, y: 0, z: 10 },
      { x: 41, y: 2.4, z: 39 },
      { x: 40, y: 2.6, z: 40 },
    ];
    for (let i = 0; i < 20; i++) {
      const end = rookFlight(i, 9, 1, true, field, branch, wood);
      expect(Math.hypot(end.x - branch.x, end.y - branch.y, end.z - branch.z)).toBeLessThan(0.01);
      expect(rookFlight(i, 9, 0, false, field, branch, wood).x).toBeCloseTo(branch.x, 2);
      // (An hour is twenty seconds: a flight of nineteen, at a rook's own pace.)
      expect(fastest((t) => rookFlight(i, 9, t / 19, true, field, branch, wood), 19)).toBeLessThan(9);
    }
  });

  it('rooks walk their field over by day, no faster than a rook walks', () => {
    for (let i = 0; i < 12; i++) {
      expect(fastest((t) => ({ ...rookOnField(i, 9, t), y: 0 }), 40)).toBeLessThan(0.8);
      let digs = 0;
      for (let t = 0; t < 40; t += 0.1) if (rookOnField(i, 9, t).bow > 0.6) digs++;
      expect(digs).toBeGreaterThan(10);
    }
  });

  it('the kestrel hangs, slides on and now and then stoops, without a jump', () => {
    expect(kestrelAbout(12, 0)).toBe(true);
    expect(kestrelAbout(12, 0.8)).toBe(false);
    const doing = new Set<string>();
    for (let t = 0; t < KESTREL_HANG * 30; t += 0.25) {
      const k = kestrelPath(77, t);
      doing.add(k.doing);
      expect(k.y).toBeGreaterThan(0);
      expect(k.y).toBeLessThan(4);
    }
    expect([...doing].sort()).toEqual(['ground', 'hang', 'slide', 'stoop']);
    expect(fastest((t) => kestrelPath(77, t), KESTREL_HANG * 30)).toBeLessThan(12);
    const open = { open: () => true };
    expect(planKestrel(open, 100, 100, 6, 5)).toEqual(planKestrel(open, 100, 100, 6, 5));
    expect(planKestrel({ open: () => false }, 100, 100, 6, 5)).toBeNull();
    let days = 0;
    for (let half = 0; half < 40; half++) if (planKestrel(open, 100, 100, half, 5)) days++;
    expect(days).toBeGreaterThan(25);
  });

  it('the owl keeps the night on its gable, and is out for a while of it', () => {
    expect(owlAt(12, 4, 9).here).toBe(false);
    expect(owlAt(21.5, 4, 9).here).toBe(true);
    expect(owlAt(3, 4, 9).here).toBe(true);
    let out = 0;
    for (let h = 0; h < 24; h += 0.1) if (owlAt(h, 4, 9).out >= 0) out++;
    expect(out).toBeGreaterThan(10);
    expect(out).toBeLessThan(20);
    for (let t = 0; t < 60; t += 0.5) expect(Math.abs(owlLook(9, t).yaw)).toBeLessThan(1.9);
  });

  it('the robin comes with the cold and never leaves its spade for long', () => {
    expect(robinAbout(3, 2, 12)).toBe(true);
    expect(robinAbout(1, 2, 12)).toBe(false);
    expect(robinAbout(3, 2, 23)).toBe(false);
    for (let t = 0; t < ROBIN_ROUND * 6; t += 0.1) {
      const r = robinPath(4, t, 0.27);
      expect(Math.hypot(r.x, r.z)).toBeLessThan(0.75);
      expect(r.y).toBeGreaterThan(-1e-3);
    }
    expect(fastest((t) => robinPath(4, t, 0.27), ROBIN_ROUND * 6)).toBeLessThan(3);
  });

  it('swallows go down to the river before rain, and only then', () => {
    expect(swallowsLow(1, 3, 15, true, 0)).toBe(true);
    expect(swallowsLow(1, 3, 15, false, 0)).toBe(false);
    expect(swallowsLow(3, 3, 15, true, 0)).toBe(false);
    // A river ten tiles wide down the middle: the low flocks are over it and nowhere else.
    const m = { open: () => true, water: (x: number) => x >= 96 && x <= 104 };
    const low = planSwallows(m, 100, 100, 7, 3, 4, true);
    expect(low.length).toBeGreaterThan(0);
    for (const f of low) {
      expect(f.low).toBe(true);
      expect(m.water(Math.floor(f.x))).toBe(true);
    }
    let high = 0;
    for (let t = 0; t < 60; t += 0.1) high = Math.max(high, swallowAt(2, 3, t, true).y);
    expect(high).toBeLessThan(0.5);
    // The birds keep the light's hours.
    for (let s = 0; s < 4; s++) expect(BIRD_DUSK[s]! - BIRD_DAWN[s]!).toBeGreaterThan(10);
  });
});
