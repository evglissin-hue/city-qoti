// @vitest-environment happy-dom
// The banks' rhythm (reed beds on the insides of bends and on one side of a pond, shingle on
// the outsides, grass down to the water everywhere else) and the pond's soft edge.
import { MAP_SIZE, Terrain, Water } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../state/mirror';
import {
  bankKind,
  bendAt,
  CLUMP_MAX,
  CLUMP_MIN,
  duckweedAt,
  pondBox,
  reedBed,
  reedClump,
  shingleAt,
} from './banks';
import { GroundTextures, SHINGLE_BIT } from './ground';
import { surfaceY, SurfaceTiles, WATER_Y } from './surface';

const N = MAP_SIZE;
const at = (x: number, z: number): number => z * N + x;

function grass(): Mirror {
  const m = new Mirror();
  for (let i = 0; i < N * N; i++) m.layers.terrain[i] = Terrain.grass;
  return m;
}

function dig(m: Mirror, x: number, z: number, kind: number): void {
  m.layers.water[at(x, z)] = kind;
  m.layers.terrain[at(x, z)] = Terrain.water;
}

/** A river ring round (64, 64): water from radius 7 to 11, land inside (the bend's inside) and out. */
function ringRiver(): Mirror {
  const m = grass();
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      const r = Math.hypot(x + 0.5 - 64, z + 0.5 - 64);
      if (r >= 7 && r < 11) dig(m, x, z, Water.river);
    }
  return m;
}

/** The ring's bank tiles: inner (land inside the ring) and outer. */
function ringBanks(m: Mirror): { inner: [number, number][]; outer: [number, number][] } {
  const inner: [number, number][] = [];
  const outer: [number, number][] = [];
  for (let z = 48; z < 80; z++)
    for (let x = 48; x < 80; x++) {
      if (bankKind(m.layers.water, x, z) !== 'river') continue;
      const r = Math.hypot(x + 0.5 - 64, z + 0.5 - 64);
      (r < 9 ? inner : outer).push([x, z]);
    }
  return { inner, outer };
}

/** A straight river four tiles wide, north to south. */
function straightRiver(): Mirror {
  const m = grass();
  for (let z = 0; z < N; z++) for (let x = 22; x < 26; x++) dig(m, x, z, Water.river);
  return m;
}

/** Ponds of a few shapes across the map, each with its own bank: [x0, z0, w, h]. */
const PONDS: readonly (readonly [number, number, number, number])[] = [
  [20, 20, 5, 4],
  [60, 30, 1, 5],
  [100, 40, 6, 6],
  [30, 90, 4, 2],
  [80, 100, 3, 3],
  [140, 140, 5, 5],
];

function pondValley(): Mirror {
  const m = grass();
  for (const [x0, z0, w, h] of PONDS)
    for (let z = z0; z < z0 + h; z++) for (let x = x0; x < x0 + w; x++) dig(m, x, z, Water.pond);
  return m;
}

describe('a bend', () => {
  it('reads its inside and outside from the map', () => {
    const m = ringRiver();
    const { inner, outer } = ringBanks(m);
    const mean = (tiles: [number, number][]): number =>
      tiles.reduce((s, [x, z]) => s + bendAt(m.layers.water, x, z), 0) / tiles.length;
    expect(mean(inner)).toBeGreaterThan(0);
    expect(mean(outer)).toBeLessThan(0);
    // A straight bank is neither.
    const s = straightRiver();
    for (let z = 10; z < 40; z++) expect(Math.abs(bendAt(s.layers.water, 21, z))).toBeLessThan(0.04);
  });

  it('gathers reed beds on the inside and lays shingle only on the outside', () => {
    const m = ringRiver();
    const W = m.layers.water;
    const { inner, outer } = ringBanks(m);
    const beds = (tiles: [number, number][]): number => tiles.filter(([x, z]) => reedBed(W, x, z)).length;
    expect(beds(inner) / inner.length).toBeGreaterThan(0.4);
    expect(beds(outer) / outer.length).toBeLessThan((beds(inner) / inner.length) * 0.7);
    // (A notch in the inside's staircase of tiles can read as a little outside of its own.)
    const shingle = (tiles: [number, number][]): number =>
      tiles.filter(([x, z]) => shingleAt(W, x, z)).length;
    console.log(
      `ring: beds ${beds(inner)}/${inner.length} in, ${beds(outer)}/${outer.length} out; shingle ${shingle(inner)} in, ${shingle(outer)} out`,
    );
    expect(shingle(outer) / outer.length).toBeGreaterThan(0.1);
    expect(shingle(inner) / inner.length).toBeLessThan((shingle(outer) / outer.length) * 0.2);
    // Never a bed and shingle on one tile.
    for (const [x, z] of outer) expect(reedBed(W, x, z) && shingleAt(W, x, z)).toBe(false);
  });
});

describe('a straight river on the slant', () => {
  it('is no bend: scarcely any shingle on either bank', () => {
    const m = grass();
    for (let z = 0; z < N; z++) for (let x = z; x < z + 4 && x < N; x++) dig(m, x, z, Water.river);
    const W = m.layers.water;
    let banks = 0;
    let shingle = 0;
    for (let z = 20; z < 120; z++)
      for (let x = z - 3; x < z + 7; x++) {
        if (bankKind(W, x, z) !== 'river') continue;
        banks++;
        if (shingleAt(W, x, z)) shingle++;
      }
    console.log(`slant: shingle ${shingle}/${banks}`);
    expect(shingle / banks).toBeLessThan(0.1);
  });
});

describe('reed beds', () => {
  it('come in clumps of five to twelve, with bare bank between', () => {
    const m = straightRiver();
    const W = m.layers.water;
    let beds = 0;
    let bareRuns = 0;
    let run = 0;
    for (let z = 0; z < N; z++) {
      const n = reedClump(W, 21, z);
      if (n > 0) {
        beds++;
        expect(n).toBeGreaterThanOrEqual(CLUMP_MIN);
        expect(n).toBeLessThanOrEqual(CLUMP_MAX);
        if (run >= 3) bareRuns++;
        run = 0;
      } else run++;
    }
    // Beds on a share of a straight bank, not all of it, and stretches of three or more bare tiles.
    expect(beds).toBeGreaterThan(N * 0.08);
    expect(beds).toBeLessThan(N * 0.7);
    expect(bareRuns).toBeGreaterThan(3);
  });

  it('keep to one side of a pond, and every pond has one', () => {
    const m = pondValley();
    const W = m.layers.water;
    for (const [x0, z0, w, h] of PONDS) {
      const sides = new Set<string>();
      let beds = 0;
      for (let z = z0 - 1; z <= z0 + h; z++)
        for (let x = x0 - 1; x <= x0 + w; x++) {
          if (!reedBed(W, x, z)) continue;
          beds++;
          sides.add(x < x0 ? 'w' : x >= x0 + w ? 'e' : z < z0 ? 'n' : 's');
        }
      expect(beds, `pond at ${x0},${z0}`).toBeGreaterThan(0);
      expect(sides.size, `pond at ${x0},${z0}`).toBe(1);
    }
  });
});

describe('a pond', () => {
  it('has no shingle and no sand ring, even where its bank was sand', () => {
    const m = pondValley();
    const L = m.layers;
    // The sim lays sand round water; the bank is grass to the edge all the same.
    for (const [x0, z0, w, h] of PONDS)
      for (let z = z0 - 1; z <= z0 + h; z++)
        for (let x = x0 - 1; x <= x0 + w; x++) if (!L.water[at(x, z)]) L.terrain[at(x, z)] = Terrain.sand;
    const g = new GroundTextures(m);
    const bytes = g.data.image.data as Uint8Array;
    for (const [x0, z0, w, h] of PONDS)
      for (let z = z0 - 2; z <= z0 + h + 1; z++)
        for (let x = x0 - 2; x <= x0 + w + 1; x++) {
          expect(shingleAt(L.water, x, z)).toBe(false);
          const o = at(x, z) * 4;
          expect(bytes[o + 3]! & SHINGLE_BIT).toBe(0);
          expect(bytes[o + 1]).not.toBe(Terrain.sand);
        }
  });

  it('one tile wide still holds water below the surface', () => {
    const m = pondValley();
    const tiles = new SurfaceTiles(m);
    // The 1 x 5 pond at (60, 30): its middle line sits below the water.
    for (let z = 31; z < 34; z++) expect(surfaceY(tiles, 60.5, z + 0.5)).toBeLessThan(WATER_Y - 0.05);
  });

  it('dug beside higher ground slopes up to it, with no cliff face', () => {
    const m = pondValley();
    const L = m.layers;
    // Ground two levels up right beside the 6 x 6 pond's east side.
    for (let z = 36; z < 50; z++) for (let x = 106; x < 112; x++) L.height[at(x, z)] = 2;
    const tiles = new SurfaceTiles(m);
    let steepest = 0;
    let prev = surfaceY(tiles, 103.5, 43.5);
    for (let s = 1; s <= 80; s++) {
      const y = surfaceY(tiles, 103.5 + s * 0.05, 43.5);
      steepest = Math.max(steepest, Math.abs(y - prev));
      prev = y;
    }
    // A cliff would jump most of a level within one short step.
    expect(steepest).toBeLessThan(0.15);
  });
});

describe("a pond's duckweed", () => {
  it('closes over one end of a pond, the same one from every tile of it, and leaves the other open', () => {
    const water = new Uint8Array(MAP_SIZE * MAP_SIZE);
    const tiles: [number, number][] = [];
    for (let z = 40; z < 44; z++) for (let x = 60; x < 67; x++) if (x + z > 100) tiles.push([x, z]);
    for (const [x, z] of tiles) water[z * MAP_SIZE + x] = Water.pond;
    const box = pondBox(water, ...tiles[0]!)!;
    expect(box).toMatchObject({ x0: 60, z0: 40, x1: 66, z1: 43 });
    for (const [x, z] of tiles) expect(pondBox(water, x, z)).toEqual(box);
    expect(pondBox(water, 20, 20)).toBeNull();
    // Longer than it is wide: the weed lies at its left or its right.
    expect(box.end).toBeLessThan(2);
    const at = (x: number): number => duckweedAt(box, x, 42);
    const [near, far] = box.end === 0 ? [60.4, 66.4] : [66.4, 60.4];
    expect(at(near)).toBeGreaterThan(0.8);
    expect(at(far)).toBe(0);
  });
});
