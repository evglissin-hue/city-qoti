// P12.0: watched ground (systems/threats/watched.ts) and what a flood spares (systems/weather/spared.ts).
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import {
  MAP_SIZE,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  WATCHED,
  WATCHED_NOW,
  WATCHED_TONIGHT,
} from '../../src/constants';
import type { SimEvent, WorldState } from '../../src/contracts';
import { Flags } from '../../src/map/layers';
import { findById } from '../../src/state/entities';
import { placeState } from '../../src/state/evenings';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { placeIndex } from '../../src/systems/places';
import { occupy } from '../../src/systems/places/occupancy';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { isFlooded } from '../../src/systems/seasons/api';
import { litTiles, towerRange } from '../../src/systems/threats/api';
import {
  invalidateWatched,
  WATCHED_FOLK,
  WATCHED_PLACE_REACH,
  WATCHED_POST_REACH,
  WATCHED_USUAL,
  watchedDistance,
  watchedNow,
  watchedTiles,
  watchedTonight,
  watchedView,
} from '../../src/systems/threats/watched';
import { flood } from '../../src/systems/weather';
import { SPARED_ASKS, sparedBy } from '../../src/systems/weather/spared';
import { RoundFlags } from '../../src/constants';
import { createTickCtx, runTick } from '../../src/turn';
import { buildView } from '../../src/view';
import { placeFree, tickAt } from '../fixtures/seasonsPlace';
import { raidAtDusk, threatFixture } from '../fixtures/threat';
import { villageFixture } from '../fixtures/village';

const S = MAP_SIZE;
const xz = (t: number): [number, number] => [t % S, Math.floor(t / S)];

/** Every tile whose flags hold `bit`. */
function tilesWith(state: WorldState, bit: number): number[] {
  const out: number[] = [];
  const flags = watchedTiles(state);
  for (let i = 0; i < flags.length; i++) if (flags[i]! & bit) out.push(i);
  return out;
}

describe('watched ground', () => {
  it('lit: exactly the tiles the raids call lit', () => {
    const { state } = threatFixture();
    const lit = [...litTiles(state)].sort((a, b) => a - b);
    expect(lit.length).toBeGreaterThan(0);
    expect(tilesWith(state, WATCHED.lit)).toEqual(lit);
    for (const t of lit) expect(watchedNow(state, t)).toBe(true);
  });

  it('folk: a place with a crowd on its seats watches the ground about it, and only while they sit', () => {
    const { state } = villageFixture();
    bumpPlaceInputs(state);
    const place = placeIndex(state).places.find((p) => !p.household);
    expect(place).toBeDefined();
    expect(tilesWith(state, WATCHED.folk)).toEqual([]);
    const folk = state.residents.filter((r) => r.stage !== 'child').slice(0, WATCHED_FOLK);
    for (const r of folk.slice(0, WATCHED_FOLK - 1)) occupy(state, place!.id, r, RoundFlags.seated);
    invalidateWatched(state);
    expect(tilesWith(state, WATCHED.folk)).toEqual([]);
    occupy(state, place!.id, folk[WATCHED_FOLK - 1]!, RoundFlags.seated);
    invalidateWatched(state);
    const watched = new Set(tilesWith(state, WATCHED.folk));
    for (const t of place!.tiles) {
      const [x, z] = xz(t);
      expect(watched.has(t)).toBe(true);
      expect(watched.has((z + WATCHED_PLACE_REACH) * S + x)).toBe(true);
      expect(watched.has(z * S + x - WATCHED_PLACE_REACH)).toBe(true);
    }
    // Nothing farther out than the reach.
    for (const t of watched) {
      const [x, z] = xz(t);
      const near = place!.tiles.some((p) => {
        const [px, pz] = xz(p);
        return Math.abs(px - x) <= WATCHED_PLACE_REACH && Math.abs(pz - z) <= WATCHED_PLACE_REACH;
      });
      expect(near).toBe(true);
    }
    // The next tick's count starts again: nobody is there.
    state.tick += 1;
    expect(tilesWith(state, WATCHED.folk)).toEqual([]);
  });

  it('usual: a place that drew a crowd on the last closed evening is expected tonight, not watched now', () => {
    const { state } = villageFixture();
    bumpPlaceInputs(state);
    state.tick = tickAt(0, 2, 2, 10);
    const place = placeIndex(state).places.find((p) => !p.household)!;
    let row = placeState(state, place.id);
    if (!row) {
      row = {
        id: place.id,
        name: 'The Benches',
        visitors: [0],
        takings: [0],
        sold: [0],
        served: [0],
        firstDay: 0,
        seenDay: 0,
      };
      state.places.push(row);
      state.places.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    }
    row.visitors = [WATCHED_USUAL - 1];
    invalidateWatched(state);
    expect(tilesWith(state, WATCHED.usual)).toEqual([]);
    row.visitors = [WATCHED_USUAL];
    invalidateWatched(state);
    const t = place.tiles[0]!;
    expect(watchedTiles(state)[t]! & WATCHED.usual).toBe(WATCHED.usual);
    expect(watchedTonight(state, t)).toBe(true);
    expect(watchedTiles(state)[t]! & WATCHED.folk).toBe(0);
    // During the evening the last entry is the evening under way: the one before it counts.
    state.tick = tickAt(0, 2, 2, content.places.eveningHour + 1);
    row.visitors = [WATCHED_USUAL, 2];
    expect(watchedTiles(state)[t]! & WATCHED.usual).toBe(WATCHED.usual);
    row.visitors = [2, WATCHED_USUAL];
    invalidateWatched(state);
    expect(watchedTiles(state)[t]! & WATCHED.usual).toBe(0);
  });

  it('tower and post: a crewed tower watches its range, a Watch member out in a raid the ground about them', () => {
    const f = raidAtDusk();
    const s = f.state;
    const tower = findById(s.buildings, f.watchtower)!;
    const range = towerRange(tower);
    expect(range).toBeGreaterThan(0);
    const flags = watchedTiles(s);
    expect(flags[tower.z * S + tower.x]! & WATCHED.tower).toBe(WATCHED.tower);
    expect(flags[(tower.z + range) * S + tower.x + range]! & WATCHED.tower).toBe(WATCHED.tower);
    expect(flags[(tower.z + range + 1) * S + tower.x]! & WATCHED.tower).toBe(0);
    const out = s.raid!.watch.filter((w) => w.state === 'guard' || w.state === 'intercept');
    expect(out.length).toBeGreaterThan(0);
    for (const w of out) {
      const r = findById(s.residents, w.resident)!;
      if (r.inside) continue;
      const [x, z] = xz(r.tile);
      expect(flags[r.tile]! & WATCHED.post).toBe(WATCHED.post);
      expect(flags[z * S + x + WATCHED_POST_REACH]! & WATCHED.post).toBe(WATCHED.post);
    }
    // With no Watch out, no tower has a crew and nobody is on post.
    for (const w of s.raid!.watch) w.state = 'home';
    invalidateWatched(s);
    expect(tilesWith(s, WATCHED.tower | WATCHED.post)).toEqual([]);
  });

  it('outside a raid, the towers the Watch as it stands would crew count, and nobody is on post', () => {
    const f = threatFixture();
    const s = f.state;
    expect(s.raid).toBeNull();
    const tower = findById(s.buildings, f.watchtower)!;
    expect(watchedTiles(s)[tower.z * S + tower.x]! & WATCHED.tower).toBe(WATCHED.tower);
    expect(tilesWith(s, WATCHED.post)).toEqual([]);
    s.watch.members = s.watch.members.slice(0, 1);
    invalidateWatched(s);
    expect(tilesWith(s, WATCHED.tower)).toEqual([]);
  });

  it('the masks: now is light, folk, post and tower; tonight swaps folk for usual', () => {
    expect(WATCHED_NOW).toBe(WATCHED.lit | WATCHED.folk | WATCHED.post | WATCHED.tower);
    expect(WATCHED_TONIGHT).toBe(WATCHED.lit | WATCHED.usual | WATCHED.post | WATCHED.tower);
    const bits = [WATCHED.lit, WATCHED.folk, WATCHED.post, WATCHED.tower, WATCHED.usual];
    expect(new Set(bits).size).toBe(bits.length);
    for (const b of bits) expect(b > 0 && b < 256 && (b & (b - 1)) === 0).toBe(true);
  });

  it('measures the distance to watched ground as a square, up to a limit', () => {
    const { state } = threatFixture();
    const lit = [...litTiles(state)];
    const far = lit.reduce((a, b) => Math.max(a, b));
    const [x, z] = xz(far);
    expect(watchedDistance(state, far, WATCHED.lit, 6)).toBe(0);
    // Straight down from the lowest, rightmost lit tile nothing else is lit.
    for (let d = 1; d <= 6; d++) {
      const t = (z + d) * S + x;
      if (watchedTiles(state)[t]! & WATCHED.lit) continue;
      expect(watchedDistance(state, t, WATCHED.lit, 6)).toBe(d);
    }
    expect(watchedDistance(state, (z + 9) * S + x, WATCHED.lit, 6)).toBe(7);
    expect(watchedDistance(state, 3 * S + 3, WATCHED.lit, 6)).toBe(7);
  });

  it('is a pure function of saved state: a seat that loads mid-raid reads the same ground', () => {
    const s = raidAtDusk().state;
    const ctx = createTickCtx(s);
    for (let i = 0; i < 30; i++) runTick(s, ctx);
    const partner = deserialize(serialize(s));
    expect(Array.from(watchedTiles(partner))).toEqual(Array.from(watchedTiles(s)));
    const ctx2 = createTickCtx(partner);
    for (let i = 0; i < 30; i++) {
      runTick(s, ctx);
      runTick(partner, ctx2);
    }
    expect(Array.from(watchedTiles(partner))).toEqual(Array.from(watchedTiles(s)));
    expect(hashState(partner)).toBe(hashState(s));
  });

  it('reading it changes nothing: the hash is the same with and without the reads', () => {
    const a = raidAtDusk().state;
    const b = raidAtDusk().state;
    const ca = createTickCtx(a);
    const cb = createTickCtx(b);
    for (let i = 0; i < 60; i++) {
      runTick(a, ca);
      runTick(b, cb);
      watchedTiles(b);
      watchedView(b);
    }
    expect(hashState(b)).toBe(hashState(a));
  });
});

describe('both seats, a raid night', () => {
  function play(reads: boolean): { hashes: string[]; events: number; state: WorldState } {
    const s = threatFixture().state;
    s.tick = tickAt(0, 2, 4, 17);
    const ctx = createTickCtx(s);
    const hashes: string[] = [];
    let events = 0;
    for (let i = 0; i < 14 * TICKS_PER_HOUR; i++) {
      runTick(s, ctx);
      if (reads) watchedTiles(s);
      events += ctx.events.filter((e: SimEvent) => e.e === 'watched.updated').length;
      ctx.events.length = 0;
      if (i % TICKS_PER_HOUR === 0) hashes.push(hashState(s));
      if (i > 2 * TICKS_PER_HOUR && !s.raid) break;
    }
    hashes.push(hashState(s));
    return { hashes, events, state: s };
  }

  it('hash alike hour by hour, whoever reads the watched ground, and the view goes out on the hour', () => {
    const a = play(false);
    const b = play(true);
    expect(b.hashes).toEqual(a.hashes);
    expect(a.state.raid).toBeNull();
    expect(a.state.threats.history).toHaveLength(1);
    // On the hour from 17:00 until the raid is over (the loop stops there).
    expect(a.events).toBeGreaterThanOrEqual(3);
    expect(b.events).toBe(a.events);
  }, 240000);
});

describe('the watched view', () => {
  it('rides in the full view and the hourly event, a copy each time', () => {
    const { state } = threatFixture();
    const view = buildView(state).watched!;
    expect(view.flags).toHaveLength(S * S);
    expect(view.flags).not.toBe(watchedTiles(state));
    expect(Array.from(view.flags)).toEqual(Array.from(watchedTiles(state)));
    // On the hour in the evening; never at noon.
    state.tick = tickAt(0, 2, 2, 12) - 1;
    const ctx = createTickCtx(state);
    runTick(state, ctx);
    expect(ctx.events.some((e: SimEvent) => e.e === 'watched.updated')).toBe(false);
    ctx.events.length = 0;
    state.tick = tickAt(0, 2, 2, content.places.eveningHour) - 1;
    runTick(state, ctx);
    const sent = ctx.events.filter((e: SimEvent) => e.e === 'watched.updated');
    expect(sent).toHaveLength(1);
  });

  it('a sandbox valley sends none', () => {
    const { state } = threatFixture();
    state.settings.mode = 'sandbox';
    state.tick = tickAt(0, 2, 2, content.places.eveningHour) - 1;
    const ctx = createTickCtx(state);
    runTick(state, ctx);
    expect(ctx.events.some((e: SimEvent) => e.e === 'watched.updated')).toBe(false);
  });
});

describe('what a flood spares', () => {
  function bank(): { state: WorldState; a: number; b: number; v: WorldState['weather']['events'][number] } {
    const { state } = villageFixture();
    const one = placeFree(state, 'storehouse', 150, 150);
    one.x = 96;
    one.z = 130;
    const two = placeFree(state, 'storehouse', 160, 150);
    two.x = 96;
    two.z = 140;
    for (let z = 130; z < 144; z++)
      for (let x = 94; x < 100; x++) state.map.flags[z * S + x]! |= Flags.floodplain;
    const grain = content.goodIndex.get('grain')!;
    for (const s of [one, two]) {
      s.rt!.store[grain] = 100;
      s.rt!.condition = 100;
    }
    const v = {
      id: 77,
      event: 'flood',
      start: state.tick,
      end: state.tick + TICKS_PER_DAY,
      forecastTick: state.tick - TICKS_PER_DAY,
    };
    state.weather.events.push(v);
    return { state, a: one.id, b: two.id, v };
  }
  const grain = content.goodIndex.get('grain')!;

  it('asks sandbags first, then shelter, one line each', () => {
    expect(SPARED_ASKS.map(([by]) => by)).toEqual(['sandbags', 'shelter']);
  });

  it('with nothing in the way, the flood hits every building on the floodplain and says so', () => {
    const { state, a, b, v } = bank();
    const toll = flood(state, createTickCtx(state), v);
    expect(toll.hit).toEqual([a, b]);
    expect(toll.spared).toEqual([]);
    for (const id of [a, b]) {
      const s = findById(state.buildings, id)!;
      expect(s.rt!.condition).toBe(80);
      expect(s.rt!.store[grain]).toBe(80);
      expect(isFlooded(state, id)).toBe(true);
    }
  });

  it('a sandbagged building loses nothing and stays dry; its neighbor is hit as before', () => {
    const { state, a, b, v } = bank();
    state.projects.turnOut.active = {
      kind: 'flood',
      calledBy: 0,
      calledTick: state.tick - TICKS_PER_DAY,
      day: 0,
      troubleDay: 1,
      volunteers: [],
      buildings: [a],
      tiles: [],
    };
    const one = findById(state.buildings, a)!;
    expect(sparedBy(state, one, v)).toBe('sandbags');
    expect(sparedBy(state, findById(state.buildings, b)!, v)).toBeNull();
    const toll = flood(state, createTickCtx(state), v);
    expect(toll.spared).toEqual([[a, 'sandbags']]);
    expect(toll.hit).toEqual([b]);
    expect(one.rt!.condition).toBe(100);
    expect(one.rt!.store[grain]).toBe(100);
    expect(isFlooded(state, a)).toBe(false);
    expect(findById(state.buildings, b)!.rt!.store[grain]).toBe(80);
    expect(isFlooded(state, b)).toBe(true);
  });

  it('sandbags laid for a raid or a frost spare nothing from the water', () => {
    const { state, a, v } = bank();
    for (const kind of ['raid', 'frost'] as const) {
      state.projects.turnOut.active = {
        kind,
        calledBy: 0,
        calledTick: 0,
        day: 0,
        troubleDay: 1,
        volunteers: [],
        buildings: [a],
        tiles: [],
      };
      expect(sparedBy(state, findById(state.buildings, a)!, v)).toBeNull();
    }
  });
});
