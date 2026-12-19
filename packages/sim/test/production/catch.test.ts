import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { Terrain, Water } from '../../src/map/layers';
import { createWorld, defaultSettings } from '../../src/state/create';
import { BROAD_CATCH, broadWater, catchPermille, waterInReach } from '../../src/systems/production/catch';
import { yieldPermille } from '../../src/systems/production/modifiers';
import { flatWorld } from '../helpers';

const S = MAP_SIZE;
const fishery = content.buildingById.get('fishery')!;
const fish = fishery.methods!.find((m) => m.outputs.some(([g]) => g === 'fish'))!;
const hut = (x: number, z: number): Building =>
  ({
    id: 1,
    def: 'fishery',
    x,
    z,
    rot: 0,
    builtBy: 0,
    handmade: false,
    stage: 'built',
    foundation: false,
  }) as Building;

/** flatWorld's river (flow ns), made `width` tiles wide from x = 100. */
function riverOf(width: number): WorldState {
  const s = flatWorld();
  for (let z = 0; z < S; z++)
    for (let x = 98; x < 112; x++) {
      const i = z * S + x;
      const wet = x >= 100 && x < 100 + width;
      s.map.water[i] = wet ? Water.river : Water.none;
      s.map.terrain[i] = wet ? Terrain.water : Terrain.grass;
      s.map.height[i] = wet ? 0 : 2;
    }
  return s;
}

describe("P12H: a fishery's catch reads the water in its reach", () => {
  it('is 1000 on a three-tile river and 1500 on broad water', () => {
    const narrow = riverOf(3);
    expect(broadWater(narrow, hut(103, 50), fishery, fish)).toBe(1000);
    expect(broadWater(narrow, hut(98, 50), fishery, fish)).toBe(1000);
    const broad = riverOf(6);
    expect(broadWater(broad, hut(106, 50), fishery, fish)).toBe(BROAD_CATCH);
    expect(BROAD_CATCH).toBe(1500);
    // Between the two, by the tiles a row.
    expect(broadWater(riverOf(4), hut(104, 50), fishery, fish)).toBe(1166);
    // It reaches production's yield.
    expect(yieldPermille(broad, hut(106, 50), fishery, fish)).toBe(1500);
  });

  it('counts river tiles only: a pond beside the hut adds nothing', () => {
    const s = riverOf(3);
    for (let z = 45; z < 60; z++) for (let x = 105; x < 109; x++) s.map.water[z * S + x] = Water.pond;
    expect(broadWater(s, hut(103, 50), fishery, fish)).toBe(1000);
  });

  it('never moves the catch of a valley with no lean, wherever a fishery stands', () => {
    // Every bank tile of a few real valleys: the river is cut a row at a time, three tiles a row.
    for (const seed of ['hazel', 'alpha', 'qoti']) {
      const s = createWorld(seed, defaultSettings());
      let checked = 0;
      for (let i = 0; i < S * S; i++) {
        if (s.map.water[i] || !(s.map.water[i - 1] || s.map.water[i + 1])) continue;
        const b = hut(i % S, Math.floor(i / S));
        expect(broadWater(s, b, fishery, fish), `${seed} ${i}`).toBe(1000);
        checked++;
      }
      expect(checked).toBeGreaterThan(200);
    }
  });

  it('lands more in a River valley, at the bank', () => {
    const s = createWorld('hazel', { ...defaultSettings(), lean: 'river' });
    let best = 0;
    for (let i = S * 20; i < S * (S - 20); i++) {
      if (s.map.water[i] || !s.map.water[i + 1]) continue;
      best = Math.max(best, broadWater(s, hut(i % S, Math.floor(i / S)), fishery, fish));
    }
    expect(best).toBe(1500);
    const { tiles, rows } = waterInReach(s, hut(10, 10), fishery);
    expect(catchPermille(tiles, rows)).toBe(1000);
  });
});
