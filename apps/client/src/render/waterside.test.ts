// What grows and lies at the water: where `waterside.ts` sets it, from the map alone.
import {
  CHUNK_SIZE,
  CHUNKS_PER_SIDE,
  createValley,
  defaultSettings,
  MAP_SIZE,
  Terrain,
  Water,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../state/mirror';
import { riverOf, riverPoint, riverPointOf } from './river';
import { surfaceY, SurfaceTiles, WATER_Y } from './surface';
import {
  STEP_TALL,
  STONE_TALL,
  swimRoom,
  wadeY,
  wadingSpot,
  waterline,
  WATERSIDE_SORTS,
  watersidePieces,
  type WatersidePiece,
} from './waterside';

const N = MAP_SIZE;
const at = (x: number, z: number): number => z * N + x;

/** A generated valley, as a Mirror would hold it. */
function valley(seed: string): Mirror {
  const w = createValley(seed, { ...defaultSettings(), mode: 'standard' });
  const m = new Mirror();
  for (const k of ['terrain', 'height', 'water', 'tree', 'road', 'occupant', 'flags'] as const)
    m.layers[k].set(w.map[k] as never);
  return m;
}

/** Level grass a level up, as a river's banks mostly are. */
function meadow(): Mirror {
  const m = new Mirror();
  m.layers.terrain.fill(Terrain.grass);
  m.layers.height.fill(1);
  return m;
}

function dig(m: Mirror, x0: number, z0: number, x1: number, z1: number, water: number): void {
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      m.layers.water[at(x, z)] = water;
      m.layers.terrain[at(x, z)] = water ? Terrain.water : Terrain.grass;
      m.layers.height[at(x, z)] = water ? 0 : 1;
    }
}

const NONE: ReadonlySet<number> = new Set();

function all(m: Mirror, busy = NONE): WatersidePiece[] {
  const tiles = new SurfaceTiles(m);
  const out: WatersidePiece[] = [];
  for (let cz = 0; cz < CHUNKS_PER_SIDE; cz++)
    for (let cx = 0; cx < CHUNKS_PER_SIDE; cx++) out.push(...watersidePieces(tiles, m.layers, busy, cx, cz));
  return out;
}

const idOf = (p: WatersidePiece): string => WATERSIDE_SORTS[p.sort]!.id;
const of = (ps: readonly WatersidePiece[], ...ids: string[]): WatersidePiece[] =>
  ps.filter((p) => ids.includes(idOf(p)));
const FLOATS = ['cress', 'crowfoot', 'lily'];

describe('the waterside of a valley', () => {
  for (const seed of ['storybook-1', 'willow-3']) {
    const m = valley(seed);
    const tiles = new SurfaceTiles(m);
    const pieces = all(m);

    it(`${seed}: is the same on both seats, and no more than a frame can carry`, () => {
      expect(all(m)).toEqual(pieces);
      const most = new Map<number, number>();
      for (const p of pieces) {
        const c = Math.floor(p.z / CHUNK_SIZE) * CHUNKS_PER_SIDE + Math.floor(p.x / CHUNK_SIZE);
        most.set(c, (most.get(c) ?? 0) + 1);
      }
      console.log(`${seed}: ${pieces.length} pieces, at most ${Math.max(...most.values())} a chunk`);
      expect(pieces.length).toBeGreaterThan(2500);
      expect(pieces.length).toBeLessThan(6500);
      expect(Math.max(...most.values())).toBeLessThan(700);
    });

    it(`${seed}: what floats lies on the water, what stands has its foot on the ground`, () => {
      for (const p of pieces) {
        const y = surfaceY(tiles, p.x, p.z);
        if (FLOATS.includes(idOf(p))) {
          expect(Math.abs(p.y - WATER_Y)).toBeLessThan(0.005);
          expect(y, `${idOf(p)} at ${p.x},${p.z}`).toBeLessThan(WATER_Y);
        } else if (!['drift-log', 'mooring-piles', 'river-stone', 'step-stone', 'turf-lip'].includes(idOf(p)))
          expect(Math.abs(p.y - y), `${idOf(p)} at ${p.x},${p.z}`).toBeLessThan(0.05);
      }
    });

    it(`${seed}: reeds stand in the shallows out of the current, crowfoot in it, lilies out of the riffles`, () => {
      const R = riverOf(m)!;
      const at = riverPointOf();
      const reeds = of(pieces, 'reed', 'reedmace');
      expect(reeds.length).toBeGreaterThan(80);
      for (const p of reeds) {
        expect(surfaceY(tiles, p.x, p.z)).toBeGreaterThan(WATER_Y - 0.21);
        expect(riverPoint(R, p.x, p.z, at).riffle).toBeLessThan(0.75);
      }
      const weed = of(pieces, 'crowfoot');
      expect(weed.length).toBeGreaterThan(20);
      expect(
        weed.filter((p) => riverPoint(R, p.x, p.z, at).riffle > 0.3).length / weed.length,
      ).toBeGreaterThan(0.6);
      for (const p of of(pieces, 'lily')) expect(riverPoint(R, p.x, p.z, at).riffle).toBeLessThan(0.35);
    });

    it(`${seed}: a stone's foot is in the bed and its top out of the water`, () => {
      const stones = of(pieces, 'river-stone', 'step-stone');
      expect(stones.length).toBeGreaterThan(40);
      for (const p of stones) {
        expect(p.y).toBeLessThan(surfaceY(tiles, p.x, p.z));
        const tall = idOf(p) === 'step-stone' ? STEP_TALL : STONE_TALL;
        expect(p.y + tall * p.sy).toBeGreaterThan(WATER_Y + 0.015);
      }
    });

    it(`${seed}: a flower keeps to drifts, with bare bank between them`, () => {
      const R = riverOf(m)!;
      for (const id of ['loosestrife', 'meadowsweet', 'forget-me-not']) {
        const drift = of(pieces, id);
        expect(drift.length, id).toBeGreaterThan(40);
        const beside = drift.filter((p) =>
          drift.some((o) => o !== p && (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < 1.5 * 1.5),
        );
        expect(beside.length / drift.length, id).toBeGreaterThan(0.8);
        const rows = new Set(drift.map((p) => Math.floor(R.ns ? p.z : p.x)));
        expect(rows.size, id).toBeLessThan(N * 0.75);
      }
    });
  }
});

describe('the waterside keeps clear', () => {
  it('of roads, buildings and decor, and leaves a bridge its row', () => {
    const m = valley('storybook-1');
    const R = riverOf(m)!;
    const L = m.layers;
    const tile = (a: number, c: number): number => (R.ns ? at(c, a) : at(a, c));
    // A road along one bank, a house on the other, a bridge, and something set down by the water.
    for (let a = 40; a < 60; a++) L.road[tile(a, R.lo[a]! - 1)] = 1;
    for (let a = 70; a < 73; a++) for (let k = 1; k < 4; k++) L.occupant[tile(a, R.hi[a]! + k)] = 9;
    for (let c = R.lo[90]! - 2; c <= R.hi[90]! + 2; c++) L.road[tile(90, c)] = 1;
    const busy = new Set([tile(110, R.lo[110]! - 1)]);
    const pieces = all(m, busy);
    for (const p of pieces) {
      const i = at(Math.floor(p.x), Math.floor(p.z));
      const where = `${idOf(p)} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`;
      expect(L.occupant[i], where).toBe(0);
      expect(busy.has(i), where).toBe(false);
      if (!['river-stone', 'step-stone'].includes(idOf(p))) expect(L.road[i], where).toBe(0);
    }
    // Where the town's stone comes down to the river no turf or flower grows on it.
    const stone = pieces.filter((p) => {
      const [a, c] = R.ns ? [p.z, p.x] : [p.x, p.z];
      return a >= 70 && a < 73 && c > R.mid[Math.floor(a) + 2]!;
    });
    expect(of(stone, 'bank-grass', 'bank-turf', 'loosestrife', 'meadowsweet', 'turf-lip')).toHaveLength(0);
  });
});

describe('the waterline', () => {
  it('is found between a bank tile and the water beside it, and not away from the water', () => {
    const m = meadow();
    dig(m, 22, 0, 25, N - 1, Water.river);
    const tiles = new SurfaceTiles(m);
    const t = waterline(tiles, 21.5, 20.5, 1, 0);
    expect(t).not.toBeNull();
    // The bank runs on over the river's own tile, but never far.
    expect(t!).toBeGreaterThan(0.4);
    expect(t!).toBeLessThanOrEqual(1.5);
    // The ground there is at the water's surface, give or take the step.
    expect(Math.abs(surfaceY(tiles, 21.5 + t!, 20.5) - WATER_Y)).toBeLessThan(0.04);
    expect(waterline(tiles, 21.5, 20.5, -1, 0)).toBeNull();
    expect(waterline(tiles, 10.5, 20.5, 1, 0)).toBeNull();
  });
});

describe('a pond', () => {
  it('has a reed bed on one side, lilies on it and grass round it, and no shingle', () => {
    const m = meadow();
    dig(m, 20, 20, 25, 24, Water.pond);
    const pieces = all(m);
    expect(of(pieces, 'shingle')).toHaveLength(0);
    expect(of(pieces, 'lily').length).toBeGreaterThan(3);
    expect(of(pieces, 'bank-grass').length).toBeGreaterThan(20);
    const reeds = of(pieces, 'reed', 'reedmace');
    expect(reeds.length).toBeGreaterThan(8);
    // Each stands nearest the one side the pond keeps its bed on.
    const sides = new Map<string, number>();
    for (const p of reeds) {
      const d: [string, number][] = [
        ['w', p.x - 20],
        ['e', 26 - p.x],
        ['n', p.z - 20],
        ['s', 25 - p.z],
      ];
      const side = d.sort((a, b) => a[1] - b[1])[0]![0];
      sides.set(side, (sides.get(side) ?? 0) + 1);
    }
    expect(Math.max(...sides.values()) / reeds.length).toBeGreaterThan(0.85);
  });

  it('leaves nothing behind once it is filled in', () => {
    const m = meadow();
    dig(m, 22, 22, 25, 25, Water.pond);
    expect(all(m).length).toBeGreaterThan(20);
    dig(m, 22, 22, 25, 25, Water.none);
    expect(all(m)).toHaveLength(0);
  });
});

describe('a wading bird', () => {
  it('has a stone to stand on or the bed under its feet, never the deep', () => {
    const m = valley('willow-3');
    const R = riverOf(m)!;
    let stones = 0;
    for (let a = 12; a < N - 12; a += 5)
      for (const side of [0, 1] as const) {
        const c = side === 0 ? R.lo[a]! : R.hi[a]!;
        const [x, z] = R.ns ? [c, a] : [a, c];
        const toward = side === 0 ? -1 : 1;
        const [px, pz] = wadingSpot(m, x, z, R.ns ? toward : 0, R.ns ? 0 : toward);
        const feet = wadeY(m, px, pz);
        const bed = surfaceY(new SurfaceTiles(m), px, pz);
        if (feet > WATER_Y + 0.02) stones++;
        else expect(feet - bed, `${px},${pz}`).toBeLessThan(0.09);
        expect(Math.hypot(px - x - 0.5, pz - z - 0.5)).toBeLessThan(2.3);
      }
    // It has its favorites.
    expect(stones).toBeGreaterThan(5);
  });
});

describe('a duck', () => {
  it('has room to paddle on most of the river, none of it over a shoal, an island or a stone', () => {
    const m = valley('willow-3');
    const R = riverOf(m)!;
    const tiles = new SurfaceTiles(m);
    let wet = 0;
    let roomy = 0;
    for (let a = 4; a < N - 4; a += 3)
      for (let c = R.lo[a]!; c <= R.hi[a]!; c++) {
        wet++;
        const [x, z] = R.ns ? [c, a] : [a, c];
        const room = swimRoom(tiles, x, z);
        if (!room) continue;
        roomy++;
        // Round its loop, as the shader swims it (layers/critters.ts).
        for (let k = 0; k < 40; k++) {
          const px = room.x + Math.sin(k * 0.7) * room.rx;
          const pz = room.z + Math.cos(k * 0.56) * room.rz;
          expect(surfaceY(tiles, px, pz), `${px},${pz}`).toBeLessThan(WATER_Y - 0.02);
          for (const s of R.stones) expect(Math.hypot(s.x - px, s.z - pz)).toBeGreaterThan(s.r);
        }
      }
    expect(roomy / wet).toBeGreaterThan(0.35);
  });

  it('has a pond to itself, and keeps out from under a road', () => {
    const m = meadow();
    dig(m, 20, 20, 23, 23, Water.pond);
    const room = swimRoom(new SurfaceTiles(m), 21, 21)!;
    expect(room.rx).toBeGreaterThan(0.9);
    expect(room.rz).toBeGreaterThan(0.9);
    m.layers.road[at(21, 21)] = 1;
    expect(swimRoom(new SurfaceTiles(m), 21, 21)).toBeNull();
  });
});
