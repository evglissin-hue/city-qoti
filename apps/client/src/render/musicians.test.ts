// The musicians' plan (render/musicians.ts), its poses and its sound spots. The plan is pure and
// the same for the same Mirror (both seats); musicians are out only in their hours, their weather
// and their places, never two of a place; nobody stands in a wall, on a road's middle or on water;
// the carolers go out only on winter evenings and never in a storm.
import { content } from '@qoti/content';
import {
  entranceTiles,
  footprintSize,
  MAP_SIZE,
  ResidentFlags,
  TICKS_PER_HOUR,
  type BuildingView,
  type ResidentView,
  type Rot4,
} from '@qoti/sim';
import { MOTION } from '@qoti/art';
import { afterEach, describe, expect, it } from 'vitest';
import { TRACKS } from '../audio/tracks.data';
import { setTuneBook, tunesOf, turnOf } from '../audio/tunes';
import { BUSKER_RANGE, humOf, musicSpots } from './layers/musicians';
import { tickAt, walkable } from './moments';
import { musicianPoses, poseOf, rolesOf } from './musicianPoses';
import { chipWords } from '../ui/panels/cardWords';
import {
  buskersAt,
  carolAt,
  CAROL_HOURS,
  CAROL_PACE,
  CAROLING,
  MIN_STOP,
  MUSIC_HOURS,
  musicianDoing,
  planMusicians,
  PLAYING,
  resetMusicians,
  setMusiciansHour,
  type MusicReads,
} from './musicians';
import { POSE_ORDER } from './poseProviders';

/** Year 2's day for a season (0 spring to 3 winter) and a day of it (1 to 6). */
const dayIn = (season: number, d: number): number => 24 + season * 6 + d - 1;
const S = MAP_SIZE;

interface World extends MusicReads {
  buildings: Map<number, BuildingView>;
  residents: Map<number, ResidentView>;
  weather: { value: { today: string } | null };
  festival: { value: { live?: boolean } | null };
}

/** A village: a road along z = 18 with eight cottages on it, and a stall, a well, a farm and a mill to the south. */
function world(): World {
  const occ = new Int32Array(S * S);
  const road = new Uint8Array(S * S);
  const water = new Uint8Array(S * S);
  const field = new Int32Array(S * S);
  for (let x = 2; x <= 60; x++) road[18 * S + x] = 1;
  for (let x = 2; x <= 60; x++) water[40 * S + x] = 1;
  const buildings = new Map<number, BuildingView>();
  const put = (id: number, def: string, x: number, z: number, rot: Rot4): void => {
    buildings.set(id, {
      id,
      def,
      x,
      z,
      rot,
      builtBy: 0,
      handmade: false,
      stage: 'built',
      foundation: false,
    } as BuildingView);
    const [w, d] = footprintSize(content.buildingById.get(def)!, rot);
    for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) occ[(z + dz) * S + x + dx] = id;
  };
  for (let i = 0; i < 4; i++) put(101 + i, 'cottage', 6 + i * 6, 16, 0);
  for (let i = 0; i < 4; i++) put(105 + i, 'cottage', 6 + i * 6, 19, 2);
  put(120, 'market-stall', 6, 28, 0);
  put(121, 'well', 18, 28, 0);
  put(122, 'farmstead', 28, 28, 0);
  put(123, 'windmill', 44, 28, 0);
  for (let z = 33; z <= 35; z++) for (let x = 26; x <= 34; x++) field[z * S + x] = 122;
  const residents = new Map<number, ResidentView>();
  let id = 1;
  for (let h = 0; h < 8; h++)
    for (const stage of ['adult', 'adult', 'child'] as const) {
      residents.set(id, {
        id,
        given: `R${id}`,
        family: 'F',
        species: 'mouse',
        stage,
        traits: [],
        householdId: 10 + h,
        homeId: 101 + h,
        jobId: id === 4 ? 122 : id === 7 ? 123 : 0,
        tier: 'basic',
        wishId: 0,
        moodBand: 'content',
        bond: 0,
        look: id * 7,
        flags: 0,
        ...(stage === 'child' ? { bornDay: 0 } : {}),
      } as unknown as ResidentView);
      id++;
    }
  return {
    buildings,
    residents,
    chronicle: { value: [] },
    weather: { value: { today: 'clear' } },
    festival: { value: null },
    patterns: new Map(),
    layers: { fieldOwner: field },
    occupant: (x, z) => occ[z * S + x] ?? 0,
    road: (x, z) => road[z * S + x] ?? 0,
    water: (x, z) => water[z * S + x] ?? 0,
    height: () => 0,
  };
}

const inWall = (m: World, x: number, z: number): boolean => m.occupant(Math.floor(x), Math.floor(z)) !== 0;
const wet = (m: World, x: number, z: number): boolean => m.water(Math.floor(x), Math.floor(z)) !== 0;

afterEach(() => {
  resetMusicians();
  setTuneBook([]);
});

describe('the musicians of the day', () => {
  it('keep the hours of their loops, so each is seen when their tune is heard', () => {
    for (const [place, hours] of Object.entries(MUSIC_HOURS)) {
      const loop = TRACKS.find((t) => t.kind === 'loop' && t.place === place)!;
      expect(loop.hours, place).toEqual(hours);
    }
  });

  it('plan one player a place, each a different grown resident, in the open by their place', () => {
    const m = world();
    const day = dayIn(1, 3);
    const plan = planMusicians(m, tickAt(day, 10.5));
    expect(plan.buskers.map((b) => b.place).sort()).toEqual(['fields', 'green', 'market', 'windmill']);
    expect(new Set(plan.buskers.map((b) => b.who)).size).toBe(4);
    for (const b of plan.buskers) {
      expect(m.residents.get(b.who)!.stage, b.place).not.toBe('child');
      expect(inWall(m, b.x, b.z), b.place).toBe(false);
      expect(wet(m, b.x, b.z), b.place).toBe(false);
      expect(m.road(Math.floor(b.x), Math.floor(b.z)), b.place).toBe(0);
      expect(m.layers.fieldOwner![Math.floor(b.z) * S + Math.floor(b.x)], b.place).toBe(0);
      const a = m.buildings.get(b.anchor)!;
      expect(Math.hypot(b.x - a.x, b.z - a.z), b.place).toBeLessThan(8);
    }
    // The miller is the mill's own worker, the piper a farm hand.
    expect(plan.buskers.find((b) => b.place === 'windmill')!.who).toBe(7);
    expect(plan.buskers.find((b) => b.place === 'fields')!.who).toBe(4);
    expect(plan.buskers.find((b) => b.place === 'market')).toMatchObject({ kind: 3, prop: 'lute' });
    expect(plan.buskers.find((b) => b.place === 'windmill')).toMatchObject({ kind: 5, prop: null });
  });

  it('is pure: the same Mirror plans the same on both seats, whatever was planned before', () => {
    const day = dayIn(1, 3);
    const a = planMusicians(world(), tickAt(day, 10));
    resetMusicians();
    planMusicians(world(), tickAt(dayIn(3, 2), 19));
    resetMusicians();
    const b = planMusicians(world(), tickAt(day, 15));
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('are out only in their hours', () => {
    const m = world();
    const day = dayIn(1, 3);
    const plan = planMusicians(m, tickAt(day, 10));
    for (let h = 0; h < 24; h += 0.5) {
      const out = buskersAt(plan, tickAt(day, h)).map((b) => b.place);
      for (const [place, [from, to]] of Object.entries(MUSIC_HOURS))
        expect(out.includes(place as never), `${place} at ${h}`).toBe(h >= from && h < to);
    }
  });

  it('tell the card what they are doing in their hours, as the sim has them at home', () => {
    const m = world();
    const day = dayIn(1, 3);
    const plan = planMusicians(m, tickAt(day, 10));
    expect(plan.buskers.length).toBe(4);
    for (const b of plan.buskers) {
      expect(musicianDoing(plan, b.from, b.who)).toBe(PLAYING[b.place]);
      expect(musicianDoing(plan, b.from - 1, b.who)).toBeNull();
      expect(musicianDoing(plan, b.to, b.who)).toBeNull();
    }
    const idle = [...m.residents.keys()].find((id) => !plan.buskers.some((b) => b.who === id))!;
    expect(musicianDoing(plan, tickAt(day, 12), idle)).toBeNull();
    // Each says it whole on the card's chip.
    for (const w of [...Object.values(PLAYING), CAROLING]) expect(chipWords(w)).toBe(w);
  });

  it('stay in for rain, snow, storms and the festival; the miller keeps his door but not in a storm', () => {
    const m = world();
    const t = tickAt(dayIn(1, 3), 10);
    m.weather.value = { today: 'rain' };
    expect(planMusicians(m, t).buskers.map((b) => b.place)).toEqual(['windmill']);
    m.weather.value = { today: 'storm' };
    expect(planMusicians(m, t).buskers).toEqual([]);
    m.weather.value = { today: 'clear' };
    m.festival.value = { live: true };
    expect(planMusicians(m, t).buskers).toEqual([]);
    m.festival.value = null;
    // In winter the green and the fields are empty.
    expect(
      planMusicians(m, tickAt(dayIn(3, 3), 10))
        .buskers.map((b) => b.place)
        .sort(),
    ).toEqual(['market', 'windmill']);
  });

  it('give the green to the story musician when she lives here', () => {
    const m = world();
    const juniper = m.residents.get(13)!;
    juniper.species = 'rabbit';
    juniper.flags = ResidentFlags.story;
    const plan = planMusicians(m, tickAt(dayIn(1, 3), 10));
    expect(plan.buskers.find((b) => b.place === 'green')!.who).toBe(13);
  });

  it('play a different tune of the place each day, and stage the player with the instrument', () => {
    const m = world();
    const day = dayIn(1, 3);
    // The library's own market tunes (P7's three takes, P9M's fourth and P9M2's fifth and
    // sixth), so as many days running hear them all.
    setTuneBook(TRACKS);
    const market = tunesOf(TRACKS, 'old', 'market');
    expect(market.length).toBeGreaterThanOrEqual(6);
    const heard = new Set<string>();
    for (let d = day; d < day + market.length; d++) {
      resetMusicians();
      const plan = planMusicians(m, tickAt(d, 10));
      expect(plan.turns.market).toBe(turnOf('market', d));
      const spots = musicSpots(plan, tickAt(d, 10), 'old');
      // One spot a player, each live music with a tune of its own place.
      expect(new Set(spots.map((s) => s.key)).size).toBe(spots.length);
      for (const s of spots) expect(s).toMatchObject({ play: 'loop', music: true, range: BUSKER_RANGE });
      heard.add(spots.find((s) => s.key === 'musicians:market')!.sound);
    }
    expect([...heard].sort()).toEqual(market.map((t) => t.id).sort());
    for (const id of ['old-loop-market-5', 'old-loop-market-6']) expect(heard.has(id), id).toBe(true);
    expect(tunesOf(TRACKS, 'old', 'tavern').length).toBeGreaterThan(0);
    // Out of hours there is nothing to hear and nobody staged.
    const plan = planMusicians(m, tickAt(day + 2, 10));
    expect(musicSpots(plan, tickAt(day + 2, 20), 'old')).toEqual([]);
    const roles = rolesOf(plan);
    const lute = plan.buskers.find((b) => b.place === 'market')!;
    expect(poseOf(plan, roles.get(lute.who), tickAt(day + 2, 10), 0)).toMatchObject({
      x: lute.x,
      z: lute.z,
      motion: MOTION.play,
      kind: 3,
      prop: 'lute',
    });
    expect(poseOf(plan, roles.get(lute.who), tickAt(day + 2, 20), 0)).toBeNull();
  });

  it('follow the pinned hour for shots, and rank between a moment and a doing', () => {
    const m = world();
    const night = tickAt(dayIn(1, 3), 23);
    setMusiciansHour(10.5);
    expect(buskersAt(planMusicians(m, night), tickAt(dayIn(1, 3), 10.5)).length).toBe(4);
    const order = POSE_ORDER.map((p) => p.id);
    expect(order.indexOf('moments')).toBeLessThan(order.indexOf('musicians'));
    expect(order.indexOf('musicians')).toBeLessThan(order.indexOf('doings'));
    expect(musicianPoses.priority).toBe(15);
  });
});

describe('the carolers', () => {
  const evening = (m: World, season = 3): ReturnType<typeof planMusicians> =>
    planMusicians(m, tickAt(dayIn(season, 3), 19));

  it('go out only on winter evenings, never in a storm or on a festival night', () => {
    const m = world();
    for (const season of [0, 1, 2]) {
      expect(evening(m, season).carol, `season ${season}`).toBeNull();
      resetMusicians();
    }
    m.weather.value = { today: 'storm' };
    expect(evening(m).carol).toBeNull();
    m.weather.value = { today: 'snow' };
    const carol = evening(m).carol!;
    expect(carol).not.toBeNull();
    const day = dayIn(3, 3);
    expect(carol.from).toBe(tickAt(day, CAROL_HOURS[0]));
    expect(carol.to).toBe(tickAt(day, CAROL_HOURS[1]));
    expect(carolAt(carol, carol.from - 1)).toBeNull();
    expect(carolAt(carol, carol.to)).toBeNull();
    m.festival.value = { live: true };
    expect(evening(m).carol).toBeNull();
  });

  it('are out caroling on the card while the round lasts, and their listeners are at home', () => {
    const plan = evening(world());
    const c = plan.carol!;
    for (const id of c.singers) {
      expect(musicianDoing(plan, c.from, id)).toBe(CAROLING);
      expect(musicianDoing(plan, c.to - 1, id)).toBe(CAROLING);
      expect(musicianDoing(plan, c.to, id)).toBeNull();
    }
    for (const l of c.stops[0]!.listeners) expect(musicianDoing(plan, c.stops[0]!.from, l.id)).toBeNull();
  });

  it('are four or five grown villagers on a round of six to ten homes, each sung at for a while', () => {
    const carol = evening(world()).carol!;
    expect(carol.singers.length).toBeGreaterThanOrEqual(4);
    expect(carol.singers.length).toBeLessThanOrEqual(5);
    expect(new Set(carol.singers).size).toBe(carol.singers.length);
    expect(carol.stops.length).toBeGreaterThanOrEqual(6);
    expect(carol.stops.length).toBeLessThanOrEqual(10);
    expect(new Set(carol.stops.map((s) => s.home)).size).toBe(carol.stops.length);
    for (const s of carol.stops) {
      expect(s.to - s.from).toBeGreaterThanOrEqual(MIN_STOP);
      expect(s.listeners.length).toBeGreaterThan(0);
      // Nobody listens at their own door while out singing.
      for (const l of s.listeners) expect(carol.singers).not.toContain(l.id);
    }
    // The stops and the walks between them fill the evening in order.
    for (let i = 1; i < carol.stops.length; i++) {
      const leg = carol.legs[i - 1]!;
      const walk = Math.ceil(leg.cum[leg.cum.length - 1]! / CAROL_PACE);
      expect(carol.stops[i]!.from).toBe(carol.stops[i - 1]!.to + walk);
    }
    expect(carol.stops[carol.stops.length - 1]!.to).toBeLessThanOrEqual(carol.to);
  });

  it('stand nobody in a wall or on water all evening, and bring each household to its door', () => {
    const m = world();
    const plan = evening(m);
    const carol = plan.carol!;
    const roles = rolesOf(plan);
    const doors = new Set<number>();
    for (let t = carol.from; t < carol.to; t += 3) {
      const at = carolAt(carol, t)!;
      expect(at).not.toBeNull();
      for (const id of carol.singers) {
        const p = poseOf(plan, roles.get(id), t, 0)!;
        expect(p.prop).toBe('lantern');
        expect(walkable(m, p.x, p.z), `singer ${id} at ${t}`).toBe(true);
      }
      if (at.stop < 0) continue;
      const s = carol.stops[at.stop]!;
      for (const l of s.listeners) {
        const p = poseOf(plan, roles.get(l.id), t, 0);
        if (!p) continue;
        doors.add(s.home);
        expect(inWall(m, p.x, p.z) || wet(m, p.x, p.z), `listener ${l.id}`).toBe(false);
        // On their own doorstep: within a tile of the home's door.
        const b = m.buildings.get(s.home)!;
        const { front } = entranceTiles(content.buildingById.get(b.def)!, b.x, b.z, b.rot as Rot4);
        expect(Math.hypot(p.x - front[0] - 0.5, p.z - front[1] - 0.5)).toBeLessThan(1);
      }
    }
    expect(doors.size).toBe(carol.stops.length);
  });

  it('hum as live music that follows them, one take a night, silent until the takes exist', () => {
    const m = world();
    const plan = evening(m);
    const t = plan.carol!.from + TICKS_PER_HOUR;
    expect(humOf(0)).toBeNull();
    expect(musicSpots(plan, t, 'old')).toEqual([]);
    setTuneBook([
      { id: 'carol-hum-1', kind: 'loop', era: 'old' },
      { id: 'carol-hum-2', kind: 'loop', era: 'old' },
    ]);
    const at = carolAt(plan.carol!, t)!;
    expect(musicSpots(plan, t, 'old')).toEqual([
      {
        key: 'musicians:carol',
        sound: humOf(plan.carol!.turn),
        x: at.x,
        z: at.z,
        play: 'loop',
        music: true,
        range: 14,
      },
    ]);
    expect(new Set([humOf(0), humOf(1)]).size).toBe(2);
  });
});
