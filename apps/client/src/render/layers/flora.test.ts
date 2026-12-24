import { HERB_GRID, HERB_SHAPES, HERBS } from '@qoti/art';
import { CHUNKS_PER_SIDE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Flora, herbIndex } from '../flora';
import { Haymaking } from '../haymaking';
import { hillMap } from '../hillFixture';
import { Sward } from '../sward';
import { SurfaceTiles } from '../surface';
import { buildFloraChunk, cellOf, floraLayer, PLANT_FLOATS, selectPlants } from './flora';

const m = hillMap();
const sward = new Sward(m);
const flora = new Flora(m, sward, new Haymaking(m, sward));
const tiles = new SurfaceTiles({
  height: (x, z) => (m.height as Uint8Array)[z * 192 + x]!,
  water: (x, z) => m.water[z * 192 + x]!,
  occupant: () => 0,
});

describe('the flora layer', () => {
  const chunk = 5 * CHUNKS_PER_SIDE + 4;
  const data = buildFloraChunk(flora, tiles, 4, 5, new Set());
  const chunks = new Map([[chunk, data]]);

  it('keeps a chunk of plants for the whole year, and shows those of the day', () => {
    expect(data.length % PLANT_FLOATS).toBe(0);
    const out = new Float32Array(data.length);
    const up = (day: number): string[] => {
      const n = selectPlants(chunks, 72, 88, 30, day, out);
      return Array.from({ length: n }, (_, i) => {
        // Each instance names a cell of the sheet that is there.
        const cell = out[i * 8 + 5]! * HERB_GRID[0] + out[i * 8 + 4]!;
        expect(cell).toBeLessThan(HERBS.length * HERB_SHAPES);
        expect(out[i * 8 + 3]).toBeGreaterThan(0);
        return HERBS[Math.floor(cell / HERB_SHAPES)]!.id;
      });
    };
    const [june, january] = [up(7.5), up(20.5)];
    expect(june.length).toBeGreaterThan(40);
    expect(january.length).toBeLessThan(june.length);
    expect(january.every((id) => ['rush', 'skeleton', 'tussock', 'heather'].includes(id))).toBe(true);
  });

  it('takes only what is near, and says when it has no room', () => {
    const out = new Float32Array(data.length);
    const all = selectPlants(chunks, 72, 88, 30, 7.5, out);
    const [x, z] = [out[0]!, out[2]!];
    const near = selectPlants(chunks, x, z, 3, 7.5, out);
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(all / 2);
    for (let i = 0; i < near; i++)
      expect(Math.hypot(out[i * 8]! - x, out[i * 8 + 2]! - z)).toBeLessThanOrEqual(3);
    expect(selectPlants(chunks, 72, 88, 30, 7.5, new Float32Array(16))).toBe(-1);
  });

  it('grows nothing round decor', () => {
    const clear = new Set<number>();
    for (let z = 80; z < 96; z++) for (let x = 64; x < 80; x++) clear.add(z * 192 + x);
    expect(buildFloraChunk(flora, tiles, 4, 5, clear)).toHaveLength(0);
  });

  it('draws heather brown but for its weeks, and a thistle gone over to down by autumn', () => {
    const [heather, thistle] = [herbIndex('heather'), herbIndex('thistle')];
    expect(cellOf(heather, 0, 7.5)).toBe(heather * HERB_SHAPES + 2);
    expect(cellOf(heather, 0, 11)).toBe(heather * HERB_SHAPES);
    expect(cellOf(thistle, 2, 10)).toBeLessThan(thistle * HERB_SHAPES + 2);
    expect(cellOf(thistle, 0, 13)).toBe(thistle * HERB_SHAPES + 2);
  });

  it('is a still layer that casts no shadow', () => {
    const layer = floraLayer();
    expect(layer.motion).toBe('static');
    expect(layer.shadowless).toBe(true);
  });
});
