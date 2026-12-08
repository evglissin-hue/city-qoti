// @vitest-environment happy-dom
// P5C: the river's edge (shingle on the sand, reeds at the waterline) and the lawn's ferns: where
// the nature layer puts them, from the map alone.
import { CHUNK_SIZE, MAP_SIZE, Terrain, Water } from '@qoti/sim';
import { MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { ScatterField, type ScatterChunk } from '../scatter';
import { surfaceY, SurfaceTiles, WATER_Y } from '../surface';
import { buildNatureChunk, propKinds, waterline } from './nature';

const at = (x: number, z: number): number => z * MAP_SIZE + x;

/** Grass with a river four tiles wide running north to south through chunk (1, 1). */
function riverValley(): Mirror {
  const m = new Mirror();
  const L = m.layers;
  for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) L.terrain[i] = Terrain.grass;
  for (let z = 0; z < MAP_SIZE; z++)
    for (let x = 22; x < 26; x++) {
      L.water[at(x, z)] = Water.river;
      L.terrain[at(x, z)] = Terrain.water;
    }
  return m;
}

function field(): ScatterField {
  const env = createWorldEnv(new PerspectiveCamera());
  return new ScatterField(new Scene(), new MeshBasicMaterial(), propKinds(1).kinds, env);
}

/** Positions (x, y, z) of a kit's instances in a chunk, every variant. */
function placed(f: ScatterField, chunk: ScatterChunk, kit: string): [number, number, number][] {
  const out: [number, number, number][] = [];
  f.kinds.forEach((k, i) => {
    if (!k.id.startsWith(`${kit}:`)) return;
    const m = chunk.matrices[i]!;
    for (let o = 0; o < m.length; o += 16) out.push([m[o + 12]!, m[o + 13]!, m[o + 14]!]);
  });
  return out;
}

describe('the waterline', () => {
  it('is found between a bank tile and the water beside it, and not away from the water', () => {
    const m = riverValley();
    const tiles = new SurfaceTiles(m);
    const t = waterline(tiles, 21.5, 20.5, 1, 0);
    expect(t).not.toBeNull();
    expect(t!).toBeGreaterThan(0);
    expect(t!).toBeLessThanOrEqual(1);
    // The ground there is at the water's surface, give or take the step.
    expect(Math.abs(surfaceY(tiles, 21.5 + t!, 20.5) - WATER_Y)).toBeLessThan(0.03);
    expect(waterline(tiles, 21.5, 20.5, -1, 0)).toBeNull();
    expect(waterline(tiles, 10.5, 20.5, 1, 0)).toBeNull();
  });
});

describe('the river edge', () => {
  it('lays shingle on the sand above the water and stands reeds at the waterline, never in the stream', () => {
    const m = riverValley();
    const f = field();
    const tiles = new SurfaceTiles(m);
    let pebbles = 0;
    let reeds = 0;
    for (let cz = 0; cz < 6; cz++) {
      const chunk = buildNatureChunk(f, tiles, m, 1, cz, new Set(), 30);
      for (const [x, y, z] of placed(f, chunk, 'pebbles')) {
        pebbles++;
        // On a bank tile (not a water tile), on dry ground just above the water.
        expect(m.layers.water[at(Math.floor(x), Math.floor(z))]).toBe(0);
        expect(y).toBeGreaterThan(WATER_Y);
        expect(y).toBeLessThan(WATER_Y + 0.17);
      }
      for (const [x, y, z] of placed(f, chunk, 'reeds')) {
        reeds++;
        // On the bank tile or the first step into the shallows, feet at the surface, not midstream.
        const bank = Math.min(Math.abs(x - 22), Math.abs(x - 26));
        expect(bank).toBeLessThan(1);
        expect(Math.abs(y - WATER_Y)).toBeLessThan(0.12);
        expect(z).toBeGreaterThanOrEqual(cz * CHUNK_SIZE);
      }
    }
    // Two banks, 96 tiles each: shingle on a good share of them, reeds in clumps on some reaches.
    console.log(`river edge, 192 bank tiles: ${pebbles} shingle patches, ${reeds} reed clumps`);
    expect(pebbles).toBeGreaterThan(40);
    expect(pebbles).toBeLessThan(200);
    // (This flat test valley's gentle banks also take the older rule's reeds on every tile.)
    expect(reeds).toBeGreaterThan(20);
    expect(reeds).toBeLessThan(600);
  });

  it('is the same on both seats', () => {
    const m = riverValley();
    const f = field();
    const a = buildNatureChunk(f, new SurfaceTiles(m), m, 1, 1, new Set(), 30);
    const b = buildNatureChunk(f, new SurfaceTiles(m), m, 1, 1, new Set(), 30);
    expect(a.matrices).toEqual(b.matrices);
  });

  it('leaves the town bank bare: no shingle where a home stands by the water (its bank is dressed stone)', () => {
    const m = riverValley();
    for (let z = 16; z < 32; z++) for (let x = 18; x < 20; x++) m.layers.occupant[at(x, z)] = 5;
    const f = field();
    const chunk = buildNatureChunk(f, new SurfaceTiles(m), m, 1, 1, new Set(), 30);
    // The west bank (x 21) is the town's; the east bank (x 26) is five tiles from the houses.
    for (const [x] of placed(f, chunk, 'pebbles')) expect(x).toBeGreaterThan(25);
  });
});

describe('ferns', () => {
  it('grow at a wood edge in the country and not on a mown lawn by a home', () => {
    const count = (homes: boolean): number => {
      const m = new Mirror();
      const L = m.layers;
      for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) L.terrain[i] = Terrain.grass;
      // Rows of trees with open grass between them: every open tile has tree neighbors.
      for (let z = 16; z < 32; z += 2) for (let x = 16; x < 32; x++) L.tree[at(x, z)] = 1;
      if (homes) for (let z = 17; z < 32; z += 2) for (let x = 16; x < 32; x += 4) L.occupant[at(x, z)] = 3;
      const f = field();
      const chunk = buildNatureChunk(f, new SurfaceTiles(m), m, 1, 1, new Set(), 30);
      // Under the trees themselves ferns stay (the forest floor); count the open tiles only.
      return placed(f, chunk, 'fern').filter(([x, , z]) => !L.tree[at(Math.floor(x), Math.floor(z))]).length;
    };
    expect(count(false)).toBeGreaterThan(10);
    expect(count(true)).toBe(0);
  });
});

describe('P8H: a pond filled back in', () => {
  it('stands lily pads and reeds round the pond, and none once the water is gone', () => {
    const m = new Mirror();
    const L = m.layers;
    for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) L.terrain[i] = Terrain.grass;
    const pond: number[] = [];
    for (let z = 22; z < 26; z++) for (let x = 22; x < 26; x++) pond.push(at(x, z));
    for (const i of pond) {
      L.water[i] = Water.pond;
      L.terrain[i] = Terrain.water;
    }
    const f = field();
    const count = (): number => {
      const chunk = buildNatureChunk(f, new SurfaceTiles(m), m, 1, 1, new Set(), 30);
      return placed(f, chunk, 'lily-pads').length + placed(f, chunk, 'reeds').length;
    };
    expect(count()).toBeGreaterThan(3);
    // terrain.fill: the water goes and the tile is grass again.
    for (const i of pond) {
      L.water[i] = Water.none;
      L.terrain[i] = Terrain.grass;
    }
    expect(count()).toBe(0);
  });
});
