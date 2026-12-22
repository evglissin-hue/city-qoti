// A granary where food stands at full doors with none in the porters' reach: what the feed asks a hungry
// town for before it asks for another fishery.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { content } from '@qoti/content';
import {
  BuildingStatus,
  canPlaceBuilding,
  deserialize,
  doorTile,
  stocksView,
  worldIndex,
  type Building,
  type Rot4,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { base64ToBytes } from '../../../../packages/sim/src/state/base64';
import { insertBuilding } from '../../../../packages/sim/src/state/place';
import { storehouseReach, storeInRange } from '../../../../packages/sim/src/systems/logistics/range';
import { resumedTown } from '../hamlet';
import { Planner } from '../planner';
import { G, S } from '../town';
import { land } from './land';

const GROWN = new URL('../../../../packages/sim/test/golden/v13-willow-day60.json', import.meta.url);

/** The grown Village with coins and stores to build from, and a full fishery far up the river. */
function farFishery() {
  const h = resumedTown(
    deserialize(
      base64ToBytes((JSON.parse(readFileSync(fileURLToPath(GROWN), 'utf8')) as { save: string }).save),
    ),
  );
  const w = h.world;
  w.economy.treasury = 100_000;
  const store = w.buildings.find((b) => b.def === 'storehouse' && b.stage === 'built')!;
  store.rt!.store[G('timber')] = 200;
  store.rt!.store[G('stone')] = 200;
  // The nearest spot on the bank whose door no porters join to the granary.
  const def = content.buildingById.get('fishery')!;
  const reader = worldIndex(w).reader;
  const reaches = storehouseReach(w);
  const [gx, gz] = w.buildings.filter((b) => b.def === 'granary').map((b) => [b.x, b.z] as const)[0]!;
  let at: [x: number, z: number, rot: Rot4] = [0, 0, 0];
  let best = Infinity;
  for (let z = 0; z < S; z++)
    for (let x = 0; x < S; x++)
      for (const rot of [0, 1, 2, 3] as const) {
        const d = Math.abs(x - gx) + Math.abs(z - gz);
        if (d >= best || !canPlaceBuilding(reader, def, x, z, rot).ok) continue;
        if (storeInRange(reaches, doorTile({ def: def.id, x, z, rot } as Building), G('fish'))) continue;
        best = d;
        at = [x, z, rot];
      }
  const fishery = insertBuilding(w, null, def, at[0], at[1], at[2], 0, {
    site: false,
  });
  fishery.rt!.output[G('fish')] = 10;
  fishery.rt!.status |= BuildingStatus.outputFull;
  return { h, w, fishery };
}

describe('the land advisor and food at a far door', () => {
  it('builds a granary that reaches it, and no second one while the first goes up', () => {
    const { h, w, fishery } = farFishery();
    expect(stocksView(w).foodAtDoors?.noStore).toEqual([fishery.id]);
    const before = w.buildings.length;
    const advisor = land.create(new Planner(h)) as unknown as {
      farGranary(turn: { budget: { left: number }; tally: number[] }): boolean;
    };
    const turn = () => ({ budget: { left: 2 }, tally: content.goods.map(() => 200) });
    expect(advisor.farGranary(turn())).toBe(true);
    const site: Building = w.buildings[before]!;
    expect(site.def).toBe('granary');
    expect(advisor.farGranary(turn())).toBe(false);
    // Once it stands, porters can take the fish to it.
    site.stage = 'built';
    site.rt!.construction = null;
    expect(storeInRange(storehouseReach(w), doorTile(fishery), G('fish'))).toBe(true);
    expect(stocksView(w).foodAtDoors).toEqual({ full: 1, noStore: [] });
    expect(advisor.farGranary(turn())).toBe(false);
  });
});
