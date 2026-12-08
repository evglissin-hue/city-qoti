// @vitest-environment happy-dom
// P5C: the river's edge (P8F: reed beds, shingle on a bend's outside) and the lawn's ferns: where
// the nature layer puts them, from the map alone.
import { CHUNK_SIZE, MAP_SIZE, Terrain, Water } from '@qoti/sim';
import { MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { ScatterField, type ScatterChunk } from '../scatter';
import { surfaceY, SurfaceTiles, WATER_Y } from '../surface';
import { shingleAt } from '../banks';
import { buildNatureChunk, CORNER_GAP, fieldHedgeGap, propKinds, waterline } from './nature';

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

/** Grass with a river ring round (40, 40), water from radius 7 to 11: insides and outsides of a bend. */
function ringValley(): Mirror {
  const m = new Mirror();
  const L = m.layers;
  for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) L.terrain[i] = Terrain.grass;
  for (let z = 24; z < 56; z++)
    for (let x = 24; x < 56; x++) {
      const r = Math.hypot(x + 0.5 - 40, z + 0.5 - 40);
      if (r < 7 || r >= 11) continue;
      L.water[at(x, z)] = Water.river;
      L.terrain[at(x, z)] = Terrain.water;
    }
  return m;
}

describe('the river edge', () => {
  it('stands reeds in beds at the waterline, never in the stream, and no shingle on a straight reach', () => {
    const m = riverValley();
    const f = field();
    const tiles = new SurfaceTiles(m);
    let pebbles = 0;
    const bedTiles = new Set<number>();
    for (let cz = 0; cz < 6; cz++) {
      const chunk = buildNatureChunk(f, tiles, m, 1, cz, new Set(), 30);
      pebbles += placed(f, chunk, 'pebbles').length;
      for (const [x, y, z] of placed(f, chunk, 'reeds')) {
        // On the bank tile or the first step into the shallows, feet near the surface, not midstream.
        const bank = Math.min(Math.abs(x - 22), Math.abs(x - 26));
        expect(bank).toBeLessThan(1);
        expect(Math.abs(y - WATER_Y)).toBeLessThan(0.2);
        expect(z).toBeGreaterThanOrEqual(cz * CHUNK_SIZE);
        bedTiles.add(Math.floor(z) * 2 + (x < 24 ? 0 : 1));
      }
    }
    // P8F: a straight bank is no bend's outside: grass to the water, no shingle.
    expect(pebbles).toBe(0);
    // Two banks, 96 tiles each: beds on some reaches, bare bank on others.
    console.log(`river edge, 192 bank tiles: reeds stand on ${bedTiles.size}`);
    expect(bedTiles.size).toBeGreaterThan(15);
    expect(bedTiles.size).toBeLessThan(150);
  });

  it('lays shingle at the waterline on the outside of a bend, and only where the bank is shingle', () => {
    const m = ringValley();
    const f = field();
    const tiles = new SurfaceTiles(m);
    let pebbles = 0;
    for (let cz = 1; cz < 4; cz++)
      for (let cx = 1; cx < 4; cx++) {
        const chunk = buildNatureChunk(f, tiles, m, cx, cz, new Set(), 30);
        for (const [x, y, z] of placed(f, chunk, 'pebbles')) {
          pebbles++;
          const tx = Math.floor(x);
          const tz = Math.floor(z);
          const near = [
            [0, 0],
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ].some(([dx, dz]) => shingleAt(m.layers.water, tx + dx!, tz + dz!));
          expect(near).toBe(true);
          // Outside the ring, never on the island inside it.
          expect(Math.hypot(x - 40, z - 40)).toBeGreaterThan(10);
          expect(y).toBeGreaterThan(WATER_Y - 0.01);
          expect(y).toBeLessThan(WATER_Y + 0.2);
        }
      }
    console.log(`river bend: ${pebbles} pebble patches`);
    expect(pebbles).toBeGreaterThan(10);
  });

  it('is the same on both seats', () => {
    const m = riverValley();
    const f = field();
    const a = buildNatureChunk(f, new SurfaceTiles(m), m, 1, 1, new Set(), 30);
    const b = buildNatureChunk(f, new SurfaceTiles(m), m, 1, 1, new Set(), 30);
    expect(a.matrices).toEqual(b.matrices);
  });

  it('leaves the town bank bare: no shingle where a home stands by the water (its bank is dressed stone)', () => {
    const m = ringValley();
    // Homes along the ring's outer bank to the east.
    for (let z = 32; z < 48; z++) for (let x = 52; x < 54; x++) m.layers.occupant[at(x, z)] = 5;
    const f = field();
    for (let cz = 1; cz < 4; cz++) {
      const chunk = buildNatureChunk(f, new SurfaceTiles(m), m, 3, cz, new Set(), 30);
      for (const [x, , z] of placed(f, chunk, 'pebbles')) expect(x < 50 || z < 30 || z > 50).toBe(true);
    }
  });
});

describe('a pond bank', () => {
  it('keeps its reeds to one side and never lays shingle', () => {
    const m = new Mirror();
    const L = m.layers;
    for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) L.terrain[i] = Terrain.grass;
    for (let z = 20; z < 25; z++)
      for (let x = 20; x < 26; x++) {
        L.water[at(x, z)] = Water.pond;
        L.terrain[at(x, z)] = Terrain.water;
      }
    const f = field();
    const chunk = buildNatureChunk(f, new SurfaceTiles(m), m, 1, 1, new Set(), 30);
    expect(placed(f, chunk, 'pebbles')).toHaveLength(0);
    const reeds = placed(f, chunk, 'reeds');
    expect(reeds.length).toBeGreaterThan(4);
    const sides = new Set(
      reeds.map(([x, , z]) => {
        const tx = Math.floor(x);
        const tz = Math.floor(z);
        return tx < 20 ? 'w' : tx > 25 ? 'e' : tz < 20 ? 'n' : tz > 24 ? 's' : 'in';
      }),
    );
    sides.delete('in');
    expect(sides.size).toBe(1);
  });
});

describe('a field hedge', () => {
  it('often stops short at a corner and has gaps along its run, but stands along most of it', () => {
    const L = new Mirror().layers;
    for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) L.terrain[i] = Terrain.grass;
    // Fields 6 x 4 in a grid, two tiles of grass between them.
    const fields: [number, number][] = [];
    for (let fz = 10; fz < 110; fz += 6)
      for (let fx = 10; fx < 110; fx += 8) {
        fields.push([fx, fz]);
        for (let z = fz; z < fz + 4; z++)
          for (let x = fx; x < fx + 6; x++) L.terrain[at(x, z)] = Terrain.field;
      }
    let corners = 0;
    let cornerGaps = 0;
    let runs = 0;
    let runGaps = 0;
    for (const [fx, fz] of fields)
      for (let x = fx; x < fx + 6; x++) {
        // The grass tile north of the field, facing south onto it.
        const gap = fieldHedgeGap(L.terrain, x, fz - 1, 0, 1);
        if (x === fx || x === fx + 5) {
          corners++;
          if (gap) cornerGaps++;
        } else {
          runs++;
          if (gap) runGaps++;
        }
      }
    console.log(`field hedges: ${cornerGaps}/${corners} corners open, ${runGaps}/${runs} along the run`);
    expect(cornerGaps / corners).toBeGreaterThan(CORNER_GAP - 0.15);
    expect(runGaps / runs).toBeGreaterThan(0.08);
    expect(runGaps / runs).toBeLessThan(0.5);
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
