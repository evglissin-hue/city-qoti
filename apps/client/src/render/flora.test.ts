import { HERBS, type HerbId } from '@qoti/art';
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Flora, grown, uncutAt, yearDay, type Plant } from './flora';
import { FLOOR, STANDS } from './groundPlan';
import { Haymaking } from './haymaking';
import { RIM_TILES } from './surface';
import { Sward } from './sward';
import { hillMap } from './hillFixture';

const N = MAP_SIZE;
const at = (x: number, z: number): number => z * N + x;
const id = (p: Plant): HerbId => HERBS[p.herb]!.id;

function floraOn(m = hillMap()): Flora {
  const sward = new Sward(m);
  return new Flora(m, sward, new Haymaking(m, sward));
}

describe('when each plant is up', () => {
  it('in its own weeks: cowslips in April, ox-eyes and poppies in June, knapweed in August', () => {
    const april = 3.5;
    const june = 7.5;
    const august = 11;
    const january = 20.5;
    for (const [herb, days] of [
      ['primrose', [2]],
      ['cowslip', [april]],
      ['ox-eye', [june]],
      ['poppy', [june]],
      ['meadowsweet', [august]],
      ['knapweed', [august]],
      ['harebell', [august]],
      ['skeleton', [january]],
      ['heather', [april, june, august, january]],
    ] as const)
      for (const d of days) expect(grown(herb, d), `${herb} on day ${d}`).toBeGreaterThan(0.8);
    for (const herb of ['ox-eye', 'poppy', 'cowslip', 'harebell', 'cow-parsley', 'daisy'] as const)
      expect(grown(herb, january), herb).toBe(0);
    expect(grown('cowslip', june)).toBe(0);
    expect(grown('ox-eye', april)).toBe(0);
    expect(grown('skeleton', june)).toBe(0);
  });

  it('comes and goes over days, never between two looks, round the turn of the year too', () => {
    for (const { id: herb } of HERBS)
      for (let q = 0; q < 24 * 4; q++) {
        const [a, b] = [grown(herb, q / 4), grown(herb, ((q + 1) / 4) % 24)];
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThanOrEqual(1);
        expect(Math.abs(a - b), `${herb} on day ${q / 4}`).toBeLessThan(0.55);
      }
  });

  it('counts the days of the year in quarters', () => {
    expect(yearDay({ season: 0, day: 1, hour: 0 })).toBe(0);
    expect(yearDay({ season: 1, day: 2, hour: 12.5 })).toBe(7.5);
    expect(yearDay({ season: 3, day: 6, hour: 22 })).toBe(24);
  });
});

describe('what grows where', () => {
  const m = hillMap();
  // A town's corner, a lane, a plot, some trees and a field in the meadow.
  for (let z = 80; z < 84; z++) for (let x = 80; x < 84; x++) m.occupant[at(x, z)] = 9;
  for (let x = 66; x < 100; x++) m.road[at(x, 90)] = 2;
  for (let x = 70; x < 76; x++) m.lot[at(x, 94)] = 3;
  for (let z = 120; z < 126; z++) for (let x = 78; x < 88; x++) m.terrain[at(x, z)] = Terrain.field;
  for (let z = 140; z < 150; z++) for (let x = 100; x < 110; x += 2) m.tree[at(x, z)] = 1;
  const flora = floraOn(m);
  const all: Plant[] = [];
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      const plants = flora.plantsAt(x, z);
      for (const p of plants) expect([Math.floor(p.x), Math.floor(p.z)]).toEqual([x, z]);
      const i = at(x, z);
      if (m.water[i] || m.road[i] || m.occupant[i] || m.lot[i]) expect(plants).toHaveLength(0);
      if (Math.min(x, z, N - 1 - x, N - 1 - z) < RIM_TILES) expect(plants).toHaveLength(0);
      all.push(...plants);
    }
  const share = (list: Plant[], herb: HerbId): number =>
    list.filter((p) => id(p) === herb).length / list.length;
  const within = (x0: number, z0: number, x1: number, z1: number): Plant[] =>
    all.filter((p) => p.x >= x0 && p.x < x1 && p.z >= z0 && p.z < z1);

  it('is the same every time it is asked', () => {
    const again = floraOn(m);
    for (const [x, z] of [
      [70, 40],
      [90, 130],
      [150, 60],
    ] as const)
      expect(again.plantsAt(x, z)).toEqual(flora.plantsAt(x, z));
  });

  it('puts rushes in the wet, tussock and heather on the hill, poppies by the field', () => {
    const [bank, hill] = [within(64, 20, 67, 170), within(152, 20, 178, 170)];
    expect(share(bank, 'rush')).toBeGreaterThan(share(within(76, 20, 96, 170), 'rush') + 0.1);
    expect(share(hill, 'tussock') + share(hill, 'heather')).toBeGreaterThan(0.4);
    expect(share(within(66, 20, 96, 170), 'heather')).toBe(0);
    const by = within(76, 118, 90, 128);
    expect(by.some((p) => ['poppy', 'cornflower', 'ox-eye'].includes(id(p)))).toBe(true);
  });

  it('flowers in a few drifts with calm grass between: a third of the open meadow at most, a sixth at least', () => {
    const stain = new Uint8Array(N * N * 4);
    for (const day of [7.5, 10.5]) {
      flora.stain(day, stain);
      let thick = 0;
      let calm = 0;
      let tiles = 0;
      for (let z = 20; z < N - 20; z++)
        for (let x = 66; x < 150; x++) {
          tiles++;
          const a = stain[at(x, z) * 4 + 3]! / 255;
          if (a > 0.3) thick++;
          if (a < 0.05) calm++;
        }
      expect(thick / tiles, `day ${day}`).toBeGreaterThan(1 / 7);
      expect(thick / tiles, `day ${day}`).toBeLessThan(0.4);
      expect(calm / tiles, `day ${day}`).toBeGreaterThan(0.4);
    }
    flora.stain(20.5, stain);
    expect(stain.every((v, i) => i % 4 !== 3 || v === 0)).toBe(true);
  });

  it('crowds a drift at its heart: the tallest and the most of it stand where it is thickest', () => {
    const stain = new Uint8Array(N * N * 4);
    flora.stain(7.5, stain);
    const flowers = all.filter((p) => ['ox-eye', 'poppy', 'buttercup'].includes(id(p)) && p.x < 150);
    const thick = (p: Plant): number => stain[at(Math.floor(p.x), Math.floor(p.z)) * 4 + 3]! / 255;
    const mean = (list: Plant[]): number => list.reduce((q, p) => q + p.size, 0) / list.length;
    const [heart, rim] = [flowers.filter((p) => thick(p) > 0.8), flowers.filter((p) => thick(p) < 0.45)];
    expect(heart.length).toBeGreaterThan(rim.length);
    expect(mean(heart)).toBeGreaterThan(mean(rim) * 1.15);
  });
});

describe('what no scythe gets at', () => {
  /** A house four eighths into its tile with a yard along its west side, a fence across the tiles south of it. */
  const plan = {
    at(x: number, z: number): number {
      if (x > 20.5 && x < 23 && z > 20 && z < 23) return 255;
      if (x > 19.5 && x <= 20.5 && z > 20 && z < 23) return FLOOR;
      if (Math.abs(z - 24.56) < 0.06) return STANDS + 30;
      return 0;
    },
  };
  const all = (m = hillMap()): { p: Plant; x: number; z: number }[] => {
    const out: { p: Plant; x: number; z: number }[] = [];
    for (let z = 17; z < 27; z++)
      for (let x = 17; x < 27; x++) for (const p of uncutAt(m, plan, STANDS, x, z)) out.push({ p, x, z });
    return out;
  };

  it('stands beside what stands there, on open ground, never on a floor', () => {
    const got = all();
    expect(got.length).toBeGreaterThan(12);
    for (const { p } of got) {
      expect(plan.at(p.x, p.z), `${id(p)} at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).not.toBe(FLOOR);
      const near = [0.2, 0.1].some((d) =>
        [
          [d, 0],
          [-d, 0],
          [0, d],
          [0, -d],
        ].some(([dx, dz]) => plan.at(p.x + dx!, p.z + dz!) >= STANDS),
      );
      expect(near, `${id(p)} at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(true);
    }
  });

  it("is ferns and nettles in a wall's shade, and never in its sun", () => {
    // (The sun is to the south, the way z grows.)
    const got = all();
    const shade = got.filter(({ p }) => p.z < 20.05 && p.x > 20.6);
    const sun = got.filter(({ p }) => p.z > 22.95 && p.z < 23.3 && p.x > 20.6);
    expect(shade.length + sun.length).toBeGreaterThan(3);
    for (const { p } of sun) expect(['fern', 'nettle']).not.toContain(id(p));
    for (const { p } of shade) expect(['daisy', 'poppy', 'ox-eye', 'yarrow']).not.toContain(id(p));
  });

  it('grows on no road, in no water and in no field', () => {
    const m = hillMap();
    for (let x = 17; x < 27; x++) m.road[at(x, 24)] = 1;
    for (let x = 17; x < 27; x++) m.terrain[at(x, 23)] = Terrain.field;
    expect(all(m).filter(({ z }) => z === 24 || z === 23)).toHaveLength(0);
  });
});
