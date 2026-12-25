import { HERB_GRID, HERB_SHAPES, HERBS, kitById, plantingOf, type Sown } from '@qoti/art';
import { CHUNKS_PER_SIDE } from '@qoti/sim';
import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { Flora, grown, herbIndex } from '../flora';
import { Haymaking } from '../haymaking';
import { hillMap } from '../hillFixture';
import { Sward } from '../sward';
import { chunkOf, PlantingBoard } from '../plantingBoard';
import { SurfaceTiles } from '../surface';
import {
  buildBedChunk,
  buildFloraChunk,
  cellOf,
  floraLayer,
  PLANT_FLOATS,
  selectPlants,
  sownCards,
} from './flora';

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
    expect(january.every((id) => ['rush', 'skeleton', 'tussock', 'heather', 'tuft'].includes(id))).toBe(true);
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

  it('draws lavender in flower for its weeks and a gray cushion for the rest of the year', () => {
    const lavender = herbIndex('lavender');
    expect(cellOf(lavender, 0, 8)).toBe(lavender * HERB_SHAPES);
    expect(cellOf(lavender, 1, 20)).toBe(lavender * HERB_SHAPES + 2);
    expect(grown('lavender', 20)).toBe(1);
  });

  it('is a still layer that casts no shadow', () => {
    const layer = floraLayer();
    expect(layer.motion).toBe('static');
    expect(layer.shadowless).toBe(true);
  });
});

describe('what people have sown', () => {
  const sown: Sown[] = [
    { herb: 'tulip', shape: 1, at: [0, 0.1, 0], seed: 3, size: 1 },
    { herb: 'hollyhock', shape: 0, at: [2, 0.1, 0], seed: 4, size: 0.5 },
    { herb: 'aster', shape: 2, at: [0.2, 0.1, 0], seed: 5, size: 1 },
  ];
  const board = new PlantingBoard();
  board.set('lot:7', { woody: [], sown }, new Matrix4().makeTranslation(47, 1, 40), 9);

  it('is drawn where its kit puts it, by the chunk it stands in, and keeps its place before a wall', () => {
    const here = buildBedChunk(board, chunkOf(47, 40));
    const there = buildBedChunk(board, chunkOf(49, 40));
    expect(here).toHaveLength(2 * PLANT_FLOATS);
    expect(there).toHaveLength(PLANT_FLOATS);
    expect([...there.slice(0, 3)].map((v) => Math.round(v * 100) / 100)).toEqual([49, 1.1, 40]);
    // (Half a grown hollyhock, give or take its own luck, and marked as somebody's.)
    expect(there[3]).toBeGreaterThan(0.72 * 0.5 * 0.9);
    expect(there[3]).toBeLessThan(0.72 * 0.5 * 1.1);
    expect(Math.abs(there[7]!)).toBe(3);
  });

  it('comes and goes with its months: tulips in spring, asters in the autumn, beside the meadow in one buffer', () => {
    const beds = new Map([[chunkOf(47, 40), buildBedChunk(board, chunkOf(47, 40))]]);
    const out = new Float32Array(64);
    const up = (day: number): string[] =>
      Array.from({ length: selectPlants(beds, 47, 40, 10, day, out) }, (_, i) => {
        const cell = out[i * 8 + 5]! * HERB_GRID[0] + out[i * 8 + 4]!;
        return HERBS[Math.floor(cell / HERB_SHAPES)]!.id;
      });
    expect(up(4)).toEqual(['tulip']);
    expect(up(14)).toEqual(['aster']);
    expect(up(9)).toEqual([]);
    // After what is in the buffer already.
    expect(selectPlants(beds, 47, 40, 10, 4, out, 5)).toBe(6);
    expect(out[5 * 8]).toBeCloseTo(47, 5);
    expect(selectPlants(beds, 47, 40, 10, 4, new Float32Array(8), 1)).toBe(-1);
  });

  it("stands in a piece's portrait too, and every flower a kit sows has a day it is up", () => {
    const cards = sownCards(sown, new Matrix4(), 4)!;
    expect(cards.instanceCount).toBe(1);
    expect(sownCards([], new Matrix4(), 4)).toBeNull();
    const days = Array.from({ length: 48 }, (_, i) => i / 2);
    for (const id of ['planter', 'flower-bed', 'hanging-basket', 'planter-wall', 'herb-planter'])
      for (let planting = 0; planting < 6; planting++)
        for (const p of plantingOf(kitById.get(id)!.build({ params: { planting } })).sown) {
          const herb = HERBS.find((h) => h.id === p.herb)!;
          expect(herb, `${id} sows ${p.herb}`).toBeDefined();
          expect(Math.max(...days.map((d) => grown(herb.id, d))), herb.id).toBe(1);
        }
  });
});
