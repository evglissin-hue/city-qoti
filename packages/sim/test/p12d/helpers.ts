// P12D test helpers: a Village with a flood, a frost or a raid forecast, and the clock to walk to it.
import { content } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_DAY } from '../../src/constants';
import type { Building, SimEvent, WorldState } from '../../src/contracts';
import { Flags } from '../../src/map/layers';
import { footprintSize } from '../../src/rules/footprint';
import { dayIndex, hourOf } from '../../src/systems/economy/time';
import { heldValue, tickOn } from '../../src/systems/threats/api';
import { dayTick } from '../../src/systems/weather';
import { createTickCtx, runTick } from '../../src/turn';
import { villageFixture } from '../fixtures/village';
import { stocked } from '../village/helpers';

/** Runs ticks until `done` or `max` ticks, collecting events. */
export function runUntil(
  state: WorldState,
  done: () => boolean,
  max: number,
  events: SimEvent[] = [],
): SimEvent[] {
  for (let i = 0; i < max && !done(); i++) {
    const ctx = createTickCtx(state);
    runTick(state, ctx);
    events.push(...ctx.events);
  }
  return events;
}

/** Runs through the tick at `hour`:`minute` of `day` (its hourly passes done). */
export function runTo(
  state: WorldState,
  day: number,
  hour: number,
  minute = 0,
  events: SimEvent[] = [],
): SimEvent[] {
  const target = tickOn(day, hour) + Math.floor((minute * TICKS_PER_DAY) / (24 * 60));
  return runUntil(state, () => state.tick > target, TICKS_PER_DAY * 30, events);
}

/** Everyone in a fair mood (50 to 59): planVolunteers sends exactly its ask, no spare. */
export function fairMood(state: WorldState): void {
  for (const r of state.residents) r.mood = 55;
}

export function setFloodplain(state: WorldState, b: Building): void {
  const def = content.buildingById.get(b.def)!;
  const [w, d] = footprintSize(def, b.rot);
  for (let z = b.z; z < b.z + d; z++)
    for (let x = b.x; x < b.x + w; x++) state.map.flags[z * MAP_SIZE + x]! |= Flags.floodplain;
}

export function clearFloodplain(state: WorldState): void {
  const f = state.map.flags;
  for (let i = 0; i < f.length; i++) f[i] = f[i]! & ~Flags.floodplain;
}

export interface FloodTown {
  state: WorldState;
  /** The floodplain buildings, the stores first, richest first (what the hands should sandbag first). */
  plain: Building[];
  /** The eve and the day the water comes. */
  eve: number;
  troubleDay: number;
}

/**
 * The Village fixture with seven buildings on the floodplain (four stores with clearly different
 * goods, a bakery, a cottage and a house), a flood forecast for the day after tomorrow.
 */
export function floodTown(): FloodTown {
  const { state } = villageFixture();
  clearFloodplain(state);
  const byDef = (def: string) => state.buildings.filter((b) => b.def === def && b.stage === 'built');
  const stores = [...byDef('storehouse'), ...byDef('market-stall')];
  const others = [byDef('workshop')[0]!, byDef('cottage')[0]!, byDef('house')[0]!].sort(
    (a, b) => heldValue(b) - heldValue(a) || a.id - b.id,
  );
  // Four stores, the richest well ahead of the next: 400, 300, 200 and 100 cloth.
  stores.forEach((b, i) => {
    b.rt!.store.fill(0);
    b.rt!.output.fill(0);
    stocked(b, 'store', [['cloth', 400 - i * 100]]);
  });
  for (const b of [...stores, ...others]) setFloodplain(state, b);
  fairMood(state);
  const today = dayIndex(state.tick);
  const troubleDay = today + 2;
  state.weather.events.push({
    id: state.nextId++,
    event: 'flood',
    start: dayTick(troubleDay),
    end: dayTick(troubleDay + 1),
    forecastTick: Math.min(state.tick, dayTick(today)),
  });
  state.weather.events.sort((a, b) => a.start - b.start || a.id - b.id);
  return { state, plain: [...stores, ...others], eve: troubleDay - 1, troubleDay };
}

/** Forecasts an early frost for the day after tomorrow, and lays out wheat at the given ripeness. */
export function frostTown(crops: number[]): {
  state: WorldState;
  tiles: number[];
  eve: number;
  troubleDay: number;
} {
  const { state } = villageFixture();
  fairMood(state);
  const owner = state.buildings[0]!.id;
  const tiles: number[] = [];
  crops.forEach((c, i) => {
    const t = 100 * MAP_SIZE + 20 + i;
    state.map.fieldOwner[t] = owner;
    state.map.crop[t] = c;
    tiles.push(t);
  });
  const today = dayIndex(state.tick);
  const troubleDay = today + 2;
  state.weather.events.push({
    id: state.nextId++,
    event: 'early-frost',
    start: dayTick(troubleDay),
    end: dayTick(troubleDay + 1),
    forecastTick: Math.min(state.tick, dayTick(today)),
  });
  return { state, tiles, eve: troubleDay - 1, troubleDay };
}

/** Schedules a raid for the day after tomorrow at dusk, its signs out. */
export function raidTown(): { state: WorldState; raidDay: number } {
  const { state } = villageFixture();
  state.settings.threat = 'standard';
  fairMood(state);
  const d = dayIndex(state.tick) + 2;
  const season = Math.floor(d / 6) % 4;
  state.threats.scheduled = {
    season: season as 0 | 1 | 2 | 3,
    year: Math.floor(d / 24),
    day: (d % 6) + 1,
    side: 'e',
    band: 'small',
    strength: 3,
    telegraphTick: state.tick,
    signs: ['crows'],
  };
  return { state, raidDay: d };
}

export { hourOf };
