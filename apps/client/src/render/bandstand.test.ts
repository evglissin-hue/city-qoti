// The bandstand's program. The plan is pure and the same for the same reads (both seats); the
// band plays from 15:00 to 18:00 on dry days outside winter and never on a festival's day, three
// grown villagers with a fiddle, an accordion and a drum up on the deck, a handful listening on open
// ground before the steps and clapping as each tune ends; the program picks the loop, `rest` sends
// them home, and a missing recording is no sound spot at all.
import { content } from '@qoti/content';
import { MOTION } from '@qoti/art';
import {
  footprintSize,
  MAP_SIZE,
  ResidentFlags,
  type BuildingView,
  type ResidentView,
  type Rot4,
} from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { TRACKS } from '../audio/tracks.data';
import {
  BAND_HOURS,
  BAND_NIGHT_HOURS,
  BAND_NIGHT_TURN,
  BAND_RANGE,
  bandDoing,
  bandNight,
  bandPlaying,
  bandRest,
  bandSound,
  CLAP_TICKS,
  hasTrack,
  LISTENING,
  MAX_LISTENERS,
  MAX_NIGHT_LISTENERS,
  ON_THE_BANDSTAND,
  planBand,
  resetBand,
  TUNE_TICKS,
  tuneEnding,
  type BandPlan,
} from './bandstand';
import { listenerPose, playerPose } from './bandstandPoses';
import { bandLight, bandLit, bandSpots } from './layers/bandstand';
import { tickAt } from './moments';
import type { MusicReads } from './musicians';
import { POSE_ORDER } from './poseProviders';

const S = MAP_SIZE;
/** Year 2's day for a season (0 spring to 3 winter) and a day of it (1 to 6). */
const dayIn = (season: number, d: number): number => 24 + season * 6 + d - 1;

interface World extends MusicReads {
  buildings: Map<number, BuildingView>;
  residents: Map<number, ResidentView>;
  weather: { value: { today: string } | null };
  festival: { value: { live?: boolean; day?: number } | null };
}

/** A green with a bandstand (turned `rot`) at (20, 20), a road past it and a dozen grown folk and some children. */
function world(rot: Rot4 = 0, tune?: string): World {
  const occ = new Int32Array(S * S);
  const road = new Uint8Array(S * S);
  for (let x = 2; x <= 60; x++) road[30 * S + x] = 1;
  const buildings = new Map<number, BuildingView>();
  const b = {
    id: 50,
    def: 'bandstand',
    x: 20,
    z: 20,
    rot,
    builtBy: 0,
    handmade: false,
    stage: 'built',
    foundation: false,
    ...(tune ? { custom: { tune } } : {}),
  } as BuildingView;
  buildings.set(50, b);
  const [w, d] = footprintSize(content.buildingById.get('bandstand')!, rot);
  for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) occ[(20 + dz) * S + 20 + dx] = 50;
  const residents = new Map<number, ResidentView>();
  for (let id = 1; id <= 16; id++)
    residents.set(id, {
      id,
      given: `R${id}`,
      family: 'F',
      species: 'mouse',
      stage: id % 4 === 0 ? 'child' : 'adult',
      homeId: 0,
      jobId: 0,
      flags: 0,
    } as unknown as ResidentView);
  return {
    buildings,
    residents,
    chronicle: { value: [] },
    weather: { value: { today: 'clear' } },
    festival: { value: null },
    patterns: new Map(),
    layers: {},
    occupant: (x, z) => occ[z * S + x] ?? 0,
    road: (x, z) => road[z * S + x] ?? 0,
    water: () => 0,
    height: () => 0,
  };
}

const at = (season: number, hour: number, d = 2) => tickAt(dayIn(season, d), hour);

afterEach(() => resetBand());

describe('the bandstand band (P9H)', () => {
  it('plays from three to six on a fair summer day: three grown players, a fiddle, an accordion and a drum', () => {
    const m = world();
    const p = planBand(m, at(1, 12));
    expect(p.stand).toBe(50);
    expect(p.program).toBe('airs');
    expect(p.players.map((q) => q.kind)).toEqual([0, 1, 2]);
    for (const q of p.players) expect(m.residents.get(q.who)!.stage).not.toBe('child');
    expect(new Set(p.players.map((q) => q.who)).size).toBe(3);
    expect(bandPlaying(p, at(1, 14.9))).toBe(false);
    expect(bandPlaying(p, at(1, BAND_HOURS[0]))).toBe(true);
    expect(bandPlaying(p, at(1, 17.9))).toBe(true);
    expect(bandPlaying(p, at(1, BAND_HOURS[1]))).toBe(false);
  });

  it('is the same plan for the same reads (both seats), and another band another day', () => {
    const a = planBand(world(), at(1, 15));
    resetBand();
    const b = planBand(world(), at(1, 15));
    expect(b.players).toEqual(a.players);
    expect(b.listeners).toEqual(a.listeners);
    const days = new Set<string>();
    for (let d = 1; d <= 6; d++) {
      resetBand();
      days.add(
        planBand(world(), at(1, 15, d))
          .players.map((q) => q.who)
          .join(','),
      );
    }
    expect(days.size).toBeGreaterThan(1);
  });

  it('stands the players on the deck within the bandstand, facing its steps, whichever way it turns', () => {
    for (const rot of [0, 1, 2, 3] as const) {
      resetBand();
      const m = world(rot);
      const p = planBand(m, at(1, 15));
      for (const q of p.players) expect(m.occupant(Math.floor(q.x), Math.floor(q.z))).toBe(50);
      // The steps are the bandstand's entrance side: the players face out through it.
      const def = content.buildingById.get('bandstand')!;
      const [w, d] = footprintSize(def, rot);
      const cx = 20 + w / 2;
      const cz = 20 + d / 2;
      const mid = p.players[1]!;
      const out = [Math.sin(mid.heading), Math.cos(mid.heading)];
      const listeners = p.listeners;
      expect(listeners.length).toBeGreaterThanOrEqual(3);
      for (const l of listeners) {
        // In front of the band, on open ground, facing it.
        expect(m.occupant(Math.floor(l.x), Math.floor(l.z))).toBe(0);
        expect((l.x - cx) * out[0]! + (l.z - cz) * out[1]!).toBeGreaterThan(1);
        const look = [Math.sin(l.heading), Math.cos(l.heading)];
        expect(look[0]! * (cx - l.x) + look[1]! * (cz - l.z)).toBeGreaterThan(0);
      }
    }
  });

  it('the listeners are grown, never the band, a handful, each for a while in the band hours', () => {
    const m = world();
    const p = planBand(m, at(1, 15));
    expect(p.listeners.length).toBeLessThanOrEqual(6);
    const band = new Set(p.players.map((q) => q.who));
    for (const l of p.listeners) {
      expect(band.has(l.who)).toBe(false);
      expect(m.residents.get(l.who)!.stage).not.toBe('child');
      expect(l.from).toBeGreaterThanOrEqual(p.from);
      expect(l.to).toBeLessThanOrEqual(p.to);
      expect(l.to - l.from).toBeGreaterThan(50);
    }
  });

  it('has two or more listening through the heart of the afternoon, every day of a summer', () => {
    for (let d = 1; d <= 6; d++) {
      resetBand();
      const p = planBand(world(), at(1, 15, d));
      for (const hour of [15.75, 16, 16.5, 17]) {
        const t = at(1, hour, d);
        const there = p.listeners.filter((l) => t >= l.from && t < l.to).length;
        expect(there, `day ${d} at ${hour}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('rests in winter, in the wet, on a festival day, when told to rest, and with no bandstand', () => {
    const m = world();
    expect(bandRest(m, at(3, 15), m.buildings.get(50)!)).toBe('winter');
    expect(planBand(m, at(3, 15)).stand).toBeNull();
    m.weather.value = { today: 'rain' };
    resetBand();
    expect(planBand(m, at(1, 15)).stand).toBeNull();
    m.weather.value = { today: 'cloudy' };
    m.festival.value = { live: false, day: dayIn(1, 2) };
    resetBand();
    expect(planBand(m, at(1, 15)).stand).toBeNull();
    m.festival.value = null;
    resetBand();
    expect(planBand(m, at(1, 15)).stand).toBe(50);
    resetBand();
    expect(planBand(world(0, 'rest'), at(1, 15)).stand).toBeNull();
    const empty = world();
    empty.buildings.clear();
    resetBand();
    expect(planBand(empty, at(1, 15)).stand).toBeNull();
  });

  it('keeps the town musicians out of the band, and takes the story musician when she is free', () => {
    const m = world();
    const story = m.residents.get(5)!;
    (story as { flags: number }).flags = ResidentFlags.story;
    (story as { species: string }).species = 'rabbit';
    expect(planBand(m, at(1, 15)).players.some((q) => q.who === 5)).toBe(true);
    resetBand();
    const p = planBand(m, at(1, 15), new Set([5, 1]));
    expect(p.players.some((q) => q.who === 5 || q.who === 1)).toBe(false);
    expect(p.listeners.some((l) => l.who === 5 || l.who === 1)).toBe(false);
  });

  it('plays the program: its recorded tunes in turn, one a day, and every one is recorded', () => {
    for (const program of ['airs', 'reels', 'waltzes'] as const) {
      const tunes = TRACKS.filter((t) => new RegExp(`^bandstand-${program}-\\d+$`).test(t.id));
      expect(tunes.length, program).toBeGreaterThanOrEqual(5);
      for (const t of tunes) expect(t.kind, t.id).toBe('loop');
      // A run of days as long as the program plays each tune once, then starts over.
      const run = Array.from({ length: tunes.length }, (_, i) => bandSound(program, 10 + i));
      expect(new Set(run).size).toBe(tunes.length);
      expect(bandSound(program, 10 + tunes.length)).toBe(run[0]);
      for (const id of run)
        expect(
          tunes.some((t) => t.id === id),
          id,
        ).toBe(true);
    }
    // In number order, a gap skipped, and the first named when nothing is recorded.
    const some = [{ id: 'bandstand-airs-1' }, { id: 'bandstand-airs-3' }, { id: 'bandstand-airs-2' }];
    expect([0, 1, 2, 3, -1].map((d) => bandSound('airs', d, some))).toEqual([
      'bandstand-airs-1',
      'bandstand-airs-2',
      'bandstand-airs-3',
      'bandstand-airs-1',
      'bandstand-airs-3',
    ]);
    expect(bandSound('reels', 5, some)).toBe('bandstand-reels-1');
    resetBand();
    const p = planBand(world(0, 'reels'), at(1, 15));
    expect(p.program).toBe('reels');
    expect(p.sound).toBe(bandSound('reels', p.day));
  });

  it('is a live music spot of about twenty tiles while it plays, and none for a missing recording', () => {
    const p = planBand(world(), at(1, 15));
    const spots = bandSpots(p, at(1, 16));
    expect(spots).toHaveLength(1);
    expect(spots[0]).toMatchObject({ sound: p.sound, play: 'loop', music: true, range: BAND_RANGE });
    expect(BAND_RANGE).toBeGreaterThanOrEqual(20);
    expect(bandSpots(p, at(1, 19))).toEqual([]);
    const missing: BandPlan = { ...p, sound: null };
    expect(bandSpots(missing, at(1, 16))).toEqual([]);
    expect(hasTrack('bandstand-polkas-1')).toBe(false);
  });

  it('poses: players play their instrument up on the deck; listeners stand, and clap as a tune ends', () => {
    const p = planBand(world(), at(1, 15));
    const q = p.players[2]!;
    const pose = playerPose(q, 1, 0.2);
    expect(pose).toMatchObject({ motion: MOTION.play, kind: 2, lift: 0.2 });
    const l = p.listeners[0]!;
    const mid = l.from + 5;
    const tuneStart = p.from + Math.floor((mid - p.from) / TUNE_TICKS) * TUNE_TICKS;
    const listening = listenerPose(p, l, 0, tuneStart + 10, 1);
    const clapping = listenerPose(p, l, 0, tuneStart + TUNE_TICKS - CLAP_TICKS + 2, 1);
    if (tuneStart + 10 >= l.from) expect(listening?.motion).not.toBe(MOTION.clap);
    if (tuneStart + TUNE_TICKS - CLAP_TICKS + 2 < l.to) {
      expect(tuneEnding(p, tuneStart + TUNE_TICKS - 2)).toBe(true);
      expect(clapping?.motion).toBe(MOTION.clap);
    }
    expect(listenerPose(p, l, 0, l.to + 1, 1)).toBeNull();
  });

  it('the card says what anyone can see', () => {
    const p = planBand(world(), at(1, 15));
    expect(bandDoing(p, at(1, 16), p.players[0]!.who)).toBe(ON_THE_BANDSTAND);
    expect(ON_THE_BANDSTAND).toBe('Playing on the bandstand');
    const l = p.listeners[0]!;
    expect(bandDoing(p, l.from + 1, l.who)).toBe(LISTENING);
    expect(bandDoing(p, at(1, 19), p.players[0]!.who)).toBeNull();
  });

  it('is asked after the moments and before the doings', () => {
    const order = POSE_ORDER.map((p) => p.id);
    const band = order.indexOf('bandstand');
    expect(band).toBeGreaterThan(order.indexOf('moments'));
    expect(band).toBeLessThan(order.indexOf('doings'));
  });
});

describe('band nights', () => {
  /** The world with the sim's word on tonight: the bandstand's place and its `performance` part. */
  const nightWorld = (performance: number, tune?: string) => {
    const m = world(0, tune) as World & { places: Map<string, unknown> };
    m.places = new Map([
      ['host:50', { def: 'bandstand', members: [50], parts: { performance } }],
      ['host:77', { def: 'tavern', members: [77], parts: {} }],
    ]);
    return m;
  };

  it("reads the night from the bandstand's place alone: a positive performance in its draw", () => {
    const stand = nightWorld(0).buildings.get(50)!;
    expect(bandNight(world(), stand)).toBe(false);
    expect(bandNight(nightWorld(0), stand)).toBe(false);
    expect(bandNight(nightWorld(6), stand)).toBe(true);
    // Another host's show (the theater's) is not the bandstand's night.
    const m = nightWorld(0);
    m.places.set('host:90', { def: 'theater', members: [90], parts: { performance: 8 } });
    expect(bandNight(m, stand)).toBe(false);
    expect(bandNight(nightWorld(6), null)).toBe(false);
  });

  it('keeps the afternoon band and adds an evening set from seven to ten', () => {
    const m = nightWorld(6);
    const afternoon = planBand(m, at(1, 16, 3));
    expect(afternoon.night).toBe(false);
    expect(bandPlaying(afternoon, at(1, 16, 3))).toBe(true);
    expect(bandPlaying(afternoon, at(1, BAND_HOURS[1], 3))).toBe(false);
    const evening = planBand(m, at(1, 20, 3));
    expect(evening.night).toBe(true);
    expect(evening.stand).toBe(50);
    expect(evening.players).toHaveLength(3);
    expect(bandPlaying(evening, at(1, BAND_NIGHT_HOURS[0], 3) - 1)).toBe(false);
    expect(bandPlaying(evening, at(1, BAND_NIGHT_HOURS[0], 3))).toBe(true);
    expect(bandPlaying(evening, at(1, 21.9, 3))).toBe(true);
    expect(bandPlaying(evening, at(1, BAND_NIGHT_HOURS[1], 3))).toBe(false);
    // The plan turns between the sets, and the same reads give the same plan on both seats.
    expect(planBand(m, at(1, BAND_NIGHT_TURN, 3) - 1).night).toBe(false);
    expect(planBand(m, at(1, BAND_NIGHT_TURN, 3)).night).toBe(true);
    resetBand();
    expect(planBand(nightWorld(6), at(1, 20, 3))).toEqual(evening);
  });

  it('plays no evening set on any other night', () => {
    const p = planBand(nightWorld(0), at(1, 20, 3));
    expect(p.night).toBe(false);
    expect(bandPlaying(p, at(1, 20, 3))).toBe(false);
    expect(bandPlaying(planBand(world(), at(1, 20, 3)), at(1, 20, 3))).toBe(false);
  });

  it('gathers more of the town than an afternoon does, and they stay', () => {
    const night = planBand(nightWorld(6), at(1, 20, 3));
    resetBand();
    const day = planBand(nightWorld(6), at(1, 16, 3));
    expect(day.listeners.length).toBeLessThanOrEqual(MAX_LISTENERS);
    expect(night.listeners.length).toBeGreaterThan(MAX_LISTENERS);
    expect(night.listeners.length).toBeLessThanOrEqual(MAX_NIGHT_LISTENERS);
    const mid = at(1, 20.5, 3);
    expect(night.listeners.filter((l) => mid >= l.from && mid < l.to).length).toBe(night.listeners.length);
    const who = new Set([...night.players, ...night.listeners].map((q) => q.who));
    expect(who.size).toBe(night.players.length + night.listeners.length);
    expect(bandDoing(night, mid, night.listeners[0]!.who)).toBe(LISTENING);
  });

  it('is lit for its evening: lanterns from the turn to the last tune, in the light of its place', () => {
    const m = nightWorld(6);
    const afternoon = planBand(m, at(1, 16, 3));
    expect(bandLit(afternoon, at(1, 16, 3))).toBe(false);
    const evening = planBand(m, at(1, 20, 3));
    expect(bandLit(evening, at(1, BAND_NIGHT_TURN, 3))).toBe(true);
    expect(bandLit(evening, at(1, 21.9, 3))).toBe(true);
    expect(bandLit(evening, at(1, BAND_NIGHT_HOURS[1], 3))).toBe(false);
    expect(bandLit(null, at(1, 20, 3))).toBe(false);
    const candles = bandLight(evening, 'old');
    const gas = bandLight(evening, 'steam');
    expect(candles).toHaveLength(1);
    expect(candles[0]!.x).toBe(evening.x);
    expect(candles[0]!.z).toBe(evening.z);
    expect(gas[0]!.color).not.toBe(candles[0]!.color);
    resetBand();
    expect(bandLit(planBand(nightWorld(0), at(1, 20, 3)), at(1, 20, 3))).toBe(false);
  });

  it("is the sim's to call: rain, winter and a resting program do not send it home, a festival does", () => {
    const wet = nightWorld(6);
    wet.weather.value = { today: 'rain' };
    expect(bandPlaying(planBand(wet, at(1, 16, 3)), at(1, 16, 3))).toBe(false);
    expect(bandPlaying(planBand(wet, at(1, 20, 3)), at(1, 20, 3))).toBe(true);
    resetBand();
    expect(bandPlaying(planBand(nightWorld(6), at(3, 20, 3)), at(3, 20, 3))).toBe(true);
    resetBand();
    const resting = planBand(nightWorld(6, 'rest'), at(1, 20, 3));
    expect(resting.program).toBe('airs');
    expect(bandPlaying(resting, at(1, 20, 3))).toBe(true);
    resetBand();
    const fest = nightWorld(6);
    fest.festival.value = { live: true, day: dayIn(1, 3) };
    expect(bandPlaying(planBand(fest, at(1, 20, 3)), at(1, 20, 3))).toBe(false);
  });
});
