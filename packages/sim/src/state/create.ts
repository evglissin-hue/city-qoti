import { DEFAULT_SPEED } from '../constants';
import type { ValleySettings, WorldState } from '../contracts';
import { generateValley, valleyNameFor } from '../map/worldgen';
import { seedStreams, streamIndex } from '../rng/streams';
import { setupStandardStart } from '../systems/economy/start';
import { emptyHamletSlices } from './hamlet';
import { placeLandmark } from './lean';
import { emptySeasonsSlices, markFloodplain, startGuide } from './seasons';
import { emptyVillageSlices } from './village';
import { emptyCommunitySlices } from './community';
import { emptyGatheringsSlices } from './gatherings';
import { emptyEveningsSlices } from './evenings';
import { emptyMastersSlices } from './masters';
import { emptyOneValleySlices } from './onevalley';
import { emptyTableSlices } from './table';
import { emptyTownSlices } from './town';
import { emptyZonesSlices } from './zones';
import { SAVE_VERSION } from './version';

export function defaultSettings(): ValleySettings {
  return {
    mode: 'sandbox',
    economy: 'gentle',
    threat: 'peaceful',
    togetherOnly: false,
    townName: 'Qoti',
    valleyName: 'Riverbend',
  };
}

/**
 * A fresh world from a seed: the generated valley, no seats yet, turn 0, tick 0. Standard valleys
 *  also get the starting town (docs/spec/02-game-overview.md, New valley); sandbox valleys
 * stay empty.
 */
export function createWorld(seed: string, settings: ValleySettings): WorldState {
  const valley = generateValley(seed, settings);
  const rng = seedStreams(seed);
  rng.set(valley.worldgenRng, streamIndex('worldgen') * 4);
  const state: WorldState = {
    saveVersion: SAVE_VERSION,
    seed,
    // Playtest item 13: a valley with no typed name takes the one its seed gives it.
    settings: { ...settings, valleyName: settings.valleyName.trim() || valleyNameFor(seed) },
    lastTurn: 0,
    tick: 0,
    time: { desired: [DEFAULT_SPEED, DEFAULT_SPEED, DEFAULT_SPEED, DEFAULT_SPEED], connected: [] },
    rng,
    nextId: 1,
    map: valley.map,
    meta: valley.meta,
    seats: [],
    buildings: [],
    decor: [],
    notes: [],
    ...emptyHamletSlices(),
    ...emptyVillageSlices(),
    ...emptySeasonsSlices(),
    ...emptyZonesSlices(),
    ...emptyEveningsSlices(),
    ...emptyMastersSlices(),
    ...emptyCommunitySlices(),
    ...emptyGatheringsSlices(),
    ...emptyOneValleySlices(),
    ...emptyTownSlices(),
    ...emptyTableSlices(),
  };
  // Every valley knows its floodplain; new standard valleys open the first days guide.
  markFloodplain(state.map);
  // A Garden or Shrine valley is founded with its landmark (map/lean.ts chose the tile).
  placeLandmark(state, valley.landmark);
  if (settings.mode === 'standard') state.guide = startGuide(settings.guide ?? true);
  if (settings.mode === 'standard') setupStandardStart(state);
  return state;
}

/** Same as createWorld; the name the I1 contracts use (createValley branches on settings.mode). */
export const createValley = createWorld;
