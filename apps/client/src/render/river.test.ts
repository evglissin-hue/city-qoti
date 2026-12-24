// The river's shape: a pure function of the map, and its three promises on whole generated valleys
// (nothing on a bank tile stands in the water, a tile's middle is at its level, where water shows the
// tile is water), with what stands on a bank keeping the water off.
import { createValley, defaultSettings, MAP_SIZE, TILE_FP, Water, type WorldState } from '@qoti/sim';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { levelY } from './coords';
import { pickTileFromRay } from './picking';
import { DRY, forgetRiver, onCourse, riverOf, riverPoint, riverPointOf, type River } from './river';
import { surfaceY, SurfaceTiles, WATER_Y, type SurfaceReader } from './surface';

const N = MAP_SIZE;
const SEEDS = ['storybook-1', 'willow-3', 'hazel', 'riverside'] as const;

interface Valley {
  seed: string;
  world: WorldState;
  reader: SurfaceReader;
  river: River;
  tiles: SurfaceTiles;
}

function readerOf(w: WorldState): SurfaceReader {
  const m = w.map;
  const i = (x: number, z: number) => z * N + x;
  return {
    height: (x, z) => m.height[i(x, z)]!,
    water: (x, z) => m.water[i(x, z)]!,
    occupant: (x, z) => m.occupant[i(x, z)]!,
  };
}

const valleys: Valley[] = SEEDS.map((seed) => {
  const settings = { ...defaultSettings(), mode: 'standard' as const };
  // One valley with the wide river (its lean), the others with the plain one.
  const world = createValley(seed, seed === 'riverside' ? { ...settings, lean: 'river' } : settings);
  const reader = readerOf(world);
  const river = riverOf(reader)!;
  const tiles = new SurfaceTiles(reader);
  tiles.cache(0, 0, N - 1, N - 1);
  return { seed, world, reader, river, tiles };
});

/** Every land tile with the river among its eight neighbors. */
function banks(v: Valley): [number, number][] {
  const out: [number, number][] = [];
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      if (v.reader.water(x, z)) continue;
      let wet = false;
      for (let k = 0; k < 9 && !wet; k++) {
        const nx = x - 1 + (k % 3);
        const nz = z - 1 + ((k / 3) | 0);
        wet = nx >= 0 && nz >= 0 && nx < N && nz < N && v.reader.water(nx, nz) > 0;
      }
      if (wet) out.push([x, z]);
    }
  return out;
}

describe('the river', () => {
  it('is found in every generated valley, three wide or six', () => {
    for (const v of valleys) {
      expect(v.river, v.seed).not.toBeNull();
      const w = v.river.hi[N / 2]! - v.river.lo[N / 2]! + 1;
      expect(w).toBe(v.seed === 'riverside' ? 6 : 3);
    }
  });

  it('is a pure function of the water tiles: the same from another copy of the map, whatever is built', () => {
    for (const v of valleys) {
      const water = v.world.map.water.slice();
      const again = riverOf({ water: (x, z) => water[z * N + x]! })!;
      expect(again).not.toBe(v.river);
      expect(again).toEqual(v.river);
    }
  });

  it('is forgotten with its map', () => {
    const v = valleys[0]!;
    const reader = { water: v.reader.water };
    const a = riverOf(reader);
    expect(riverOf(reader)).toBe(a);
    forgetRiver(reader);
    expect(riverOf(reader)).not.toBe(a);
  });

  it('has none on a map whose water is not one run a row, or too short to run', () => {
    expect(riverOf({ water: () => 0 })).toBeNull();
    expect(riverOf({ water: (x, z) => (x === 40 && z > 20 && z < 26 ? Water.river : 0) })).toBeNull();
    const ring = (x: number, z: number) => {
      const r = Math.hypot(x - 64, z - 64);
      return r >= 7 && r < 11 ? Water.river : 0;
    };
    expect(riverOf({ water: ring })).toBeNull();
    // A pond is not the river's, however long.
    expect(riverOf({ water: (x) => (x > 40 && x < 44 ? Water.pond : 0) })).toBeNull();
  });
});

describe('what the river promises', () => {
  it('keeps the ground dry within reach of every bank tile middle', () => {
    let least = 9;
    let looked = 0;
    for (const v of valleys)
      for (const [x, z] of banks(v)) {
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          for (const r of [DRY * 0.5, DRY * 0.98]) {
            const y = surfaceY(v.tiles, x + 0.5 + Math.cos(a) * r, z + 0.5 + Math.sin(a) * r);
            least = Math.min(least, y - WATER_Y);
            looked++;
          }
        }
      }
    console.info(`river: ${looked} points on banks, the lowest ${least.toFixed(3)} over the water`);
    expect(least).toBeGreaterThan(0.005);
  });

  it("puts every bank tile's middle exactly at its level (but at the rim, which is drawn lower)", () => {
    for (const v of valleys)
      for (const [x, z] of banks(v)) {
        if (Math.min(x, z, N - 1 - x, N - 1 - z) < 6) continue;
        const y = surfaceY(v.tiles, x + 0.5, z + 0.5);
        expect(Math.abs(y - levelY(v.reader.height(x, z))), `${v.seed} ${x},${z}`).toBeLessThan(1e-5);
      }
  });

  it('shows water only over water tiles, and leaves water in every one of its rows', () => {
    for (const v of valleys) {
      const R = v.river;
      for (let a = 0; a < N; a++) {
        let wet = 0;
        let deepest = 0;
        for (let c = R.lo[a]! - 1; c <= R.hi[a]! + 1.99; c += 0.1) {
          const x = R.ns ? c : a + 0.5;
          const z = R.ns ? a + 0.5 : c;
          if (x < 0 || z < 0 || x >= N || z >= N) continue;
          const d = WATER_Y - surfaceY(v.tiles, x, z);
          if (d <= 0) continue;
          wet += 0.1;
          deepest = Math.max(deepest, d);
          // (The waterline cuts the corner of a bank tile where the river steps: never deeper than a hand.)
          if (!v.reader.water(Math.floor(x), Math.floor(z)))
            expect(d, `${v.seed} ${x},${z}`).toBeLessThan(0.06);
        }
        expect(wet, `${v.seed} row ${a}`).toBeGreaterThan(0.9);
        expect(deepest, `${v.seed} row ${a}`).toBeGreaterThan(0.05);
      }
    }
  });

  it('picks a water tile where the pointer is on open water, from the default camera', () => {
    const v = valleys[0]!;
    const R = v.river;
    const dir = new Vector3();
    let asked = 0;
    for (let a = 10; a < N - 10; a += 3)
      for (const yaw of [0.4, 2.2, 4.1])
        for (let q = 0.1; q < 1; q += 0.2) {
          const c = R.edge[0][a + 2]! + (R.edge[1][a + 2]! - R.edge[0][a + 2]!) * q;
          const x = R.ns ? c : a + 0.5;
          const z = R.ns ? a + 0.5 : c;
          if (surfaceY(v.tiles, x, z) > WATER_Y - 0.03) continue;
          if (!v.reader.water(Math.floor(x), Math.floor(z))) continue;
          dir.set(Math.sin(yaw) * Math.cos(0.76), -Math.sin(0.76), Math.cos(yaw) * Math.cos(0.76));
          const from = new Vector3(x, WATER_Y, z).addScaledVector(dir, -30);
          const hit = pickTileFromRay(v.reader, from, dir)!;
          // Where the near bank stands before the water, the pointer is on the bank.
          const past = (hit.fx / TILE_FP - x) * dir.x + (hit.fz / TILE_FP - z) * dir.z;
          if (past < -0.01) continue;
          expect(v.reader.water(hit.x, hit.z), `${x.toFixed(2)},${z.toFixed(2)}`).toBeGreaterThan(0);
          asked++;
        }
    expect(asked).toBeGreaterThan(300);
  });

  it('never draws a bank as a cliff: a quarter tile never climbs more than three quarters of its rise', () => {
    for (const v of valleys)
      for (const [x, z] of banks(v)) {
        if (Math.min(x, z, N - 1 - x, N - 1 - z) < 6) continue;
        const y = surfaceY(v.tiles, x + 0.5, z + 0.5);
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          if (!onCourse(v.river, x + dx, z + dz)) continue;
          for (let k = 0; k < 10; k++) {
            const at = (s: number) => surfaceY(v.tiles, x + 0.5 + dx * s, z + 0.5 + dz * s);
            expect(at(k / 10) - at(k / 10 + 0.1)).toBeLessThan((y - WATER_Y) * 0.8 + 0.12);
          }
        }
      }
  });
});

describe('what stands on a bank keeps the water off', () => {
  const v = valleys[1]!;
  const R = v.river;
  const row = 80;
  /** The high bank's tile in a row. */
  const bank = (a: number): [number, number] => (R.ns ? [R.hi[a]! + 1, a] : [a, R.hi[a]! + 1]);

  it('a building: its whole tile stays level, and a quay round it', () => {
    const [bx, bz] = bank(row);
    const built: SurfaceReader = {
      ...v.reader,
      occupant: (x, z) => (x === bx && z === bz ? 7 : 0),
      padLevel: () => v.reader.height(bx, bz),
    };
    const t = new SurfaceTiles(built);
    const pad = levelY(v.reader.height(bx, bz));
    for (const u of [0.02, 0.5, 0.98])
      for (const w of [0.02, 0.5, 0.98]) expect(surfaceY(t, bx + u, bz + w)).toBeCloseTo(pad, 5);
    // The river still runs beside it.
    const mid = R.mid[row + 2]!;
    expect(surfaceY(t, R.ns ? mid : row + 0.5, R.ns ? row + 0.5 : mid)).toBeLessThan(WATER_Y);
  });

  it('a road: it runs level to the edge of its tile', () => {
    const [bx, bz] = bank(row);
    const road: SurfaceReader = { ...v.reader, road: (x, z) => (x === bx && z === bz ? 1 : 0) };
    const t = new SurfaceTiles(road);
    const y = levelY(v.reader.height(bx, bz));
    for (const s of [-0.3, 0, 0.3]) {
      const x = bx + 0.5 + (R.ns ? s : 0);
      const z = bz + 0.5 + (R.ns ? 0 : s);
      expect(Math.abs(surfaceY(t, x, z) - y)).toBeLessThan(0.05);
    }
  });

  it('decor: the ground under it is dry wherever on the bank tile it was set', () => {
    // A flower pot in each corner of every bank tile, as near the river as the rules allow.
    const r = 0.1;
    const pots: { def: string; fx: number; fz: number }[] = [];
    for (let a = 20; a < N - 20; a++) {
      const [bx, bz] = bank(a);
      for (const [u, w] of [
        [r, r],
        [1 - r, r],
        [r, 1 - r],
        [1 - r, 1 - r],
      ] as const)
        pots.push({
          def: 'flower-pot',
          fx: Math.round((bx + u) * TILE_FP),
          fz: Math.round((bz + w) * TILE_FP),
        });
    }
    const set: SurfaceReader = {
      ...v.reader,
      decorNear: (fx, fz, reach) =>
        pots.filter((p) => Math.abs(p.fx - fx) <= reach && Math.abs(p.fz - fz) <= reach),
    };
    const t = new SurfaceTiles(set);
    for (const p of pots.slice(0, 240))
      expect(surfaceY(t, p.fx / TILE_FP, p.fz / TILE_FP)).toBeGreaterThan(WATER_Y + 0.005);
  });
});

describe('the course', () => {
  it('runs downstream: every step along it is farther on, and the current points that way', () => {
    const p = riverPointOf();
    for (const v of valleys) {
      let last = -Infinity;
      for (let a = 1; a < N - 1; a++) {
        const c = v.river.mid[a + 2]!;
        riverPoint(v.river, v.river.ns ? c : a + 0.5, v.river.ns ? a + 0.5 : c, p);
        expect(p.s).toBeGreaterThan(last);
        last = p.s;
        expect(v.river.ns ? p.dz : p.dx).toBeGreaterThan(0.5);
        expect(p.dx * p.dx + p.dz * p.dz).toBeCloseTo(1, 5);
      }
    }
  });

  it('has bends, riffles with stones in them, pools and a shoal on the inside of a bend', () => {
    for (const v of valleys) {
      const R = v.river;
      let turns = 0;
      let riffles = 0;
      for (let i = 3; i < R.bend.length; i++) {
        if (R.bend[i]! * R.bend[i - 1]! < 0) turns++;
        if (R.riffle[i]! > 0.5 && R.riffle[i - 1]! <= 0.5) riffles++;
        // The deep line keeps to the outside of a bend, the shoal to the inside.
        const mid = (R.edge[0][i]! + R.edge[1][i]!) / 2;
        const island = R.eyots.some((e) => Math.abs(e.a - (i - 2)) < 6);
        if (R.bend[i]! > 0.6 && R.riffle[i]! < 0.1 && !island) {
          expect(R.deepAt[i]!).toBeGreaterThan(mid);
          expect(R.shoal[0][i]!).toBeGreaterThan(R.shoal[1][i]!);
        }
      }
      console.info(
        `${v.seed}: ${turns} bends, ${riffles} riffles, ${R.eyots.length} islands, ${R.stones.length} stones`,
      );
      // A riffle every ten to twenty tiles, a bend every six to sixteen.
      expect(turns).toBeGreaterThan(N / 18);
      expect(riffles).toBeGreaterThan(N / 24);
      expect(riffles).toBeLessThan(N / 8);
      expect(R.stones.length).toBeGreaterThan(20);
      expect(R.stones.length).toBeLessThan(260);
    }
  });
});
