// @vitest-environment happy-dom
// Where the field boundaries stand (what remains of them), from the map alone: never on water, roads, buildings,
// tended fields or the band round the village, and gone where the players build.
import { CHUNK_SIZE, MAP_SIZE, Terrain, Water } from '@qoti/sim';
import { BufferGeometry, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { ScatterField, type ScatterChunk, type ScatterKind } from '../scatter';
import { SurfaceTiles } from '../surface';
import {
  buildCountrysideChunk,
  builtKinds,
  CLEAR_HOME,
  CLEAR_ROAD,
  CLEAR_START,
  COUNTRYSIDE_ROOM,
  grownPlants,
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

interface Fields {
  built: ScatterField;
  grown: ScatterField;
}

/** The layer's two fields with nothing to draw them: only their kinds matter here. */
function fields(): Fields {
  const env = createWorldEnv(new PerspectiveCamera());
  const make = (kinds: ScatterKind[]): ScatterField =>
    new ScatterField(new Scene(), new MeshBasicMaterial(), kinds, env);
  const none = new BufferGeometry();
  return {
    built: make(builtKinds().kinds),
    grown: make(grownPlants().map((p) => ({ id: p.id, high: none, shadows: true }))),
  };
}

interface Placed {
  kit: string;
  x: number;
  z: number;
}

function placed(f: Fields, chunk: { built: ScatterChunk; grown: ScatterChunk }): Placed[] {
  const out: Placed[] = [];
  for (const which of ['built', 'grown'] as const)
    f[which].kinds.forEach((k, i) => {
      const m = chunk[which].matrices[i]!;
      for (let o = 0; o < m.length; o += 16)
        out.push({ kit: k.id.split(':')[0]!, x: m[o + 12]!, z: m[o + 14]! });
    });
  return out;
}

function everything(m: Mirror, f: Fields): Placed[] {
  const tiles = new SurfaceTiles(m);
  const out: Placed[] = [];
  for (let cz = 0; cz < CHUNKS; cz++)
    for (let cx = 0; cx < CHUNKS; cx++)
      out.push(...placed(f, buildCountrysideChunk(f.built, f.grown, tiles, m, cx, cz, new Set())));
  return out;
}

describe('the field boundaries', () => {
  it('stand on open grass only: off water, trees, roads, buildings and tended fields', () => {
    const m = valley();
    const L = m.layers;
    const all = everything(m, fields());
    const count = (kit: string): number => all.filter((p) => p.kit === kit).length;
    expect(count('laid-hedge')).toBeGreaterThan(30);
    // A gate is a find, not a feature: a few in the whole country, hanging open in a gap.
    expect(count('field-gate')).toBeGreaterThan(0);
    expect(count('field-gate')).toBeLessThan(count('laid-hedge') * 0.08);
    // Trees stand in the hedges, and what is left of the orchards out in the grass.
    expect(count('hawthorn')).toBeGreaterThan(0);
    expect(count('old-apple')).toBeGreaterThan(5);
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
    const all = everything(m, fields());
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
    const a = everything(valley(), fields());
    const b = everything(valley(), fields());
    expect(b).toEqual(a);
  });

  it('gives way when the players build: a house or a road clears the lines round it', () => {
    const m = valley();
    const f = fields();
    const before = everything(m, f);
    // The busiest spot of open land far from everything: build there.
    const far = before.filter((p) => p.x > 30 && p.x < 88 && p.z > 34 && p.z < 90);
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
      buildCountrysideChunk(
        f.built,
        f.grown,
        tiles,
        m,
        Math.floor(bx / CHUNK_SIZE),
        Math.floor(bz / CHUNK_SIZE),
        new Set(),
      ),
    );
    for (const p of after)
      expect(Math.hypot(p.x - (bx + 2.5), p.z - (bz + 0.5))).toBeGreaterThan(CLEAR_HOME - 1);
    // Decor keeps its own tiles clear too.
    expect(pieceAllowed(valley(), bx, bz, new Set([at(bx, bz)]))).toBe(false);
  });

  it('grows only what its pools have room for', () => {
    for (const p of grownPlants())
      for (const lod of ['high', 'low'] as const) {
        const n = p.make(lod).getAttribute('position').count;
        expect(n, `${p.id} ${lod}`).toBeLessThanOrEqual(COUNTRYSIDE_ROOM[lod]);
      }
  });
});
