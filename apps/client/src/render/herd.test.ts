// The farms' beasts are lived, not drawn at random: who is kept, what they wear, their habits, and a whole day
// of a pen, the same for whoever plays it.
import { describe, expect, it } from 'vitest';
import {
  between,
  breedOf,
  DAWN,
  habitsOf,
  HerdLife,
  HOUR_SECONDS,
  isBird,
  STEP,
  stockPen,
  TRAITS,
  yardGuest,
  type HerdDay,
  type Pen,
} from './herd';

const PEN: Pen = { ox: 10, oz: 20, ux: 2.4, uz: 0, vx: 0, vz: 1.5 };
const day = (over: Partial<HerdDay> = {}): HerdDay => ({
  day: 7,
  season: 0,
  of: 2,
  dryFrom: 0,
  wetTomorrow: false,
  hot: false,
  ...over,
});
const flock = (season: number, of = 3, building = 12) => stockPen('sheep', 7, building, 0, season, of);

describe('who is kept in a pen', () => {
  it('a flock is of one breed, but for a rare stranger', () => {
    let strangers = 0;
    let all = 0;
    for (let b = 1; b <= 120; b++)
      for (let i = 0; i < 7; i++) {
        all++;
        if (breedOf(b, 0, i, 7) !== breedOf(b, 0, 0, 7)) strangers++;
      }
    expect(strangers).toBeGreaterThan(0);
    expect(strangers / all).toBeLessThan(0.1);
    // Small herds have none.
    for (let b = 1; b <= 60; b++)
      for (let i = 0; i < 3; i++) expect(breedOf(b, 1, i, 3)).toBe(breedOf(b, 1, 0, 3));
  });

  it('wears the year: fleeces, the shears in summer, lambs in spring alone', () => {
    expect(flock(0).filter((h) => h.stock === 'lamb')).toHaveLength(5);
    for (const s of [1, 2, 3]) expect(flock(s).some((h) => h.stock === 'lamb')).toBe(false);
    expect(
      new Set(
        flock(2)
          .filter((h) => h.stock === 'sheep')
          .map((h) => h.guise),
      ),
    ).toEqual(new Set(['fleece', 'ram']));
    expect(
      new Set(
        flock(1, 3)
          .filter((h) => h.stock === 'sheep')
          .map((h) => h.guise),
      ),
    ).toEqual(new Set(['shorn', 'ramShorn']));
    expect(flock(1, 1).some((h) => h.guise === 'shorn')).toBe(false);
    expect(flock(0).filter((h) => h.ram)).toHaveLength(2);
  });

  it('every young one has a mother of its breed, and grows', () => {
    for (let b = 1; b <= 40; b++)
      for (const kind of ['sheep', 'cow', 'hen'] as const) {
        const heads = stockPen(kind, 5, b, 0, 0, 1);
        heads.forEach((h, i) => {
          if (h.follows < 0) return;
          expect(h.follows).toBeLessThan(i);
          const to = heads[h.follows]!;
          if (h.stock === 'lamb' || h.stock === 'calf') expect(to.breed).toBe(h.breed);
        });
        const later = stockPen(kind, 5, b, 0, 0, 6);
        const young = heads.findIndex((h) => ['lamb', 'calf', 'chick'].includes(h.stock));
        if (young >= 0) expect(later[young]!.size).toBeGreaterThan(heads[young]!.size);
      }
  });

  it('no two cows side by side in a small herd wear one map', () => {
    for (let b = 1; b <= 30; b++) {
      const cows = stockPen('cow', 3, b, 0, 2, 1).filter((h) => h.stock === 'cow');
      expect(new Set(cows.map((h) => h.coat)).size).toBe(cows.length);
    }
  });

  it('farmyards differ: hens and a cock in all, geese in some, a pig in some, neither in some', () => {
    const seen = new Set<string>();
    for (let b = 1; b <= 40; b++) {
      const heads = stockPen('hen', 4, b, 1, 2, 1);
      expect(heads.filter((h) => h.stock === 'hen')).toHaveLength(4);
      expect(heads.filter((h) => h.stock === 'cock')).toHaveLength(1);
      expect(heads.some((h) => h.stock === 'goose')).toBe(yardGuest(b) === 'geese');
      expect(heads.some((h) => h.stock === 'pig')).toBe(yardGuest(b) === 'pig');
      seen.add(yardGuest(b));
    }
    expect(seen.size).toBe(3);
  });
});

describe('the habits', () => {
  it('come at their own hour and season', () => {
    for (let n = 0; n < 60; n++) {
      const spring = habitsOf(flock(0), 12, day({ day: n }));
      for (const h of spring.filter((k) => k.kind === 'race')) {
        expect(h.at).toBeGreaterThan(16.5);
        expect(h.at).toBeLessThan(19);
      }
      expect(
        habitsOf(flock(2), 12, day({ day: n, season: 2 })).filter((k) => k.kind === 'shove').length,
      ).toBeGreaterThan(0);
      const yard = habitsOf(stockPen('hen', 4, 5, 1, 1, 3), 5, day({ day: n, season: 1 }));
      expect(yard.filter((k) => k.kind === 'dust').length).toBeGreaterThan(0);
      // Nobody bathes in mud.
      expect(
        habitsOf(stockPen('hen', 4, 5, 1, 1, 3), 5, day({ day: n, dryFrom: 24 })).some(
          (k) => k.kind === 'dust',
        ),
      ).toBe(false);
    }
  });

  it('are a few seconds each, a few a day, and never two at once for one beast', () => {
    for (let n = 0; n < 40; n++) {
      const heads = flock(0, 3, n + 1);
      const all = habitsOf(heads, n + 1, day({ day: n }));
      const time = all.filter((h) => h.kind !== 'suckle').reduce((s, h) => s + h.seconds, 0);
      expect(time).toBeLessThan(0.15 * 16 * HOUR_SECONDS);
      for (const a of all)
        for (const b of all)
          if (a !== b && [a.who, a.other].some((i) => i >= 0 && (i === b.who || i === b.other)))
            expect(a.at + a.seconds / HOUR_SECONDS <= b.at || b.at + b.seconds / HOUR_SECONDS <= a.at).toBe(
              true,
            );
    }
  });
});

describe('a day in the pen', () => {
  const live = (d: HerdDay, heads = flock(d.season, d.of)): HerdLife => new HerdLife(heads, PEN, 12, d);

  it('is one day for everybody: played in one go or a step at a time', () => {
    const a = live(day());
    const b = live(day());
    a.liveTo(17.4);
    for (let h = DAWN; h <= 17.4; h += 0.013) b.liveTo(h);
    b.liveTo(17.4);
    expect(b.steps).toBe(a.steps);
    expect(b.beasts.map((k) => [k.x, k.z, k.heading, k.mode])).toEqual(
      a.beasts.map((k) => [k.x, k.z, k.heading, k.mode]),
    );
  });

  it('nobody leaves the pen, jumps, or stands in anybody for long', () => {
    for (const season of [0, 1, 2]) {
      const l = live(day({ season, of: 3 }));
      let jams = 0;
      let looks = 0;
      while (l.hour < 27.9) {
        l.liveTo(l.hour + STEP / HOUR_SECONDS + 1e-6);
        for (const b of l.beasts) {
          const [a, c] = l.shares(b.x, b.z);
          expect(a).toBeGreaterThan(-0.01);
          expect(a).toBeLessThan(1.01);
          expect(c).toBeGreaterThan(-0.01);
          expect(c).toBeLessThan(1.01);
          // (A bed not reached by an hour after bedtime is given up on: that is the one jump allowed.)
          if (l.hour < 20.2)
            expect(Math.hypot(b.x - b.px, b.z - b.pz), `${b.stock} ${l.hour}`).toBeLessThan(0.3);
        }
        if (l.steps % 25) continue;
        const grown = l.beasts.filter((b) => b.follows < 0 && !b.habit);
        for (const a of grown)
          for (const b of grown)
            if (a.i < b.i) {
              looks++;
              if (Math.hypot(a.x - b.x, a.z - b.z) < 0.17) jams++;
            }
      }
      expect(jams / looks, `season ${season}`).toBeLessThan(0.03);
    }
  });

  it('nobody stands in anybody, in the tightest pens the kits have', () => {
    // (Heads, and the pen's ground: a dairy of each size and a fold of each, as kits/farms.ts lays them out.)
    const tight = [
      ['cow', 2, 0.59, 0.77],
      ['cow', 3, 0.94, 0.77],
      ['cow', 4, 1.16, 0.62],
      ['sheep', 5, 0.93, 1.47],
      ['sheep', 7, 1.18, 1.3],
    ] as const;
    for (const [kind, heads, w, d] of tight)
      for (const season of [0, 1, 2, 3]) {
        let looks = 0;
        let jams = 0;
        let jumps = 0;
        let walked = 0;
        for (const building of [4, 9]) {
          const l = new HerdLife(
            stockPen(kind, heads, building, 0, season, 3, w * d),
            { ox: 0, oz: 0, ux: w, uz: 0, vx: 0, vz: d },
            building,
            day({ season, of: 3 }),
          );
          while (l.hour < 23) {
            l.liveTo(l.hour + STEP / HOUR_SECONDS + 1e-6);
            for (const b of l.beasts) {
              const far = Math.hypot(b.x - b.px, b.z - b.pz);
              walked += far;
              if (far > 0.2) jumps++;
            }
            if (l.steps % 20) continue;
            // (Young ones lean on their mothers, and a habit brings two together on purpose.)
            const grown = l.beasts.filter((b) => b.follows < 0 && !b.habit);
            for (const a of grown)
              for (const b of grown)
                if (a.i < b.i) {
                  looks++;
                  if (between(a, b) < -0.035) jams++;
                }
          }
        }
        const which = `${heads} ${kind} in ${w} x ${d}, season ${season}`;
        expect(jams / looks, which).toBeLessThan(kind === 'cow' ? 0.001 : 0.02);
        expect(jumps, which).toBeLessThan(kind === 'cow' ? 1 : 4);
        // And they are not kept apart by standing still.
        expect(walked, which).toBeGreaterThan(2);
      }
  });

  it('the grown birds of a farmyard keep out of each other', () => {
    // (A farmstead's yard, kits/grown.ts: a cock, four hens and, in these three, a file of geese.)
    const [w, d] = [1.07, 1.01];
    let looks = 0;
    let jams = 0;
    for (const building of [3, 9, 21]) {
      const l = new HerdLife(
        stockPen('hen', 4, building, 0, 0, 3, w * d),
        { ox: 0, oz: 0, ux: w, uz: 0, vx: 0, vz: d },
        building,
        day({ of: 3 }),
      );
      expect(l.beasts.some((b) => b.stock === 'goose')).toBe(true);
      while (l.hour < 19) {
        l.liveTo(l.hour + STEP / HOUR_SECONDS + 1e-6);
        // (Geese sleep in a heap, and hens come out at the barn door together.)
        if (l.hour < 6 || l.steps % 10) continue;
        const grown = l.beasts.filter((b) => TRAITS[b.stock].body && b.mode !== 'gone' && !b.habit);
        for (const a of grown)
          for (const b of grown)
            if (a.i < b.i) {
              looks++;
              if (between(a, b) < -0.03) jams++;
            }
      }
    }
    expect(jams / looks).toBeLessThan(0.001);
  });

  it('spreads over the pen and does not drift into a corner', () => {
    for (const building of [3, 12, 144]) {
      const heads = stockPen('sheep', 5, building, 0, 2, 2, 3.4);
      const l = new HerdLife(heads, { ...PEN, vz: 1.4 }, building, day({ season: 2 }));
      const seen = new Set<string>();
      for (let h = 8; h < 17; h += 0.25) {
        l.liveTo(h);
        for (const b of l.beasts) {
          const [a, c] = l.shares(b.x, b.z);
          seen.add(`${Math.floor(a * 4)}:${Math.floor(c * 2)}`);
        }
      }
      // Every eighth of it grazed in a day.
      expect(seen.size).toBeGreaterThanOrEqual(7);
    }
  });

  it('sleeps at night, and is up in the morning', () => {
    const l = live(day());
    l.liveTo(4.8);
    expect(l.beasts.every((b) => b.mode === 'rest')).toBe(true);
    l.liveTo(8);
    expect(l.beasts.filter((b) => b.mode !== 'rest').length).toBeGreaterThan(l.beasts.length / 2);
    l.liveTo(21.5);
    expect(l.beasts.every((b) => b.mode === 'rest' && b.rest > 0.9)).toBe(true);
  });

  it('tomorrow begins where tonight ends', () => {
    const heads = flock(2);
    const a = new HerdLife(heads, PEN, 12, day({ season: 2, day: 30 }));
    a.liveTo(27.99);
    const b = new HerdLife(heads, PEN, 12, day({ season: 2, day: 31 }));
    a.beasts.forEach((k, i) => {
      expect(k.x).toBeCloseTo(b.beasts[i]!.x, 5);
      expect(k.z).toBeCloseTo(b.beasts[i]!.z, 5);
    });
  });

  it('lies down before rain', () => {
    const wet = live(day({ season: 2, wetTomorrow: true }));
    const dry = live(day({ season: 2 }));
    for (const l of [wet, dry]) l.liveTo(18.6);
    expect(wet.beasts.every((b) => b.rest > 0.5)).toBe(true);
    expect(dry.beasts.filter((b) => b.rest > 0.5).length).toBeLessThan(dry.beasts.length / 2);
  });

  it('a shove brings two rams head to head, twice, and leaves them apart', () => {
    let seen = 0;
    for (let n = 0; n < 12; n++) {
      const l = new HerdLife(flock(2), PEN, 12, day({ season: 2, day: n }));
      const h = l.habits.find((k) => k.kind === 'shove')!;
      const [a, b] = [l.beasts[h.who]!, l.beasts[h.other]!];
      let least = Infinity;
      let faced = 1;
      let blows = 0;
      let was = false;
      while (l.hour < h.at + h.seconds / HOUR_SECONDS) {
        l.liveTo(l.hour + STEP / HOUR_SECONDS + 1e-6);
        if (a.show === 'none') continue;
        const gap = Math.hypot(a.x - b.x, a.z - b.z);
        if (gap < least) [least, faced] = [gap, Math.cos(a.heading - b.heading)];
        if (a.show === 'blow' && !was) blows++;
        was = a.show === 'blow';
      }
      // (Now and then one of them will not come, and it is called off.)
      if (!blows) continue;
      seen++;
      expect(blows).toBe(2);
      expect(least).toBeGreaterThan(0.4);
      expect(least).toBeLessThan(0.52);
      expect(faced).toBeLessThan(-0.95);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.3);
    }
    expect(seen).toBeGreaterThan(8);
  });

  it('the hens go in at night and the geese walk in file', () => {
    const farm = [...Array(60).keys()].find((b) => yardGuest(b + 1) === 'geese')! + 1;
    const heads = stockPen('hen', 4, farm, 1, 2, 2);
    const l = new HerdLife(heads, PEN, farm, day({ season: 2 }));
    l.liveTo(22);
    for (const b of l.beasts) if (['hen', 'cock'].includes(b.stock)) expect(b.mode).toBe('gone');
    expect(
      l.beasts.filter((b) => b.stock === 'goose').every((b) => b.mode !== 'gone' && isBird(b.stock)),
    ).toBe(true);
    const m = new HerdLife(heads, PEN, farm, day({ season: 2 }));
    let far = 0;
    let steps = 0;
    m.liveTo(8);
    while (m.hour < 19) {
      m.liveTo(m.hour + 0.02);
      const [lead, next] = m.beasts.filter((b) => b.stock === 'goose');
      steps++;
      if (Math.hypot(lead!.x - next!.x, lead!.z - next!.z) > TRAITS.goose.room * 7) far++;
    }
    expect(far / steps).toBeLessThan(0.1);
  });

  it('is quick to play: a whole day of the biggest pen in a blink', () => {
    const heads = stockPen('sheep', 7, 12, 0, 0, 3);
    const l = new HerdLife(heads, PEN, 12, day());
    const t = performance.now();
    l.liveTo(27.9);
    expect(l.steps).toBeGreaterThan(2300);
    expect(performance.now() - t).toBeLessThan(400);
  });
});
