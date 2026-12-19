// P12F: water meadows (docs/build/cycle-p12-one-valley.md). The bank's shelter spares the buildings
// among reeds, ponds, hedges and trees; a flood takes half the young crop on the floodplain's fields
// and leaves silt that grows them as if richer for a year; the forecast names what is still exposed.
import { content, floodShelter } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import {
  CHUNK_SIZE,
  CHUNKS_PER_SIDE,
  DAYS_PER_SEASON,
  MAP_SIZE,
  TICKS_PER_DAY,
  TILE_FP,
} from '../../src/constants';
import type { Building, SimEvent, WeatherEvent, WorldState } from '../../src/contracts';
import { Flags, Terrain, Water } from '../../src/map/layers';
import { canPlaceDecor } from '../../src/rules/decor';
import { createWorld, defaultSettings } from '../../src/state/create';
import { findById } from '../../src/state/entities';
import { worldIndex } from '../../src/state/worldIndex';
import { emptyCounters } from '../../src/state/zones';
import { createTickCtx, runTick } from '../../src/turn';
import {
  cropGrowth,
  CROP_GROWTH,
  CROP_STEP_TICKS,
  HARVEST_MIN,
  tendFields,
} from '../../src/systems/production/fields';
import { dayIndex } from '../../src/systems/economy/time';
import { dayTick, flood, weatherDay } from '../../src/systems/weather';
import {
  chunkGuards,
  chunkShelter,
  floodChunk,
  invalidateShelter,
  sheltered,
  SHELTER_FULL,
} from '../../src/systems/weather/shelter';
import { shelter as shelterSystem } from '../../src/systems/weather/shelterSystem';
import {
  fieldFertility,
  latestFlood,
  SILT_DAYS,
  SILT_FERTILITY,
  silted,
} from '../../src/systems/weather/silt';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { buildView } from '../../src/view';
import { bankDetail, floodEditionLines, shelterView } from '../../src/view/bank';
import { buildingDetail } from '../../src/view/inspect';
import { weatherEventView } from '../../src/view/seasons';
import { addDecorAt, placeFree, tickAt } from '../fixtures/seasonsPlace';
import { villageFixture } from '../fixtures/village';

const S = MAP_SIZE;
const timber = content.goodIndex.get('timber')!;
const grain = content.goodIndex.get('grain')!;

/** The test bank: floodplain on x 94 to 99, z 128 to 143, beside the fixture's river (x 100, 101). */
function bankFixture(): { state: WorldState; mill: Building; v: WeatherEvent; chunk: number } {
  const { state } = villageFixture();
  for (let z = 128; z < 144; z++)
    for (let x = 94; x < 100; x++) state.map.flags[z * S + x]! |= Flags.floodplain;
  const mill = placeFree(state, 'sawmill', 150, 150);
  mill.x = 96;
  mill.z = 130;
  mill.rt!.store[timber] = 50;
  mill.rt!.condition = 100;
  const v: WeatherEvent = {
    id: 777,
    event: 'flood',
    start: state.tick + TICKS_PER_DAY,
    end: state.tick + 2 * TICKS_PER_DAY,
    forecastTick: state.tick,
  };
  state.weather.events.push(v);
  invalidateShelter(state);
  return {
    state,
    mill,
    v,
    chunk: Math.floor(130 / CHUNK_SIZE) * CHUNKS_PER_SIDE + Math.floor(96 / CHUNK_SIZE),
  };
}

function reeds(state: WorldState, tiles: [number, number][]): void {
  for (const [x, z] of tiles) addDecorAt(state, 'reed-bed', x + 0.5, z + 0.5);
  invalidateShelter(state);
}

function hedges(state: WorldState, n: number, x = 98, z0 = 133): void {
  for (let k = 0; k < n; k++) addDecorAt(state, 'hedge', x + 0.5, z0 + k + 0.5);
  invalidateShelter(state);
}

function startFlood(state: WorldState, v: WeatherEvent) {
  state.tick = v.start;
  return flood(state, createTickCtx(state), v);
}

describe('the bank shelters the buildings among its reeds', () => {
  it('the same flood costs a sawmill its timber on a bare bank and nothing beside four reed beds', () => {
    const bare = bankFixture();
    expect(chunkShelter(bare.state, bare.chunk)).toBe(0);
    const hit = startFlood(bare.state, bare.v);
    expect(hit.hit).toContain(bare.mill.id);
    expect(bare.mill.rt!.store[timber]).toBeLessThan(50);
    expect(bare.mill.rt!.condition).toBe(80);

    const kept = bankFixture();
    reeds(kept.state, [
      [98, 134],
      [99, 134],
      [98, 136],
      [99, 136],
    ]);
    expect(chunkShelter(kept.state, kept.chunk)).toBe(SHELTER_FULL);
    expect(sheltered(kept.state, kept.mill, kept.v)).toBe(true);
    const toll = startFlood(kept.state, kept.v);
    expect(toll.hit).not.toContain(kept.mill.id);
    expect(toll.spared).toContainEqual([kept.mill.id, 'shelter']);
    expect(kept.mill.rt!.store[timber]).toBe(50);
    expect(kept.mill.rt!.condition).toBe(100);
    expect(kept.mill.rt!.flooded).toBeUndefined();
  });

  it('three reed beds are not enough, and reeds in the shallows by the bank count', () => {
    const { state, mill, v, chunk } = bankFixture();
    reeds(state, [
      [98, 134],
      [99, 134],
      [98, 136],
    ]);
    expect(chunkShelter(state, chunk)).toBe(75);
    expect(sheltered(state, mill, v)).toBe(false);
    // The river at x 100 is the floodplain's edge: a reed bed in the shallows counts.
    expect(state.map.water[136 * S + 100]).not.toBe(Water.none);
    reeds(state, [[100, 136]]);
    expect(chunkShelter(state, chunk)).toBe(100);
    // Far from the floodplain, it does not.
    reeds(state, [[110, 120]]);
    expect(chunkShelter(state, chunk)).toBe(100);
  });

  it('a chunk reaches 100 with hedges alone: eight of them, and hedges are never locked', () => {
    expect(content.decorById.get('hedge')!.locked).toBeFalsy();
    const pts = floodShelter.sources.find((s) => s.kind === 'hedge')!.points;
    expect(Math.ceil(SHELTER_FULL / pts)).toBe(8);
    const { state, mill, v, chunk } = bankFixture();
    hedges(state, 7);
    expect(chunkShelter(state, chunk)).toBe(98);
    expect(sheltered(state, mill, v)).toBe(false);
    hedges(state, 1, 99, 133);
    expect(chunkShelter(state, chunk)).toBe(SHELTER_FULL);
    expect(sheltered(state, mill, v)).toBe(true);
    expect(chunkGuards(state, chunk)).toEqual([['hedge', 8]]);
  });

  it(
    'on real valleys, a floodplain chunk with free open ground has room for eight hedges on its bank',
    { tags: ['long'] },
    () => {
      // Hedges stand on open ground (grass, meadow, sand), never on forest floor; the bank is the
      // floodplain and the tiles beside it. Forest-floor banks are sheltered by reeds in the shallows.
      const hedge = content.decorById.get('hedge')!;
      const open = new Set<number>([Terrain.grass, Terrain.meadow, Terrain.sand]);
      let chunks = 0;
      let roomy = 0;
      for (const seed of ['hazel', 'qoti', 'river', 'meadow']) {
        const s = createWorld(seed, { ...defaultSettings(), mode: 'standard' });
        const reader = worldIndex(s).reader;
        const room = new Map<number, number>();
        const openPlain = new Map<number, number>();
        const chunkOf = (x: number, z: number) =>
          Math.floor(z / CHUNK_SIZE) * CHUNKS_PER_SIDE + Math.floor(x / CHUNK_SIZE);
        for (let z = 0; z < S; z++) {
          for (let x = 0; x < S; x++) {
            const c = chunkOf(x, z);
            const i = z * S + x;
            if (s.map.flags[i]! & Flags.floodplain) {
              chunks += room.has(c) || openPlain.has(c) ? 0 : 1;
              if (!room.has(c)) room.set(c, 0);
              if (open.has(s.map.terrain[i]!) && !s.map.occupant[i] && !s.map.road[i] && !s.map.tree[i])
                openPlain.set(c, (openPlain.get(c) ?? 0) + 1);
            }
            let bank = false;
            for (let dz = -1; dz <= 1; dz++)
              for (let dx = -1; dx <= 1; dx++) {
                const tx = x + dx;
                const tz = z + dz;
                if (tx >= 0 && tz >= 0 && tx < S && tz < S && s.map.flags[tz * S + tx]! & Flags.floodplain)
                  bank = true;
              }
            if (!bank) continue;
            if (canPlaceDecor(reader, hedge, x * TILE_FP + 128, z * TILE_FP + 128, 0).ok)
              room.set(c, (room.get(c) ?? 0) + 1);
          }
        }
        for (const [c, n] of openPlain) {
          if (n < 8) continue;
          expect(room.get(c) ?? 0, `${seed} chunk ${c}`).toBeGreaterThanOrEqual(8);
        }
        for (const [c] of room) if ((room.get(c) ?? 0) >= 8) roomy++;
      }
      expect(chunks).toBeGreaterThan(40);
      // Most of the bank, the rest being forest floor and slivers at a chunk's corner.
      expect(roomy / chunks).toBeGreaterThanOrEqual(0.85);
    },
  );

  it('a building belongs to the chunk of its first floodplain tile in row order', () => {
    const { state, mill } = bankFixture();
    // Floodplain only under its lower row: that row's first tile decides.
    for (let z = 128; z < 144; z++)
      for (let x = 94; x < 100; x++) state.map.flags[z * S + x]! &= ~Flags.floodplain;
    state.map.flags[132 * S + 97]! |= Flags.floodplain;
    expect(floodChunk(state, mill)).toBe(8 * CHUNKS_PER_SIDE + 6);
    state.map.flags[132 * S + 97]! &= ~Flags.floodplain;
    expect(floodChunk(state, mill)).toBe(-1);
  });
});

describe('silt', () => {
  function fields(): { state: WorldState; farm: Building; on: number[]; off: number } {
    const f = bankFixture();
    const state = f.state;
    const farm = placeFree(state, 'farmstead', 150, 160);
    farm.trade = 'grain-farm';
    farm.keeperId = 0;
    farm.counters = emptyCounters();
    farm.x = 94;
    farm.z = 140;
    const on = [138 * S + 94, 138 * S + 95, 139 * S + 94];
    const off = 138 * S + 90;
    for (const i of [...on, off]) {
      state.map.fieldOwner[i] = farm.id;
      state.map.fertility[i] = 20;
    }
    state.map.crop[on[0]!] = 100;
    state.map.crop[on[1]!] = 255;
    state.map.crop[on[2]!] = 1;
    state.map.crop[off] = 100;
    return { state, farm, on, off };
  }

  it('flooded field tiles lose half their young crop; sheaves and fields off the floodplain keep theirs', () => {
    const { state, on, off } = fields();
    const v = state.weather.events.find((e) => e.event === 'flood')!;
    const toll = startFlood(state, v);
    expect(state.map.crop[on[0]!]).toBe(50);
    expect(state.map.crop[on[1]!]).toBe(255);
    expect(state.map.crop[on[2]!]).toBe(1);
    expect(state.map.crop[off]).toBe(100);
    expect(toll.silted).toBe(3);
    expect(HARVEST_MIN).toBeGreaterThan(100);
  });

  it('then grow as if 20 more fertile for a year, and as before after it; off the floodplain, never', () => {
    const { state, on, off } = fields();
    const v = state.weather.events.find((e) => e.event === 'flood')!;
    const i = on[0]!;
    expect(fieldFertility(state, i)).toBe(20);
    startFlood(state, v);
    const before = Array.from(state.map.fertility);
    expect(fieldFertility(state, i)).toBe(20 + SILT_FERTILITY);
    expect(cropGrowth(fieldFertility(state, i))).toBe(CROP_GROWTH);
    expect(cropGrowth(20)).toBe(CROP_GROWTH - 2);
    expect(fieldFertility(state, off)).toBe(20);
    state.tick = v.start + SILT_DAYS * TICKS_PER_DAY - 1;
    expect(fieldFertility(state, i)).toBe(40);
    expect(fieldFertility(state, off)).toBe(20);
    state.tick = v.start + SILT_DAYS * TICKS_PER_DAY;
    expect(fieldFertility(state, i)).toBe(20);
    // Capped at the soil's top, and the map's own fertility is never written.
    state.tick = v.start + 1;
    state.map.fertility[i] = 95;
    expect(fieldFertility(state, i)).toBe(100);
    state.map.fertility[i] = 20;
    expect(Array.from(state.map.fertility)).toEqual(before);
  });

  it('the tended field grows faster on silt', () => {
    const { state, farm, on } = fields();
    const def = content.buildingById.get('farmstead')!;
    const v = state.weather.events.find((e) => e.event === 'flood')!;
    startFlood(state, v);
    // Mid-spring: growing, not sowing; every tended step grows the tile (GROW_EVERY staggers by tile).
    state.tick = tickAt(0, 1, 3, 10);
    state.map.crop[on[0]!] = 10;
    let grown = 0;
    for (let k = 0; k < 8; k++) {
      state.tick += CROP_STEP_TICKS;
      const c = state.map.crop[on[0]!]!;
      tendFields(state, createTickCtx(state), farm, def, 100, grain);
      grown += state.map.crop[on[0]!]! - c;
    }
    expect(grown).toBe(2 * CROP_GROWTH);
  });

  it('the latest flood stays in weather.events for a year, so its silt does', () => {
    for (const economy of ['gentle', 'standard', 'thoughtful'] as const) {
      const { state } = villageFixture();
      state.settings.economy = economy;
      // A flood on Spring day 3 of year 1.
      const v: WeatherEvent = {
        id: 9001,
        event: 'flood',
        start: dayTick(2),
        end: dayTick(3),
        forecastTick: dayTick(1),
      };
      state.weather.events = [v];
      for (let day = 3; day < 2 + SILT_DAYS + DAYS_PER_SEASON; day++) {
        state.tick = dayTick(day);
        weatherDay(state, createTickCtx(state));
        const last = latestFlood(state);
        if (day < 2 + SILT_DAYS) {
          expect(last).toBe(v);
          expect(silted(state)).toBe(true);
        } else {
          expect(silted(state)).toBe(last !== v);
        }
      }
    }
  });
});

describe('the forecast and the card', () => {
  function three() {
    const f = bankFixture();
    const state = f.state;
    const bare = f.mill;
    const sand = placeFree(state, 'storehouse', 150, 170);
    sand.x = 94;
    sand.z = 128;
    const far = placeFree(state, 'storehouse', 160, 170);
    // Off the floodplain.
    far.x = 120;
    far.z = 120;
    // A second bank chunk, sheltered: x 80 to 95 is chunk 5, floodplain at x 80 to 93 too.
    for (let z = 128; z < 144; z++)
      for (let x = 84; x < 94; x++) state.map.flags[z * S + x]! |= Flags.floodplain;
    const kept = placeFree(state, 'storehouse', 160, 180);
    kept.x = 86;
    kept.z = 140;
    for (let k = 0; k < 4; k++) addDecorAt(state, 'reed-bed', 84.5 + k, 136.5);
    invalidateShelter(state);
    state.projects.turnOut.active = {
      kind: 'flood',
      calledBy: 0,
      calledTick: state.tick,
      day: 0,
      troubleDay: 1,
      volunteers: [],
      buildings: [sand.id],
      tiles: [],
    };
    for (const b of [bare, sand, far, kept]) b.rt!.store[grain] = 10;
    return { state, v: f.v, bare, sand, far, kept };
  }

  it('lists exactly the buildings neither sandbagged nor sheltered, and the flood hits exactly those', () => {
    const { state, v, bare, sand, kept } = three();
    expect(floodChunk(state, sand)).toBeGreaterThanOrEqual(0);
    expect(floodChunk(state, kept)).toBeGreaterThanOrEqual(0);
    const view = weatherEventView(state, v);
    const ids = view.exposed!.map((e) => e.id);
    // Every floodplain building the fixture has, less the spared ones.
    const onBank = state.buildings.filter((b) => b.rt && floodChunk(state, b) >= 0).map((b) => b.id);
    expect(onBank).toContain(bare.id);
    expect(ids).toContain(bare.id);
    expect(ids).not.toContain(sand.id);
    expect(ids).not.toContain(kept.id);
    expect(view.exposed!.find((e) => e.id === bare.id)).toMatchObject({
      name: 'the sawmill',
      shelter: 0,
      reeds: 4,
    });
    const toll = startFlood(state, v);
    expect([...toll.hit].sort((a, b) => a - b)).toEqual([...ids].sort((a, b) => a - b));
  });

  it('richest first', () => {
    const { state, v, bare } = three();
    const poor = placeFree(state, 'storehouse', 170, 170);
    poor.x = 96;
    poor.z = 136;
    poor.rt!.store.fill(0);
    const rich = placeFree(state, 'storehouse', 170, 180);
    rich.x = 98;
    rich.z = 140;
    rich.rt!.store[grain] = 500;
    const ids = weatherEventView(state, v).exposed!.map((e) => e.id);
    expect(ids.indexOf(rich.id)).toBeLessThan(ids.indexOf(bare.id));
    expect(ids.indexOf(bare.id)).toBeLessThan(ids.indexOf(poor.id));
  });

  it('a flood under way or past names nobody', () => {
    const { state, v } = three();
    state.tick = v.start;
    expect(weatherEventView(state, v).exposed).toBeUndefined();
    expect(weatherEventView(state, { ...v, event: 'drought' }).exposed).toBeUndefined();
  });

  it("a building's card says what guards it, or what would", () => {
    const { state, bare, kept, sand, far } = three();
    expect(buildingDetail(state, bare.id)!.bank).toEqual({ shelter: 0, spared: null, guards: [], reeds: 4 });
    expect(buildingDetail(state, kept.id)!.bank).toEqual({
      shelter: 100,
      spared: 'shelter',
      guards: [['reeds', 4]],
      reeds: 0,
    });
    expect(bankDetail(state, sand).bank!.spared).toBe('sandbags');
    expect(buildingDetail(state, far.id)!.bank).toBeUndefined();
  });

  it('the edition tells it after the water', () => {
    const { state, v } = three();
    const farm = placeFree(state, 'farmstead', 150, 160);
    state.map.fieldOwner[139 * S + 99] = farm.id;
    startFlood(state, v);
    const lines = floodEditionLines(state, dayIndex(v.start));
    expect(lines.map((l) => l.text)).toEqual([
      'The reeds held. The storehouse is dry and smug about it.',
      'The water stood in the sawmill. It left silt on the lower fields, which will not complain.',
    ]);
    // The next evening, nothing.
    expect(floodEditionLines(state, dayIndex(v.start) + 1)).toEqual([]);
  });
});

describe('the shelter view', () => {
  it('rides in the full view, and goes out on the hour when it moves', () => {
    const { state, chunk, v } = bankFixture();
    state.tick = tickAt(0, 0, 2, 10);
    v.forecastTick = state.tick - 1;
    v.start = state.tick + TICKS_PER_DAY;
    v.end = v.start + TICKS_PER_DAY;
    const full = buildView(state).shelter!;
    expect(full.chunks.some(([c, s]) => c === chunk && s === 0)).toBe(true);
    for (const [c, s] of full.chunks) {
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(SHELTER_FULL);
      expect(c).toBeGreaterThanOrEqual(0);
    }
    const first = createTickCtx(state);
    shelterSystem.tick(state, first);
    expect(first.events.filter((e: SimEvent) => e.e === 'shelter.updated')).toHaveLength(1);
    const same = createTickCtx(state);
    state.tick += 200;
    shelterSystem.tick(state, same);
    expect(same.events.some((e: SimEvent) => e.e === 'shelter.updated')).toBe(false);
    reeds(state, [[98, 134]]);
    state.tick += 200;
    const moved = createTickCtx(state);
    shelterSystem.tick(state, moved);
    const sent = moved.events.find((e: SimEvent) => e.e === 'shelter.updated');
    expect(sent && sent.e === 'shelter.updated' && sent.s.chunks.find(([c]) => c === chunk)?.[1]).toBe(25);
    // The coming flood's alert hears of it too.
    expect(moved.events.some((e: SimEvent) => e.e === 'weather.updated')).toBe(true);
    expect(shelterView(state)).toEqual(sent && sent.e === 'shelter.updated' ? sent.s : null);
  });
});

describe('both seats', { tags: ['long'] }, () => {
  it('a seat that loads the day after a flood reads the same silt and hashes alike for a season of days', () => {
    const f = bankFixture();
    const state = f.state;
    const def = content.buildingById.get('farmstead')!;
    const farm = placeFree(state, 'farmstead', 150, 160);
    farm.trade = 'grain-farm';
    farm.keeperId = 0;
    farm.counters = emptyCounters();
    farm.x = 94;
    farm.z = 140;
    const tiles = [138 * S + 94, 138 * S + 95, 139 * S + 94, 138 * S + 90];
    for (const i of tiles) {
      state.map.fieldOwner[i] = farm.id;
      state.map.fertility[i] = 20;
      state.map.crop[i] = 20;
    }
    state.tick = tickAt(0, 0, 3, 0) + 4;
    f.v.start = state.tick;
    f.v.end = state.tick + TICKS_PER_DAY;
    f.v.forecastTick = state.tick - TICKS_PER_DAY;
    flood(state, createTickCtx(state), f.v);
    const ctx = createTickCtx(state);
    for (let k = 0; k < TICKS_PER_DAY; k++) {
      runTick(state, ctx);
      ctx.events.length = 0;
    }
    const partner = deserialize(serialize(state));
    for (const i of tiles) expect(fieldFertility(partner, i)).toBe(fieldFertility(state, i));
    expect(fieldFertility(partner, tiles[0]!)).toBe(40);
    const ctx2 = createTickCtx(partner);
    for (let k = 0; k < DAYS_PER_SEASON * TICKS_PER_DAY; k++) {
      runTick(state, ctx);
      runTick(partner, ctx2);
      ctx.events.length = 0;
      ctx2.events.length = 0;
      if (k % CROP_STEP_TICKS === 0) {
        tendFields(state, ctx, farm, def, 100, grain);
        tendFields(partner, ctx2, findById(partner.buildings, farm.id)!, def, 100, grain);
      }
      if (k % TICKS_PER_DAY === 0) expect(hashState(partner)).toBe(hashState(state));
    }
    expect(Array.from(partner.map.crop)).toEqual(Array.from(state.map.crop));
    expect(hashState(partner)).toBe(hashState(state));
  }, 120000);
});
