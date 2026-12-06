// P5C: what stands on the tended tiles: growth stages, stubble and stooks, from the map alone.
import { MAP_SIZE, Terrain, Water } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { fieldInstances, isStubbleSeason, STOOK_EVERY } from './fields';

const at = (x: number, z: number): number => z * MAP_SIZE + x;

/** A 12 x 6 field (longer along x) owned by farm 9, with a crop value a tile. */
function field(crop: (x: number, z: number) => number): Mirror {
  const m = new Mirror();
  const L = m.layers;
  for (let z = 20; z < 26; z++)
    for (let x = 30; x < 42; x++) {
      L.terrain[at(x, z)] = Terrain.field;
      L.fieldOwner[at(x, z)] = 9;
      L.crop[at(x, z)] = crop(x, z);
    }
  return m;
}

describe('field instances', () => {
  it('draw each tended tile at its growth stage, rows along the field', () => {
    const m = field((x) => (x - 30) * 21);
    const got = fieldInstances(m.layers, 1);
    expect(got.length).toBe(72);
    for (const f of got) {
      const stage = Math.min(3, Math.floor(((f.x - 30) * 21) / 64));
      expect(f.key).toBe(`wheat:${stage}`);
      // The field is longer along x, so every tile's rows run that way.
      expect(f.alongX).toBe(true);
    }
  });

  it('turn the rows where the field runs north to south', () => {
    const m = new Mirror();
    for (let z = 20; z < 32; z++)
      for (let x = 30; x < 34; x++) {
        m.layers.terrain[at(x, z)] = Terrain.field;
        m.layers.fieldOwner[at(x, z)] = 9;
      }
    for (const f of fieldInstances(m.layers, 1)) expect(f.alongX).toBe(false);
  });

  it('put nothing on a tile a road, a building or water has taken', () => {
    const m = field(() => 200);
    m.layers.road[at(31, 21)] = 1;
    m.layers.occupant[at(32, 21)] = 4;
    m.layers.water[at(33, 21)] = Water.pond;
    const got = fieldInstances(m.layers, 1);
    expect(got.length).toBe(69);
    for (const f of got) expect([31, 32, 33].includes(f.x) && f.z === 21).toBe(false);
  });

  it('show stubble on a cut field from autumn to the plough, and sprouts in the growing seasons', () => {
    expect([0, 1, 2, 3].map(isStubbleSeason)).toEqual([false, false, true, true]);
    const m = field((x) => (x < 36 ? 0 : 20));
    for (const season of [0, 1]) {
      const got = fieldInstances(m.layers, season);
      expect(got.every((f) => f.key === 'wheat:0')).toBe(true);
    }
    for (const season of [2, 3]) {
      const got = fieldInstances(m.layers, season);
      // A cut tile (crop 0) is stubble; a tile sown late (crop above 0) still shows its sprouts.
      for (const f of got) {
        if (f.key === 'stook') continue;
        expect(f.key).toBe(f.x < 36 ? 'stubble' : 'wheat:0');
      }
    }
  });

  it('stand a stook on about one cut tile in six, the same ones on both seats', () => {
    const big = new Mirror();
    for (let z = 10; z < 50; z++)
      for (let x = 10; x < 50; x++) {
        big.layers.terrain[at(x, z)] = Terrain.field;
        big.layers.fieldOwner[at(x, z)] = 3;
      }
    const a = fieldInstances(big.layers, 2);
    const b = fieldInstances(big.layers, 2);
    expect(a).toEqual(b);
    const stooks = a.filter((f) => f.key === 'stook');
    const stubble = a.filter((f) => f.key === 'stubble');
    expect(stubble.length).toBe(1600);
    expect(stooks.length).toBeGreaterThan((1600 / STOOK_EVERY) * 0.7);
    expect(stooks.length).toBeLessThan((1600 / STOOK_EVERY) * 1.3);
    // Every stook stands on a stubble tile.
    const cut = new Set(stubble.map((f) => at(f.x, f.z)));
    for (const s of stooks) expect(cut.has(at(s.x, s.z))).toBe(true);
    // And none in summer.
    expect(fieldInstances(big.layers, 1).some((f) => f.key === 'stook')).toBe(false);
  });
});
