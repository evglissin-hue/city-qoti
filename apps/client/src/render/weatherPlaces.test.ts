// Where the weather touches things: splashes on stone before grass and never on a roof or the river, drops
// under eaves, leaves from the trees that are letting go that day.
import { MAP_SIZE, treeValue } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  eavePlaces,
  FALLING,
  glintPlaces,
  leafPlaces,
  shedding,
  sheenPlaces,
  SHEEN_STEP,
  shimmerPlaces,
  splashPlaces,
  type PlaceHelp,
  type PlaceReader,
} from './weatherPlaces';

const HELP: PlaceHelp = {
  groundY: (x) => (x > 60 ? 1 : 0.5),
  footprint: (b) => ({ x: b.x, z: b.z, w: 3, d: 2 }),
};

type Layers = Record<'tree' | 'road' | 'water' | 'occupant' | 'fieldOwner', Uint8Array>;
function map(): { layers: Layers; buildings: PlaceReader['buildings'] } {
  const n = MAP_SIZE * MAP_SIZE;
  const layers = {
    tree: new Uint8Array(n),
    road: new Uint8Array(n),
    water: new Uint8Array(n),
    occupant: new Uint8Array(n),
    fieldOwner: new Uint8Array(n),
  };
  return { layers, buildings: new Map() };
}
const tile = (x: number, z: number): number => Math.floor(z) * MAP_SIZE + Math.floor(x);

describe('splashes', () => {
  it('strike stone where there is stone, and never a roof or the river', () => {
    const m = map();
    for (let x = 30; x < 70; x++) m.layers.road[tile(x, 50)] = 3;
    for (let z = 30; z < 70; z++) m.layers.water[tile(40, z)] = 1;
    for (let z = 45; z < 49; z++) for (let x = 48; x < 54; x++) m.layers.occupant[tile(x, z)] = 1;
    const at = splashPlaces(m, HELP, 50, 50, 12, 260);
    expect(at.length).toBeGreaterThan(150);
    expect(at.length).toBeLessThanOrEqual(260);
    for (const p of at) {
      expect(p.kind).toBe(FALLING.splash);
      expect(m.layers.water[tile(p.x, p.z)]).toBe(0);
      expect(m.layers.occupant[tile(p.x, p.z)]).toBe(0);
      expect(p.y).toBeGreaterThan(HELP.groundY(p.x, p.z));
    }
    // One row of street in twenty four has far more than its share.
    const onStreet = at.filter((p) => Math.floor(p.z) === 50).length;
    expect(onStreet / at.length).toBeGreaterThan(0.08);
  });

  it('keep their stones while the view moves over them', () => {
    const m = map();
    const key = (p: { x: number; z: number }): string => `${p.x.toFixed(3)},${p.z.toFixed(3)}`;
    const a = new Set(splashPlaces(m, HELP, 50, 50, 12, 400).map(key));
    const b = splashPlaces(m, HELP, 52, 50, 12, 400).map(key);
    expect(b.filter((k) => a.has(k)).length / b.length).toBeGreaterThan(0.6);
  });
});

describe('eaves', () => {
  it('run on both long sides of the houses near by, nearest first', () => {
    const m = map();
    const b = new Map([
      [1, { x: 50, z: 50, stage: 'built', def: 'cottage', rot: 0 }],
      [2, { x: 56, z: 50, stage: 'built', def: 'cottage', rot: 0 }],
      [3, { x: 52, z: 54, stage: 'site', def: 'cottage', rot: 0 }],
      [4, { x: 120, z: 50, stage: 'built', def: 'cottage', rot: 0 }],
    ]);
    const at = eavePlaces({ ...m, buildings: b }, HELP, 51, 51, 16, 100);
    expect(at.length).toBeGreaterThan(10);
    for (const p of at) {
      expect(p.kind).toBe(FALLING.eave);
      expect(p.high).toBeGreaterThan(0.5);
      expect(p.x).toBeLessThan(60);
      // Just outside the wall.
      const out = Math.min(Math.abs(p.z - 50), Math.abs(p.z - 52));
      expect(out).toBeCloseTo(0.07, 5);
    }
    expect(at[0]!.x).toBeLessThan(53.1);
    expect(new Set(at.map((p) => Math.round(p.z))).size).toBe(2);
    expect(eavePlaces({ ...m, buildings: b }, HELP, 51, 51, 16, 4).length).toBe(4);
  });
});

describe('leaves', () => {
  const YEAR = { leafDown: 0.3, autumn: 1, blossom: 0 };
  function wood(species: number): ReturnType<typeof map> {
    const m = map();
    for (let z = 40; z < 60; z += 2)
      for (let x = 40; x < 60; x += 2) m.layers.tree[tile(x, z)] = treeValue(species, 3);
    return m;
  }

  it('leave the trees that are letting go, each kind in its own days, and never a pine', () => {
    const birch = leafPlaces(wood(2), HELP, 50, 50, 14, 900, YEAR);
    const oak = leafPlaces(wood(3), HELP, 50, 50, 14, 900, YEAR);
    expect(birch.length).toBeGreaterThan(60);
    expect(oak.length).toBeLessThan(birch.length * 0.2);
    expect(leafPlaces(wood(3), HELP, 50, 50, 14, 900, { ...YEAR, leafDown: 0.8 }).length).toBeGreaterThan(60);
    expect(leafPlaces(wood(1), HELP, 50, 50, 14, 900, YEAR)).toEqual([]);
    expect(leafPlaces(wood(2), HELP, 50, 50, 14, 900, { leafDown: 0, autumn: 0, blossom: 0 })).toEqual([]);
    // From inside a crown, over the ground it will lie on.
    for (const p of birch) {
      expect(p.kind).toBe(FALLING.leaf);
      expect(p.high).toBeGreaterThan(0.3);
      expect(m2(p.x, p.z)).toBeLessThan(0.71);
    }
    function m2(x: number, z: number): number {
      const cx = Math.round((x - 0.5) / 2) * 2 + 0.5;
      const cz = Math.round((z - 0.5) / 2) * 2 + 0.5;
      return Math.hypot(x - cx, z - cz);
    }
  });

  it('are petals under a wild cherry in spring', () => {
    const at = leafPlaces(wood(2), HELP, 50, 50, 14, 900, { leafDown: 0, autumn: 0, blossom: 1 });
    expect(at.length).toBeGreaterThan(20);
    expect(at.every((p) => p.kind === FALLING.petal)).toBe(true);
  });

  it('start with a leaf or two from the early kinds, and come to an end', () => {
    expect(shedding(2, 0.1, -0.5, 0.8)).toBeGreaterThan(0);
    expect(shedding(2, 0.9, -0.5, 0.8)).toBe(0);
    expect(shedding(3, 0.1, -0.5, 0.8)).toBe(0);
    for (const k of [2, 3, 4, 5, 6, 7])
      for (const own of [0, 0.5, 0.99]) expect(shedding(k, own, 1.3, 1)).toBe(0);
  });
});

describe('a gust', () => {
  it('shows on open grass only, one sheet deep, lying along the ground, on a lattice that stays put', () => {
    const m = map();
    for (let z = 0; z < MAP_SIZE; z++) m.layers.road[tile(50, z)] = 3;
    for (let z = 40; z < 60; z++) for (let x = 60; x < 70; x++) m.layers.tree[tile(x, z)] = treeValue(3, 3);
    for (let z = 34; z < 38; z++) for (let x = 40; x < 48; x++) m.layers.fieldOwner[tile(x, z)] = 9;
    const slope: PlaceHelp = { ...HELP, groundY: (x) => x * 0.1 };
    const at = sheenPlaces(m, slope, 52, 50, 24, 400);
    expect(at.length).toBeGreaterThan(60);
    const key = (p: { x: number; z: number }): string => `${p.x},${p.z}`;
    const all = new Set(at.map(key));
    expect(all.size).toBe(at.length);
    const half = SHEEN_STEP / 2;
    for (const p of at) {
      expect(p.kind).toBe(FALLING.sheen);
      // Nothing but grass under any part of it.
      for (let z = p.z - half + 0.5; z < p.z + half; z++)
        for (let x = p.x - half + 0.5; x < p.x + half; x++) {
          expect(m.layers.road[tile(x, z)]).toBe(0);
          expect(m.layers.tree[tile(x, z)]).toBe(0);
          expect(m.layers.fieldOwner[tile(x, z)]).toBe(0);
        }
      expect(p.r).toBeCloseTo(0.1, 5);
      expect(p.g).toBeCloseTo(0, 5);
      // It says where there is no sheet beyond it, so its strokes can thin out there.
      if (Math.hypot(p.x + SHEEN_STEP - 52, p.z - 50) < 24)
        expect((p.b & 1) === 0, key(p)).toBe(all.has(key({ x: p.x + SHEEN_STEP, z: p.z })));
    }
    const moved = sheenPlaces(m, slope, 57, 51, 24, 400).map(key);
    expect(moved.filter((k) => all.has(k)).length / moved.length).toBeGreaterThan(0.6);
  });

  it('turns over the leaves of a wood, but not a pine or a sapling', () => {
    const m = map();
    for (let z = 40; z < 60; z++)
      for (let x = 40; x < 60; x++)
        m.layers.tree[tile(x, z)] = treeValue(x < 47 ? 1 : x < 53 ? 6 : 3, z < 50 ? 3 : 1);
    const at = shimmerPlaces(m, HELP, 50, 50, 20, 900);
    expect(at.length).toBeGreaterThan(60);
    for (const p of at) {
      expect(p.x).toBeGreaterThan(47);
      expect(p.z).toBeLessThan(50);
    }
    // A willow's undersides are silver.
    expect(at.find((p) => p.x < 53)!.r).toBeGreaterThan(at.find((p) => p.x > 53)!.r);
    expect(shimmerPlaces(m, HELP, 50, 50, 20, 30).length).toBe(30);
  });
});

describe('frost', () => {
  it('catches the light on open ground, never on a road or the river', () => {
    const m = map();
    for (let x = 0; x < MAP_SIZE; x++) m.layers.road[tile(x, 50)] = 3;
    const at = glintPlaces(m, HELP, 50, 50, 14, 200);
    expect(at.length).toBeGreaterThan(80);
    expect(at.length).toBeLessThanOrEqual(200);
    for (const p of at) expect(Math.floor(p.z)).not.toBe(50);
  });
});
