// A full workplace says what would empty it. Food goes to a Granary, the Great Barn and the shops and
// never to a Storehouse, so a fishery beside a storehouse whose porters stood idle was full for days, said
// it waited for a porter, and a Town went hungry with thirteen like it on the far bank.
import { describe, expect, it } from 'vitest';
import { BuildingStatus, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { storageOf } from '../../src/state/zones';
import { storehouseReach, storeInRange } from '../../src/systems/logistics/range';
import { doorTile } from '../../src/systems/movement/api';
import { hourOf } from '../../src/systems/economy/time';
import { stocksView } from '../../src/view/hamlet';
import { foodUncollected, HealthWatch, MEALS_HOUR } from '../../src/view/health';
import { buildingDetail } from '../../src/view/inspect';
import { hamletFixture } from '../fixtures/hamlet';
import { good, hire } from '../ledger/helpers';
import { place } from '../village/helpers';

const WAITS = 'Output is piling up, waiting for a porter';
const NO_STORE = 'Output is piling up: no granary in reach; a storehouse keeps no food';

/** A fishery out by the river, full, with a storehouse and its porters next door and the granary far off. */
function farBank() {
  const { state } = hamletFixture();
  const store = place(state, 'storehouse', 92, 100);
  hire(state, store.id, 1);
  const fishery = place(state, 'fishery', 98, 100);
  fill(fishery, 'fish');
  return { state, store, fishery };
}

function fill(b: Building, g: string): void {
  b.rt!.output[good(g)] = 10;
  b.rt!.status |= BuildingStatus.outputFull;
}

const status = (state: WorldState, b: Building): string[] => buildingDetail(state, b.id)!.status;

describe('a full workplace', () => {
  it('says a granary is what its food wants, when only a storehouse is in reach', () => {
    const { state, fishery } = farBank();
    expect(status(state, fishery)).toContain(NO_STORE);
    // In reach of the storehouse's porters, who would carry timber all the same.
    const reaches = storehouseReach(state);
    expect(storeInRange(reaches, doorTile(fishery), good('fish'))).toBe(false);
    expect(storeInRange(reaches, doorTile(fishery), good('timber'))).toBe(true);
  });

  it('waits for a porter once a granary is in reach, and says when that is full', () => {
    const { state, fishery } = farBank();
    const granary = place(state, 'granary', 92, 106);
    expect(status(state, fishery)).toContain(WAITS);
    granary.rt!.store[good('grain')] = storageOf(granary);
    expect(status(state, fishery)).toContain('Output is piling up: every granary in reach is full');
  });

  it('is counted for the feed, with the ones no store is in reach of by name', () => {
    const { state, fishery } = farBank();
    expect(stocksView(state).foodAtDoors).toEqual({ full: 1, noStore: [fishery.id] });
    place(state, 'granary', 92, 106);
    expect(stocksView(state).foodAtDoors).toEqual({ full: 1, noStore: [] });
    fishery.rt!.output[good('fish')] = 0;
    expect(stocksView(state).foodAtDoors).toBeUndefined();
  });

  it('keeps the plain words for what a storehouse takes', () => {
    const { state } = farBank();
    const quarry = place(state, 'quarry', 90, 94);
    fill(quarry, 'stone');
    expect(status(state, quarry)).toContain(WAITS);
    expect(stocksView(state).foodAtDoors?.full).toBe(1);
  });
});

describe('food nobody fetched', () => {
  /** Fisheries full enough to feed everybody for a day, and nobody with a breakfast. */
  function badMorning() {
    const { state } = farBank();
    for (let k = 0; state.residents.length > 10 * (k + 1); k++)
      fill(place(state, 'fishery', 98, 80 + 4 * k), 'fish');
    const eat = (need: number) => {
      for (const r of state.residents) r.needs[0] = need;
    };
    eat(20);
    return { state, eat };
  }
  const look = (state: WorldState, watch: HealthWatch, day: number): boolean => {
    let t = day * TICKS_PER_DAY;
    while (hourOf(t) < MEALS_HOUR) t += TICKS_PER_HOUR;
    state.tick = t;
    return watch.check(state).some((i) => i.kind === 'food-uncollected');
  };

  it('is flagged on the second bad morning running, and says where the food stood', () => {
    const { state } = badMorning();
    expect(foodUncollected(state)).toMatch(
      /^(\d+) of \1 households went without breakfast while \d+ Food stood at full doors \(\d+ with no granary in reach\) and 0 golden in the fields$/,
    );
    const watch = new HealthWatch();
    expect(look(state, watch, 4)).toBe(false);
    expect(look(state, watch, 5)).toBe(true);
  });

  it('counts the grain left golden in the fields', () => {
    const { state } = badMorning();
    for (const b of state.buildings) if (b.rt && b.def === 'fishery') b.rt.status = 0;
    expect(foodUncollected(state)).toBeNull();
    for (let i = 0; i < 4; i++) {
      state.map.fieldOwner[i] = 1;
      state.map.crop[i] = 255;
    }
    expect(foodUncollected(state)).toContain('0 Food stood at full doors and 104 golden in the fields');
  });

  it('is quiet when folk ate, or when there was nothing to fetch', () => {
    const { state, eat } = badMorning();
    eat(80);
    expect(foodUncollected(state)).toBeNull();
    eat(20);
    for (const b of state.buildings) b.rt?.output.fill(0);
    expect(foodUncollected(state)).toBeNull();
  });
});
