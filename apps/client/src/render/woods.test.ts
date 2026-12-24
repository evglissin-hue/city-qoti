// The woods' rules: what a tree is by where it stands, where the dead ones are, and what grows on the
// ground of a wood and before its edge. All of it pure, from the map's layers and a hash of the tile.
import { SHAPE } from '@qoti/art';
import { MAP_SIZE, Terrain, treeValue, Water } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  MANTLE,
  shapeAt,
  SNAG_ONE_IN,
  snagAt,
  standing,
  trunkAt,
  VETERAN_ONE_IN,
  wild,
  woodlandAt,
  type WoodLayers,
  type WoodThing,
} from './woods';

const OAK = 1;
const PINE = 3;
const at = (x: number, z: number): number => z * MAP_SIZE + x;

interface Map0 extends WoodLayers {
  tree: Uint8Array;
  terrain: Uint8Array;
  water: Uint8Array;
  road: Uint8Array;
  occupant: Uint32Array;
  lot: Uint32Array;
}

/** Open grass, and a square wood of one species with room for a gap here and there. */
function valley(species = OAK, x0 = 40, z0 = 40, x1 = 120, z1 = 120): Map0 {
  const n = MAP_SIZE * MAP_SIZE;
  const L: Map0 = {
    tree: new Uint8Array(n),
    terrain: new Uint8Array(n).fill(Terrain.grass),
    water: new Uint8Array(n),
    road: new Uint8Array(n),
    occupant: new Uint32Array(n),
    lot: new Uint32Array(n),
  };
  for (let z = z0; z < z1; z++)
    for (let x = x0; x < x1; x++) if ((x * 7 + z * 13) % 5 !== 0) L.tree[at(x, z)] = treeValue(species, 3);
  return L;
}

/** Everything on a rectangle of tiles. */
function things(L: WoodLayers, x0: number, z0: number, x1: number, z1: number): WoodThing[] {
  const out: WoodThing[] = [];
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) out.push(...woodlandAt(L, x, z));
  return out;
}

const TALL = new Set(['hazel', 'hawthorn', 'bramble', 'bracken']);

describe('where a tree stands', () => {
  const L = valley();

  it('is nowhere in particular out in the grass, at an edge on a rim, and deep in the middle', () => {
    const alone = standing(L.tree, 10, 10);
    expect(alone).toMatchObject({ deep: 0, edge: 0, trees: 0 });
    const west = standing(L.tree, 40, 80);
    expect(west.edge).toBeGreaterThan(0.6);
    // The way out of the wood from its west side is west.
    expect(west.ox).toBeLessThan(-0.95);
    expect(Math.hypot(west.ox, west.oz)).toBeCloseTo(1, 6);
    const heart = standing(L.tree, 80, 80);
    expect(heart.deep).toBeGreaterThan(0.9);
    expect(heart.edge).toBeLessThan(0.1);
  });

  it('decides its shape: wide in the open, leaning at the edge, tall in the deep, one in thirty a veteran', () => {
    const count = (x: number, z: number, n: number): Map<number, number> => {
      const s = standing(L.tree, x, z);
      const out = new Map<number, number>();
      for (let k = 0; k < n; k++) {
        const shape = shapeAt(s, k % 190, Math.floor(k / 190) + 7);
        out.set(shape, (out.get(shape) ?? 0) + 1 / n);
      }
      return out;
    };
    const most = (m: Map<number, number>): number => [...m].sort((a, b) => b[1] - a[1])[0]![0];
    const [open, rim, deep] = [count(10, 10, 6000), count(40, 80, 6000), count(80, 80, 6000)];
    expect(most(open)).toBe(SHAPE.open);
    expect(most(rim)).toBe(SHAPE.edge);
    expect(most(deep)).toBe(SHAPE.tall);
    for (const m of [open, rim, deep]) {
      expect(m.get(SHAPE.veteran)! * VETERAN_ONE_IN).toBeGreaterThan(0.8);
      expect(m.get(SHAPE.veteran)! * VETERAN_ONE_IN).toBeLessThan(1.2);
      expect(m.size).toBeGreaterThanOrEqual(4);
    }
  });

  it('keeps its foot on its own tile', () => {
    for (let z = 36; z < 60; z++)
      for (let x = 36; x < 60; x++) {
        const [px, pz] = trunkAt(standing(L.tree, x, z), x, z);
        expect(Math.floor(px)).toBe(x);
        expect(Math.floor(pz)).toBe(z);
      }
  });
});

describe('the dead trees still standing', () => {
  it('are few, in the deep of a wood, on bare tiles that nobody uses or walks by', () => {
    const L = valley();
    let bare = 0;
    const found: [number, number][] = [];
    for (let z = 0; z < MAP_SIZE; z++)
      for (let x = 0; x < MAP_SIZE; x++) {
        if (!L.tree[at(x, z)] && standing(L.tree, x, z).deep >= 0.5) bare++;
        if (!snagAt(L, x, z)) continue;
        found.push([x, z]);
        expect(L.tree[at(x, z)]).toBe(0);
        expect(standing(L.tree, x, z).deep).toBeGreaterThanOrEqual(0.5);
      }
    expect(found.length).toBeGreaterThan(0);
    expect(found.length / bare).toBeLessThan(1.6 / SNAG_ONE_IN);
    // A road beside one, and it was never there.
    const [x, z] = found[0]!;
    expect(snagAt(L, x, z)).toBe(true);
    L.road[at(x + 1, z)] = 1;
    expect(snagAt(L, x, z)).toBe(false);
    L.road[at(x + 1, z)] = 0;
    L.occupant[at(x, z + 1)] = 9;
    expect(snagAt(L, x, z)).toBe(false);
  });
});

describe('the wood edge and floor', () => {
  it('is the same on both seats', () => {
    expect(things(valley(), 30, 30, 90, 90)).toEqual(things(valley(), 30, 30, 90, 90));
  });

  it('keeps off water, ways, plots, buildings, fields and the open grass', () => {
    const L = valley();
    for (let x = 0; x < MAP_SIZE; x++) L.road[at(x, 70)] = 1;
    for (let z = 0; z < MAP_SIZE; z++) {
      L.water[at(90, z)] = Water.river;
      L.terrain[at(90, z)] = Terrain.water;
      L.tree[at(90, z)] = 0;
    }
    for (let x = 34; x < 40; x++) for (let z = 50; z < 60; z++) L.terrain[at(x, z)] = Terrain.field;
    for (let x = 60; x < 64; x++) for (let z = 36; z < 40; z++) L.lot[at(x, z)] = 5;
    L.occupant[at(100, 100)] = 7;
    L.tree[at(100, 100)] = 0;
    for (const t of things(L, 0, 0, MAP_SIZE, MAP_SIZE)) {
      const x = Math.floor(t.x);
      // (A thing may lean a hand's breadth over its own tile's border, never start on another's ground.)
      expect(x).toBeGreaterThanOrEqual(40 - MANTLE - 1);
      expect(x).toBeLessThanOrEqual(120 + MANTLE);
    }
    for (let z = 0; z < MAP_SIZE; z++)
      for (let x = 0; x < MAP_SIZE; x++) if (!wild(L, x, z)) expect(woodlandAt(L, x, z)).toEqual([]);
    // Nothing tall by the road, the plot, the field or the house.
    for (let x = 20; x < 140; x++)
      for (const z of [69, 71])
        expect(
          woodlandAt(L, x, z).filter((t) => TALL.has(t.kit)),
          `by the road at ${x}`,
        ).toEqual([]);
    for (let z = 50; z < 60; z++)
      expect(
        woodlandAt(L, 40, z).filter((t) => TALL.has(t.kit)),
        `by the field at ${z}`,
      ).toEqual([]);
  });

  it('lets no fern or bramble in at the garden: where the town mows there is only what its trees drop', () => {
    const L = valley();
    for (let z = 50; z < 72; z += 4)
      for (let x = 50; x < 72; x += 4) {
        L.tree[at(x, z)] = 0;
        L.occupant[at(x, z)] = 3;
      }
    const lawns = things(L, 52, 52, 70, 70);
    expect(lawns.length).toBeGreaterThan(20);
    expect(new Set(lawns.map((t) => t.kit))).toEqual(new Set(['litter']));
    // The same ground with no homes on it.
    expect(new Set(things(valley(), 52, 52, 70, 70).map((t) => t.kit)).size).toBeGreaterThan(4);
  });

  it('a tree alone in a meadow keeps its grass', () => {
    const L = valley(OAK, 40, 40, 41, 41);
    L.tree[at(40, 40)] = treeValue(OAK, 3);
    expect(things(L, 30, 30, 50, 50)).toEqual([]);
  });

  it('the mantle thins outward and is gone past its reach', () => {
    const L = valley();
    /** Things a tile, by how many tiles out from the wood's west and east sides. */
    const out = [1, 2, 3, 4, 5].map((d) => {
      const west = things(L, 40 - d, 44, 41 - d, 116).length;
      const east = things(L, 119 + d, 44, 120 + d, 116).length;
      return (west + east) / 144;
    });
    expect(out[0]).toBeGreaterThan(0.35);
    expect(out[0]).toBeGreaterThan(out[1]!);
    expect(out[1]).toBeGreaterThan(out[2]!);
    expect(out[2]).toBeGreaterThan(0.01);
    expect(out.slice(3)).toEqual([0, 0]);
    // Shrubs stand nearest the trees, and none in the last tile of it.
    expect(things(L, 37, 44, 38, 116).some((t) => t.kit === 'hazel' || t.kit === 'hawthorn')).toBe(false);
  });

  it('a wood has the floor its trees give it', () => {
    const count = (list: WoodThing[], kit: string): number => list.filter((t) => t.kit === kit).length;
    const oaks = things(valley(OAK), 50, 50, 110, 110);
    const pines = things(valley(PINE), 50, 50, 110, 110);
    for (const list of [oaks, pines]) {
      expect(count(list, 'litter')).toBeGreaterThan(60 * 60 * 0.8);
      expect(count(list, 'wood-fern')).toBeGreaterThan(100);
      expect(count(list, 'mossy-log')).toBeGreaterThan(3);
      expect(count(list, 'wood-stump')).toBeGreaterThan(3);
      expect(count(list, 'wood-fungi')).toBeGreaterThan(50);
    }
    // Needles under pines, leaves under oaks; moss likes the pines, bluebells and ferns never as much.
    expect(new Set(pines.filter((t) => t.kit === 'litter').map((t) => t.shade))).toEqual(new Set([1]));
    expect(new Set(oaks.filter((t) => t.kit === 'litter').map((t) => t.shade))).toEqual(new Set([0]));
    expect(count(pines, 'bluebells')).toBe(0);
    expect(count(oaks, 'bluebells')).toBeGreaterThan(200);
    expect(count(pines, 'wood-moss')).toBeGreaterThan(count(oaks, 'wood-moss') * 1.4);
    expect(count(oaks, 'wood-fern')).toBeGreaterThan(count(pines, 'wood-fern') * 1.5);
    // Bluebells come in drifts, not a sprinkle: where there are any on a tile there are some next door.
    const blue = new Set(
      oaks.filter((t) => t.kit === 'bluebells').map((t) => at(Math.floor(t.x), Math.floor(t.z))),
    );
    const near = [...blue].filter((i) => [1, -1, MAP_SIZE, -MAP_SIZE].some((d) => blue.has(i + d))).length;
    expect(near / blue.size).toBeGreaterThan(0.9);
  });
});
