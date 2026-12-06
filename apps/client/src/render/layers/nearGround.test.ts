import { CHUNK_SIZE, MAP_SIZE, Terrain, treeValue } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import type { Mirror } from '../../state/mirror';
import { buildNearGroundChunk, decorClear, ITEM_FLOATS, NEAR_GROUND_KINDS, selectItems } from './nearGround';

function layers(): Mirror['layers'] {
  const n = MAP_SIZE * MAP_SIZE;
  return {
    terrain: new Uint8Array(n),
    water: new Uint8Array(n),
    road: new Uint8Array(n),
    tree: new Uint8Array(n),
    occupant: new Int32Array(n),
    lot: new Int32Array(n),
    fieldOwner: new Int32Array(n),
    crop: new Uint8Array(n),
  } as unknown as Mirror['layers'];
}

const flat = (): number => 0;
const kind = (id: string): number => NEAR_GROUND_KINDS.findIndex((k) => k.id === id);

/** Every item of every kind in the chunks (cx, cz) over a range, as [kind, x, z]. */
function all(L: Mirror['layers'], decor = new Set<number>(), chunks = 4): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let cz = 0; cz < chunks; cz++)
    for (let cx = 0; cx < chunks; cx++)
      buildNearGroundChunk(L, cx, cz, decor, flat).items.forEach((data, k) => {
        expect(data.length % ITEM_FLOATS).toBe(0);
        for (let o = 0; o < data.length; o += ITEM_FLOATS) out.push([k, data[o]!, data[o + 2]!]);
      });
  return out;
}

describe('P6F the near ground', () => {
  it('is the same on both seats: the same map gives the same things', () => {
    const L = layers();
    for (let x = 0; x < 64; x++) L.road[20 * MAP_SIZE + x] = 1;
    for (let x = 30; x < 40; x++) L.tree[10 * MAP_SIZE + x] = treeValue(1, 3);
    const a = buildNearGroundChunk(L, 1, 1, new Set(), flat);
    const b = buildNearGroundChunk(L, 1, 1, new Set(), flat);
    expect(a).toEqual(b);
    expect(a.items.some((d) => d.length > 0)).toBe(true);
  });

  it('never lies on a street, a plot, a field, water, a building or round decor', () => {
    const L = layers();
    const N = MAP_SIZE;
    const span = CHUNK_SIZE * 4;
    for (let z = 0; z < span; z++)
      for (let x = 0; x < span; x++) {
        const i = z * N + x;
        // Stripes of everything a small thing must keep off, with open ground and trees between.
        if (x % 16 === 3) L.road[i] = 3;
        else if (x % 16 === 6) L.occupant[i] = 7;
        else if (x % 16 === 8) L.lot![i] = 2;
        else if (x % 16 === 10) L.water[i] = 1;
        else if (x % 16 === 12) L.fieldOwner![i] = 5;
        else if (x % 16 === 13) L.terrain[i] = Terrain.field;
        else if (x % 16 === 14) L.crop![i] = 80;
        else if (x % 16 === 0 && z % 3 === 0) L.tree[i] = treeValue(z % 2 ? 1 : 3, 3);
        if (z % 16 === 5 && x % 16 < 3) L.road[i] = 1;
      }
    const decor = decorClear([{ fx: 20.5 * 256, fz: 20.5 * 256 }]);
    expect(decor.has(20 * N + 20)).toBe(true);
    expect(decor.has(21 * N + 19)).toBe(true);
    const things = all(L, decor);
    expect(things.length).toBeGreaterThan(20);
    for (const [, x, z] of things) {
      const i = Math.floor(z) * N + Math.floor(x);
      expect(L.road[i]!).toBeLessThanOrEqual(2);
      expect(L.occupant[i]).toBe(0);
      expect(L.lot![i]).toBe(0);
      expect(L.water[i]).toBe(0);
      expect(L.fieldOwner![i]).toBe(0);
      expect(L.crop![i]).toBe(0);
      expect(L.terrain[i]).not.toBe(Terrain.field);
      expect(decor.has(i)).toBe(false);
    }
  });

  it('keeps each thing to its habitat', () => {
    const L = layers();
    const N = MAP_SIZE;
    // A straight path, a building with open ground round it, broadleaves and pines apart.
    for (let x = 0; x < 64; x++) L.road[8 * N + x] = 1;
    for (let z = 20; z < 24; z++) for (let x = 20; x < 24; x++) L.occupant[z * N + x] = 9;
    for (let x = 36; x < 46; x += 2) L.tree[30 * N + x] = treeValue(1, 3);
    for (let x = 4; x < 14; x += 2) L.tree[44 * N + x] = treeValue(3, 3);
    const things = all(L);
    const of = (id: string) => things.filter(([k]) => k === kind(id));
    // Grit only on the path's own tiles, off its trodden middle.
    expect(of('grit').length).toBeGreaterThan(3);
    for (const [, x, z] of of('grit')) {
      expect(L.road[Math.floor(z) * N + Math.floor(x)]).toBe(1);
      expect(Math.abs(z - 8.5)).toBeGreaterThan(0.21);
    }
    // Moss only against the building here (no forest floor in this map).
    expect(of('moss').length).toBeGreaterThan(0);
    for (const [, x, z] of of('moss')) {
      const near = Math.max(Math.abs(x - 22), Math.abs(z - 22));
      expect(near).toBeLessThan(3.01);
    }
    // Leaves within two tiles of a broadleaf, cones beside a pine, and neither on a tree's own tile.
    expect(of('leaves:0').length + of('leaves:1').length).toBeGreaterThan(3);
    for (const [, x, z] of [...of('leaves:0'), ...of('leaves:1')]) {
      expect(Math.abs(Math.floor(z) - 30)).toBeLessThanOrEqual(2);
      expect(L.tree[Math.floor(z) * N + Math.floor(x)]).toBe(0);
    }
    for (const [, , z] of of('cone')) expect(Math.abs(Math.floor(z) - 44)).toBeLessThanOrEqual(1);
    // Molehills keep well away from anything built or planted.
    for (const [, x, z] of of('molehill')) {
      const tx = Math.floor(x);
      const tz = Math.floor(z);
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          if (tx + dx < 0 || tz + dz < 0) continue;
          const j = (tz + dz) * N + tx + dx;
          expect(L.occupant[j]! + L.road[j]! + L.tree[j]!).toBe(0);
        }
    }
  });

  it('is sparse: a few things a tile at the very most', () => {
    const L = layers();
    for (let x = 0; x < 64; x += 3)
      for (let z = 0; z < 64; z += 3) L.tree[z * MAP_SIZE + x] = treeValue(1, 3);
    expect(all(L).length).toBeLessThan(64 * 64 * 1.2);
    expect(all(layers()).length).toBeLessThan(64 * 64 * 0.05);
  });

  it('fills only what lies within the radius', () => {
    const L = layers();
    for (let x = 0; x < 64; x++) L.road[8 * MAP_SIZE + x] = 1;
    const chunks = new Map([[0, buildNearGroundChunk(L, 0, 0, new Set(), flat)]]);
    const out: number[] = [];
    const n = selectItems(chunks, kind('grit'), 8, 8.5, 3, out);
    expect(n).toBeGreaterThan(0);
    expect(out.length).toBe(n * ITEM_FLOATS);
    for (let o = 0; o < out.length; o += ITEM_FLOATS)
      expect(Math.hypot(out[o]! - 8, out[o + 2]! - 8.5)).toBeLessThanOrEqual(3);
    expect(selectItems(chunks, kind('grit'), 200, 200, 3, out)).toBe(0);
  });
});
