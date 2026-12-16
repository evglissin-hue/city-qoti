// The flood's silt (P12F: water meadows; docs/build/cycle-p12-one-valley.md). The water that stands on
// the floodplain takes half of the young crop in its fields, and leaves silt behind: for SILT_DAYS
// after the latest flood's start, field tiles on the floodplain grow as if SILT_FERTILITY more fertile
// (capped at the soil's top). Nothing is saved and the fertility layer is never written: the silt is
// read from the latest flood in `weather.events`, which keeps the latest of each event after it ends
// (a flood never comes two springs running, so the last one is still there a year on).
import { DAYS_PER_SEASON, MAP_SIZE, TICKS_PER_DAY } from '../../constants';
import type { Rect, TickCtx, WeatherEvent, WorldState } from '../../contracts';
import { Flags } from '../../map/layers';

/** Days the silt lasts after a flood starts: a year _(tune)_. */
export const SILT_DAYS = 4 * DAYS_PER_SEASON;
/** Fertility the silt adds to a floodplain field tile _(tune)_. */
export const SILT_FERTILITY = 20;
/** The soil's top: worldgen never makes a tile more fertile than this. */
export const FERTILITY_TOP = 100;

/** The latest flood that has started by now, if any. */
export function latestFlood(state: WorldState): WeatherEvent | undefined {
  let last: WeatherEvent | undefined;
  for (const v of state.weather.events) {
    if (v.event !== 'flood' || v.start > state.tick) continue;
    if (!last || v.start > last.start) last = v;
  }
  return last;
}

/** The tick the silt of the latest flood runs out, or -1 when no flood has left any. */
export function siltUntil(state: WorldState): number {
  const v = latestFlood(state);
  return v ? v.start + SILT_DAYS * TICKS_PER_DAY : -1;
}

/** True when the latest flood's silt still lies on the floodplain. */
export function silted(state: WorldState): boolean {
  return state.tick < siltUntil(state);
}

/** The fertility a field tile grows by: its own, and the silt's on the floodplain for a year after a flood. */
export function fieldFertility(state: WorldState, i: number): number {
  const own = state.map.fertility[i]!;
  if (!(state.map.flags[i]! & Flags.floodplain) || !silted(state)) return own;
  return Math.max(own, Math.min(FERTILITY_TOP, own + SILT_FERTILITY));
}

/**
 * The water on the fields: every field tile on the floodplain loses half its young crop (crop below
 * `golden`, the fields' HARVEST_MIN, passed in so this file never imports the fields it feeds);
 * standing sheaves are left for the harvest. Returns the field tiles the water stood on.
 */
export function siltFields(state: WorldState, ctx: TickCtx, golden: number): number {
  const m = state.map;
  let n = 0;
  let x0 = MAP_SIZE;
  let z0 = MAP_SIZE;
  let x1 = -1;
  let z1 = -1;
  for (let i = 0; i < m.crop.length; i++) {
    if (!m.fieldOwner[i] || !(m.flags[i]! & Flags.floodplain)) continue;
    n++;
    const c = m.crop[i]!;
    if (c === 0 || c >= golden) continue;
    const next = Math.max(1, c >> 1);
    if (next === c) continue;
    m.crop[i] = next;
    const x = i % MAP_SIZE;
    const z = (i - x) / MAP_SIZE;
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  if (x1 >= 0) {
    const rect: Rect = [x0, z0, x1, z1];
    ctx.dirty.mark('crop', rect);
    ctx.events.push({ e: 'tiles.changed', rect, layers: ['crop'] });
  }
  return n;
}
