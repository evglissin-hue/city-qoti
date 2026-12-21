// A Town in the Age of Steam for the steam tests: the village fixture at Town rank, its era turned,
// the Steam Engine in, a steam mill three tiles east of its windmill with two hands inside and a
// bunker of coal, and the stores holding more.
import { content } from '@qoti/content';
import { TICKS_PER_HOUR } from '../../src/constants';
import type { Building, EntityId, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { insertBuilding } from '../../src/state/place';
import { villageFixture, type VillageFixture } from '../fixtures/village';

export const COAL = content.goodIndex.get('coal')!;

export interface SteamFixture {
  f: VillageFixture;
  state: WorldState;
  windmill: Building;
  engine: Building;
  hands: EntityId[];
}

/** Turns a valley to the Age of Steam at Town rank with the Steam Engine in. */
export function steamAge(state: WorldState): void {
  state.charter.rank = 'town';
  state.era = { now: 'steam', since: 0 };
  const engine = state.innovations.find((i) => i.id === 'steam-engine');
  if (engine) {
    engine.unlockedTick = 0;
    engine.progress = 100;
  }
}

/** Places a building straight into state, built. */
export function raise(
  state: WorldState,
  def: string,
  x: number,
  z: number,
  rot: 0 | 1 | 2 | 3 = 0,
): Building {
  return insertBuilding(state, null, content.buildingById.get(def)!, x, z, rot, 0, { site: false });
}

/** Two residents inside the building at work (crewPower counts them). */
export function staff(state: WorldState, b: Building, ids: EntityId[]): void {
  b.rt!.workers = [...ids];
  for (const id of ids) {
    const r = findById(state.residents, id)!;
    r.inside = b.id;
  }
}

export function steamFixture(): SteamFixture {
  const f = villageFixture();
  const state = f.state;
  steamAge(state);
  const windmill = findById(state.buildings, f.b.windmill)!;
  // The windmill stands at (65, 42), 2 by 2: the engine house at (69, 41) is three tiles east.
  const engine = raise(state, 'steam-mill', 69, 41);
  const hands = f.residents.slice(-2);
  staff(state, engine, hands);
  engine.rt!.input[COAL] = 2;
  const store = findById(state.buildings, f.b.storehouses[1])!;
  store.rt!.store[COAL] = 6;
  // 09:00 on day 1.
  state.tick = 3 * TICKS_PER_HOUR;
  return { f, state, windmill, engine, hands };
}
