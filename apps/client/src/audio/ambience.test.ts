import { describe, expect, it } from 'vitest';
import {
  CROWD_AT_SITE,
  CROWD_DUCK,
  crowdReach,
  MAX_VOICES,
  emptyPresence,
  hourWindow,
  mixAmbience,
  owlNight,
  panOf,
  zoomGain,
  type AmbienceConditions,
  type AmbienceScene,
} from './ambience';
import { hearingRadius, sampleScene } from './scene';
import { Terrain, Water, type BuildingView } from '@qoti/sim';

function scene(over: Partial<AmbienceScene> = {}): AmbienceScene {
  return {
    water: emptyPresence(),
    forest: emptyPresence(),
    grass: emptyPresence(),
    height: 0,
    hammer: emptyPresence(),
    anvil: emptyPresence(),
    saw: emptyPresence(),
    market: emptyPresence(),
    homes: emptyPresence(),
    radius: 30,
    ...over,
  };
}

const NOON: AmbienceConditions = {
  hour: 12,
  season: 1,
  weather: 'clear',
  frozen: false,
  festival: false,
  zoom: 60,
  yaw: 0,
};
const ids = (s: AmbienceScene, c = NOON) => mixAmbience(s, c).map((l) => l.id);

describe('ambience mix', () => {
  it('hears the river by water and stops when it freezes', () => {
    const s = scene({ water: { amount: 0.2, dx: 0, dz: 0 } });
    expect(ids(s)).toContain('river');
    expect(ids(s, { ...NOON, season: 3, frozen: true })).not.toContain('river');
  });

  it('has birds by the woods by day and crickets on the grass at night, not in winter or rain', () => {
    const s = scene({ forest: { amount: 0.4, dx: 0, dz: 0 }, grass: { amount: 0.5, dx: 0, dz: 0 } });
    expect(ids(s)).toContain('birds');
    expect(ids(s)).not.toContain('crickets');
    const night = { ...NOON, hour: 23 };
    expect(ids(s, night)).toContain('crickets');
    expect(ids(s, night)).not.toContain('birds');
    expect(ids(s, { ...night, season: 3 })).not.toContain('crickets');
    expect(ids(s, { ...NOON, weather: 'rain' })).not.toContain('birds');
    expect(ids(s, { ...NOON, weather: 'rain' })).toContain('rain');
  });

  it('keeps owls to the woods at night on most nights, and frogs to water on warm nights', () => {
    const s = scene({
      forest: { amount: 0.4, dx: 3, dz: 0 },
      water: { amount: 0.15, dx: 3, dz: 0 },
      grass: { amount: 0.3, dx: 0, dz: 0 },
    });
    const night = { ...NOON, hour: 23, night: 1 };
    const on = [...Array(40).keys()].filter((n) => owlNight(n));
    const off = [...Array(40).keys()].filter((n) => !owlNight(n));
    expect(on.length).toBeGreaterThan(20);
    expect(off.length).toBeGreaterThan(2);
    expect(ids(s, { ...night, night: on[0]! })).toContain('owl');
    expect(ids(s, { ...night, night: off[0]! })).not.toContain('owl');
    // No owls by day, in rain, or with no wood near; no frogs without water or off season.
    expect(ids(s, { ...NOON, night: on[0]! })).not.toContain('owl');
    expect(ids(s, { ...night, night: on[0]!, weather: 'rain' })).not.toContain('owl');
    expect(ids(scene({ grass: s.grass, water: s.water }), { ...night, night: on[0]! })).not.toContain('owl');
    expect(ids(s, night)).toContain('frogs');
    expect(ids(s, { ...night, season: 0 })).toContain('frogs');
    expect(ids(s, { ...night, season: 2 })).not.toContain('frogs');
    expect(ids(s, { ...night, season: 3 })).not.toContain('frogs');
    expect(ids(s, { ...NOON })).not.toContain('frogs');
    expect(ids(scene({ forest: s.forest }), night)).not.toContain('frogs');
    expect(ids(s, { ...night, weather: 'storm' })).not.toContain('frogs');
    // Night air is under everything at night, and not by day.
    expect(ids(scene(), night)).toContain('night-air');
    expect(ids(scene(), NOON)).not.toContain('night-air');
  });

  it('chirps faster on warm nights than cool ones, and louder by the wood than far from it', () => {
    const s = scene({ grass: { amount: 0.5, dx: 0, dz: 0 } });
    const rate = (season: number) =>
      mixAmbience(s, { ...NOON, hour: 23, season }).find((l) => l.id === 'crickets')?.rate ?? 1;
    expect(rate(1)).toBe(1);
    expect(rate(0)).toBeLessThan(rate(1));
    expect(rate(2)).toBeLessThan(rate(1));
  });

  it('plays at most eight voices on a busy summer night', () => {
    const p = { amount: 1, dx: 0, dz: 0 };
    const busy = scene({ water: p, forest: p, grass: p, market: p, homes: { amount: 9, dx: 0, dz: 0 } });
    expect(mixAmbience(busy, { ...NOON, hour: 21, night: 3 }).length).toBeLessThanOrEqual(MAX_VOICES);
  });

  it('works by day: the smithy rings at noon and rests at night', () => {
    const s = scene({ anvil: { amount: 1, dx: 4, dz: 0 } });
    expect(ids(s)).toContain('anvil');
    expect(ids(s, { ...NOON, hour: 22 })).not.toContain('anvil');
  });

  it('fills with a crowd at the festival', () => {
    const lv = mixAmbience(scene(), { ...NOON, hour: 19, festival: true });
    expect(lv.find((l) => l.id === 'crowd')?.gain).toBeCloseTo(CROWD_AT_SITE, 5);
    // Nothing pitched stands in for it: the old drone is not forced on.
    expect(lv.find((l) => l.id === 'murmur')).toBeUndefined();
  });

  it('fades the festival crowd with the distance from the site, to nothing at 40 tiles, and ducks it under the band', () => {
    const at = (d: number, band = false) =>
      mixAmbience(scene(), {
        ...NOON,
        hour: 19,
        festival: true,
        festivalDistance: d,
        bandPlaying: band,
      }).find((l) => l.id === 'crowd')?.gain ?? 0;
    expect(at(0)).toBeGreaterThan(at(10));
    expect(at(10)).toBeGreaterThan(at(25));
    expect(at(25)).toBeGreaterThan(at(38));
    expect(at(40)).toBe(0);
    expect(at(80)).toBe(0);
    expect(at(5, true)).toBeCloseTo(at(5) * CROWD_DUCK, 5);
    expect(crowdReach(0)).toBe(1);
  });

  it('gets quieter with distance and zoom, and windier zoomed out', () => {
    const near = mixAmbience(scene({ water: { amount: 0.2, dx: 2, dz: 0 } }), NOON).find(
      (l) => l.id === 'river',
    )!;
    const far = mixAmbience(scene({ water: { amount: 0.2, dx: 25, dz: 0 } }), NOON).find(
      (l) => l.id === 'river',
    )!;
    expect(far.gain).toBeLessThan(near.gain);
    expect(zoomGain(300)).toBeLessThan(zoomGain(40));
    const windNear = mixAmbience(scene(), NOON).find((l) => l.id === 'wind')!.gain;
    const windFar = mixAmbience(scene(), { ...NOON, zoom: 300 }).find((l) => l.id === 'wind')!.gain;
    expect(windFar).toBeGreaterThan(windNear);
  });

  it('pans by where the sound is on screen, and plays at most eight voices', () => {
    expect(panOf(10, 0, 0, 20)).toBeGreaterThan(0);
    expect(panOf(-10, 0, 0, 20)).toBeLessThan(0);
    // Turned half way round, right becomes left.
    expect(panOf(10, 0, Math.PI, 20)).toBeLessThan(0);
    const p = { amount: 1, dx: 0, dz: 0 };
    const busy = scene({
      water: p,
      forest: p,
      grass: p,
      hammer: p,
      anvil: p,
      saw: p,
      market: p,
      homes: { amount: 9, dx: 0, dz: 0 },
      height: 1,
    });
    const lv = mixAmbience(busy, { ...NOON, weather: 'storm', hour: 10, season: 3, zoom: 30 });
    expect(lv.length).toBeLessThanOrEqual(MAX_VOICES);
    for (let i = 1; i < lv.length; i++) expect(lv[i]!.gain).toBeLessThanOrEqual(lv[i - 1]!.gain);
  });

  it('blows in a snowstorm as it does in any other, with no rain in it', () => {
    const wind = (c: Partial<AmbienceConditions>): number =>
      mixAmbience(scene({}), { ...NOON, season: 3, ...c }).find((l) => l.id === 'wind')!.gain;
    expect(wind({ weather: 'snow', gale: true })).toBe(wind({ weather: 'storm' }));
    expect(wind({ weather: 'snow', gale: true })).toBeGreaterThan(wind({ weather: 'snow' }));
    expect(ids(scene({}), { ...NOON, season: 3, weather: 'snow', gale: true })).not.toContain('rain');
  });

  it('crackles a hearth close by homes in winter, and not on a summer noon', () => {
    const s = scene({ homes: { amount: 8, dx: 2, dz: 0 } });
    expect(ids(s, { ...NOON, season: 3, zoom: 40 })).toContain('hearth');
    expect(ids(s, { ...NOON, season: 2, hour: 20, zoom: 40 })).toContain('hearth');
    expect(ids(s, { ...NOON, zoom: 40 })).not.toContain('hearth');
    expect(ids(s, { ...NOON, season: 3, zoom: 200 })).not.toContain('hearth');
  });

  it('windows hours across midnight', () => {
    expect(hourWindow(23, 20, 5)).toBe(1);
    expect(hourWindow(12, 20, 5)).toBe(0);
    expect(hourWindow(20.5, 20, 5)).toBeCloseTo(0.5);
  });
});

describe('scene sampling', () => {
  it('finds water, woods and working buildings around the focus', () => {
    const size = 64;
    const n = size * size;
    const layers = {
      terrain: new Uint8Array(n),
      water: new Uint8Array(n),
      tree: new Uint8Array(n),
      height: new Uint8Array(n),
      occupant: new Int32Array(n),
    };
    for (let z = 0; z < size; z++) for (let x = 40; x < 44; x++) layers.water[z * size + x] = Water.river;
    for (let z = 0; z < size; z++)
      for (let x = 0; x < 10; x++) layers.terrain[z * size + x] = Terrain.forestFloor;
    const b = (id: number, def: string, x: number, present: number): BuildingView =>
      ({
        id,
        def,
        x,
        z: 32,
        rot: 0,
        builtBy: 0,
        handmade: false,
        stage: 'built',
        foundation: false,
        rt: { present },
      }) as unknown as BuildingView;
    const s = sampleScene(
      layers,
      [b(1, 'smithy', 36, 1), b(2, 'smithy', 30, 0), b(3, 'market-stall', 28, 0)],
      32,
      32,
      60,
      size,
    );
    expect(s.radius).toBe(hearingRadius(60));
    expect(s.water.amount).toBeGreaterThan(0);
    expect(s.water.dx).toBeGreaterThan(0);
    expect(s.forest.dx).toBeLessThan(0);
    expect(s.anvil.amount).toBe(1);
    expect(s.market.amount).toBe(1);
  });

  it('finds the town musicians places: tavern, market, green, fields, a working windmill, homes', () => {
    const size = 64;
    const layers = {
      terrain: new Uint8Array(size * size),
      water: new Uint8Array(size * size),
      tree: new Uint8Array(size * size),
      height: new Uint8Array(size * size),
      occupant: new Uint8Array(size * size),
    };
    const b = (id: number, def: string, x: number, present = 0): BuildingView =>
      ({
        id,
        def,
        x,
        z: 32,
        rot: 0,
        builtBy: 0,
        handmade: false,
        stage: 'built',
        foundation: false,
        rt: { present },
      }) as unknown as BuildingView;
    const green = {
      id: 'village-green',
      discovered: true,
      hinted: false,
      sites: [{ x: 30, z: 32, members: [], tiles: [] }],
    };
    const s = sampleScene(
      layers,
      [
        b(1, 'tavern', 34),
        b(2, 'market-square', 28),
        b(3, 'well', 33),
        b(4, 'farmstead', 36),
        b(5, 'windmill', 31, 0),
        b(6, 'windmill', 29, 1),
        b(7, 'house', 35),
      ],
      32,
      32,
      60,
      size,
      [green as never],
    );
    const p = s.places!;
    expect(p.tavern.amount).toBe(1);
    expect(p.tavern.dx).toBe(2);
    expect(p.market.amount).toBe(1);
    expect(p.green.amount).toBe(2);
    expect(p.fields.amount).toBe(1);
    expect(p.windmill.amount).toBe(1);
    expect(p.windmill.dx).toBe(-3);
    expect(p.cottage.amount).toBe(1);
  });
});
