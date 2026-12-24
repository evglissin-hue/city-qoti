// The river after it has moved (the valley's turn): it keeps every promise it made where it was
// (./river.test.ts), it is itself again a few rows either way, and a reader whose map changes under it is
// given the new one without being asked to forget the old.
import { createTickCtx, createValley, defaultSettings, MAP_SIZE, type WorldState } from '@qoti/sim';
import { wildTurnById } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { groundFor, moveOf } from '../../../../packages/sim/src/systems/wilds/foretell';
import { readLand } from '../../../../packages/sim/src/systems/wilds/land';
import { makeMove } from '../../../../packages/sim/src/systems/wilds/night';
import { levelY } from './coords';
import { LIE_MOST } from './lie';
import { DRY, riverOf, type River, type RiverReader } from './river';
import { surfaceY, SurfaceTiles, WATER_Y, type SurfaceReader } from './surface';

const N = MAP_SIZE;
/** The moves that move the river. */
const MOVES = ['bank', 'island'] as const;
const SEEDS = ['storybook-1', 'willow-3', 'hazel', 'riverside'] as const;

function readerOf(w: WorldState): SurfaceReader & RiverReader {
  const m = w.map;
  const at = (x: number, z: number) => z * N + x;
  return {
    height: (x, z) => m.height[at(x, z)]!,
    water: (x, z) => (x < 0 || z < 0 || x >= N || z >= N ? 0 : m.water[at(x, z)]!),
    occupant: (x, z) => m.occupant[at(x, z)]!,
    get riverBed() {
      return w.wilds.bed;
    },
    get layerRevision() {
      return w.networkVersion;
    },
  };
}

interface Moved {
  label: string;
  world: WorldState;
  reader: SurfaceReader & RiverReader;
  before: River;
  tiles: number[];
}

const moved: Moved[] = [];
for (const seed of SEEDS)
  for (const id of MOVES) {
    const settings = { ...defaultSettings(), mode: 'standard' as const };
    const world = createValley(seed, seed === 'riverside' ? { ...settings, lean: 'river' } : settings);
    const reader = readerOf(world);
    const before = riverOf(reader)!;
    const def = wildTurnById.get(id)!;
    const g = groundFor(readLand(world), def, 0, []);
    if (!g) continue;
    const move = moveOf(world, def, g, 13, 21);
    world.wilds.moves = [move];
    makeMove(world, createTickCtx(world), move);
    moved.push({ label: `${seed} ${id}`, world, reader, before, tiles: move.tiles });
  }

const rowsOf = (R: River, tiles: readonly number[]): [number, number] => {
  const a = tiles.map((t) => (R.ns ? Math.floor(t / N) : t % N));
  return [Math.min(...a), Math.max(...a)];
};

describe('a river that has moved', () => {
  it('was moved in enough valleys to say so', () => {
    expect(moved.length).toBeGreaterThanOrEqual(MOVES.length * 3);
  });

  it('is found again by a reader whose map changed, and only then', () => {
    for (const v of moved) {
      const now = riverOf(v.reader)!;
      expect(now, v.label).not.toBeNull();
      expect(now, v.label).not.toBe(v.before);
      v.world.networkVersion++;
      expect(riverOf(v.reader), v.label).toBe(now);
    }
  });

  it('is exactly the river it was a dozen rows away', () => {
    for (const v of moved) {
      const now = riverOf(v.reader)!;
      const [from, to] = rowsOf(now, v.tiles);
      for (let i = 0; i < now.mid.length; i++) {
        const row = i - 2;
        if (row >= from - 12 && row <= to + 12) continue;
        for (const k of ['mid', 'along', 'bend', 'deepAt', 'depth', 'riffle', 'pool'] as const)
          expect(now[k][i], `${v.label} ${k} ${row}`).toBeCloseTo(v.before[k][i]!, 5);
        for (const b of [0, 1] as const)
          for (const k of ['edge', 'top', 'cut', 'shoal', 'reed'] as const)
            expect(now[k][b][i], `${v.label} ${k} ${b} ${row}`).toBeCloseTo(v.before[k][b][i]!, 5);
      }
      const far = (s: { x: number; z: number }) => {
        const a = now.ns ? s.z : s.x;
        return a < from - 13 || a > to + 14;
      };
      const stones = now.stones.filter(far).map((s) => [s.x, s.z, s.r]);
      expect(stones.length, v.label).toBeGreaterThan(20);
      const had = v.before.stones.filter(far).map((s) => [s.x, s.z, s.r]);
      expect(stones.length).toBe(had.length);
      stones.forEach((s, k) => s.forEach((n, j) => expect(n, v.label).toBeCloseTo(had[k]![j]!, 4)));
    }
  });

  it('keeps its promises on the new banks: dry and level where a tile is land, water where it is water', () => {
    for (const v of moved) {
      const t = new SurfaceTiles(v.reader);
      const [x0, z0, x1, z1] = v.tiles.reduce(
        (r, i) => [
          Math.min(r[0]!, (i % N) - 6),
          Math.min(r[1]!, Math.floor(i / N) - 6),
          Math.max(r[2]!, (i % N) + 6),
          Math.max(r[3]!, Math.floor(i / N) + 6),
        ],
        [N, N, 0, 0],
      ) as [number, number, number, number];
      t.cache(x0, z0, x1, z1);
      let wet = 0;
      for (let z = z0 + 2; z <= z1 - 2; z++)
        for (let x = x0 + 2; x <= x1 - 2; x++) {
          const land = v.reader.water(x, z) === 0;
          if (land) {
            const y = surfaceY(t, x + 0.5, z + 0.5);
            // A bank is exactly at its level; ground farther back lies as it likes, a hand up or down.
            const bank = [-1, 0, 1].some((dz) => [-1, 0, 1].some((dx) => v.reader.water(x + dx, z + dz) > 0));
            const most = bank ? 1e-5 : LIE_MOST;
            expect(Math.abs(y - levelY(v.reader.height(x, z))), `${v.label} ${x},${z}`).toBeLessThan(most);
            for (let k = 0; k < 16; k++) {
              const a = (k / 16) * Math.PI * 2;
              const p = surfaceY(t, x + 0.5 + Math.cos(a) * DRY * 0.98, z + 0.5 + Math.sin(a) * DRY * 0.98);
              expect(p - WATER_Y, `${v.label} dry at ${x},${z}`).toBeGreaterThan(0.005);
            }
          } else {
            let deepest = 0;
            for (let k = 0; k < 25; k++) {
              const px = x + 0.1 + (k % 5) * 0.2;
              const pz = z + 0.1 + Math.floor(k / 5) * 0.2;
              deepest = Math.max(deepest, WATER_Y - surfaceY(t, px, pz));
            }
            if (deepest > 0.02) wet++;
          }
        }
      const water = v.tiles.filter((i) => v.world.map.water[i]).length;
      expect(wet, v.label).toBeGreaterThan(water);
    }
  });
});
