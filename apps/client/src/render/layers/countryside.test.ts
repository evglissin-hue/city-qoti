// @vitest-environment happy-dom
// P6B: where the field boundaries stand, from the map alone: never on water, roads, buildings,
// tended fields or the band round the village, and gone where the players build.
import { CHUNK_SIZE, MAP_SIZE, Terrain, Water } from '@qoti/sim';
import { MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { ScatterField, type ScatterChunk } from '../scatter';
import { SurfaceTiles } from '../surface';
import { edgePieces, type EdgePiece } from '../patchwork';
import {
  anchored,
  buildCountrysideChunk,
  CLEAR_HOME,
  CLEAR_ROAD,
  CLEAR_START,
  countrysideKinds,
  pieceAllowed,
} from './countryside';

const at = (x: number, z: number): number => z * MAP_SIZE + x;
const CHUNKS = 6;

/** Open grass with a river, a wood, a tended field, a road and a house, the start in a corner. */
function valley(): Mirror {
  const m = new Mirror();
  const L = m.layers;
  for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) L.terrain[i] = Terrain.grass;
  for (let z = 0; z < MAP_SIZE; z++)
    for (let x = 22; x < 26; x++) {
      L.water[at(x, z)] = Water.river;
      L.terrain[at(x, z)] = Terrain.water;
    }
  for (let z = 40; z < 60; z++) for (let x = 40; x < 60; x++) L.tree[at(x, z)] = 1;
  for (let z = 70; z < 80; z++) for (let x = 40; x < 60; x++) L.terrain[at(x, z)] = Terrain.field;
  for (let x = 30; x < 90; x++) L.road[at(x, 30)] = 1;
  for (let z = 10; z < 13; z++) for (let x = 70; x < 73; x++) L.occupant[at(x, z)] = 7;
  m.meta.startArea = [4, 4, 12, 12];
  return m;
}

function field(): ScatterField {
  const env = createWorldEnv(new PerspectiveCamera());
  return new ScatterField(new Scene(), new MeshBasicMaterial(), countrysideKinds(1).kinds, env);
}

function placed(f: ScatterField, chunk: ScatterChunk): { kit: string; x: number; z: number }[] {
  const out: { kit: string; x: number; z: number }[] = [];
  f.kinds.forEach((k, i) => {
    const m = chunk.matrices[i]!;
    for (let o = 0; o < m.length; o += 16)
      out.push({ kit: k.id.split(':')[0]!, x: m[o + 12]!, z: m[o + 14]! });
  });
  return out;
}

function everything(m: Mirror, f: ScatterField): { kit: string; x: number; z: number }[] {
  const tiles = new SurfaceTiles(m);
  const out: { kit: string; x: number; z: number }[] = [];
  for (let cz = 0; cz < CHUNKS; cz++)
    for (let cx = 0; cx < CHUNKS; cx++)
      out.push(...placed(f, buildCountrysideChunk(f, tiles, m, cx, cz, new Set())));
  return out;
}

describe('the field boundaries', () => {
  it('stand on open grass only: off water, trees, roads, buildings and tended fields', () => {
    const m = valley();
    const L = m.layers;
    const all = everything(m, field());
    expect(all.filter((p) => p.kit === 'hedgerow').length).toBeGreaterThan(150);
    expect(all.some((p) => p.kit === 'field-gate')).toBe(true);
    for (const p of all) {
      const i = at(Math.floor(p.x), Math.floor(p.z));
      expect(L.water[i]).toBe(0);
      expect(L.tree[i]).toBe(0);
      expect(L.road[i]).toBe(0);
      expect(L.occupant[i]).toBe(0);
      expect(L.terrain[i]).toBe(Terrain.grass);
    }
  });

  it('keep the band round the start, every building and every road open', () => {
    const m = valley();
    const all = everything(m, field());
    for (const p of all) {
      const x = Math.floor(p.x);
      const z = Math.floor(p.z);
      // The start.
      expect(x < 4 - CLEAR_START || x > 12 + CLEAR_START || z < 4 - CLEAR_START || z > 12 + CLEAR_START).toBe(
        true,
      );
      // The house at (70..72, 10..12) and the road along z = 30.
      const dx = Math.max(70 - x, 0, x - 72);
      const dz = Math.max(10 - z, 0, z - 12);
      expect(Math.hypot(dx, dz)).toBeGreaterThan(CLEAR_HOME);
      if (x >= 30 && x < 90) expect(Math.abs(z - 30)).toBeGreaterThan(CLEAR_ROAD);
    }
  });

  it('is the same on both seats', () => {
    const a = everything(valley(), field());
    const b = everything(valley(), field());
    expect(b).toEqual(a);
  });

  it('gives way when the players build: a house or a road clears the lines round it', () => {
    const m = valley();
    const f = field();
    const before = everything(m, f);
    // The busiest spot of open land far from everything: build there.
    const far = before.filter((p) => p.x > 30 && p.z > 34 && p.z < 38);
    expect(far.length).toBeGreaterThan(0);
    const spot = far[0]!;
    const bx = Math.floor(spot.x);
    const bz = Math.floor(spot.z);
    expect(pieceAllowed(m, bx, bz, new Set())).toBe(true);
    m.layers.occupant[at(bx + 2, bz)] = 9;
    expect(pieceAllowed(m, bx, bz, new Set())).toBe(false);
    const tiles = new SurfaceTiles(m);
    const after = placed(
      f,
      buildCountrysideChunk(f, tiles, m, Math.floor(bx / CHUNK_SIZE), Math.floor(bz / CHUNK_SIZE), new Set()),
    );
    for (const p of after)
      expect(Math.hypot(p.x - (bx + 2.5), p.z - (bz + 0.5))).toBeGreaterThan(CLEAR_HOME - 1);
    // Decor keeps its own tiles clear too.
    expect(pieceAllowed(valley(), bx, bz, new Set([at(bx, bz)]))).toBe(false);
  });

  it('never leaves a run alone in the grass: cut at both ends, the stretch between goes too', () => {
    const m = valley();
    const none = new Set<number>();
    // The longest run of one line on open land.
    const runs = new Map<string, EdgePiece[]>();
    for (let z = 34; z < 96; z++)
      for (let x = 30; x < 96; x++)
        if (pieceAllowed(m, x, z, none))
          for (const p of edgePieces(x, z)) {
            const key = `${p.lo}:${p.hi}`;
            runs.set(key, [...(runs.get(key) ?? []), { ...p }]);
          }
    const run = [...runs.values()].sort((a, b) => b.length - a.length)[0]!.sort((a, b) => a.k - b.k);
    expect(run.length).toBeGreaterThan(14);
    const mid = run[Math.floor(run.length / 2)]!;
    expect(anchored(m, mid, none)).toBe(true);
    // A house on the line near each end: the middle is now a stroke between two open bands.
    for (const p of [run[3]!, run[run.length - 4]!])
      m.layers.occupant[at(Math.floor(p.x), Math.floor(p.z))] = 9;
    expect(pieceAllowed(m, Math.floor(mid.x), Math.floor(mid.z), none) && anchored(m, mid, none)).toBe(false);
  });
});
