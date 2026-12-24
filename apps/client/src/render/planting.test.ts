// How the client draws what people plant: every kind has a kit and room in its pool, a place always grows the
// same tree, a ghost and a portrait have the plants on them.
import { kits, plantingOf } from '@qoti/art';
import { content } from '@qoti/content';
import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { decorGeometry } from './kitGeometry';
import {
  ghostPlants,
  PLANT_POOLS,
  poolPlants,
  portraitDay,
  portraitPlants,
  shapeOf,
  sownBounds,
} from './planting';
import { chunkOf, PlantingBoard } from './plantingBoard';

const planted = (id: string, seed = 5) => ({
  id,
  at: [0, 0, 0] as [number, number, number],
  yaw: 0,
  size: 1,
  seed,
});

describe('the plants the client knows', () => {
  it('fit the rows of their pool at both levels', () => {
    for (const pool of PLANT_POOLS)
      for (const p of poolPlants(pool)) {
        expect(p.make('high').getAttribute('position').count, p.id).toBeLessThanOrEqual(pool.room.high);
        expect(p.make('low').getAttribute('position').count, p.id).toBeLessThanOrEqual(pool.room.low!);
      }
  });

  it('are every plant a kit has in it', () => {
    const known = new Set(PLANT_POOLS.flatMap((p) => p.kinds.map((k) => k.id)));
    for (const kit of kits) {
      if (kit.kind !== 'decor') continue;
      for (const p of plantingOf(kit.build({})).woody) expect(known, `${kit.id}: ${p.id}`).toContain(p.id);
    }
  });

  it('grow in shares that add up, and the same at the same place', () => {
    for (const pool of PLANT_POOLS)
      for (const k of pool.kinds) {
        if (!k.share) continue;
        expect(k.share.length).toBe(k.shapes);
        expect(k.share.reduce((a, b) => a + b, 0)).toBe(100);
      }
    const count = new Array<number>(6).fill(0);
    for (let seed = 0; seed < 2000; seed++) {
      const shape = shapeOf(planted('apple'), seed);
      expect(shapeOf(planted('apple'), seed)).toBe(shape);
      count[shape]!++;
    }
    expect(Math.min(...count)).toBeGreaterThan(70);
  });

  it('show as lumps in a ghost and whole in a portrait, on a day that suits them', () => {
    const cherry = plantingOf(decorGeometry('cherry-tree'));
    const ghost = ghostPlants(cherry)!;
    expect(Object.keys(ghost.attributes).sort()).toEqual(['color', 'normal', 'position']);
    ghost.computeBoundingBox();
    expect(ghost.boundingBox!.max.y).toBeGreaterThan(0.8);
    expect(ghostPlants(plantingOf(decorGeometry('bench')))).toBeNull();
    expect(portraitPlants(cherry)).toHaveLength(1);
    expect(portraitDay(cherry)).toBeLessThan(4);
    expect(portraitDay(plantingOf(decorGeometry('apple-tree')))).toBeGreaterThan(12);
    // A drift of wildflowers is all flowers: its ghost is a spindle for each that is up in June.
    const drift = ghostPlants(plantingOf(decorGeometry('wildflowers')))!;
    expect(drift.getAttribute('position').count).toBeGreaterThan(100);
    // And its portrait is framed by what is up: about its own middle, as high as a poppy.
    const room = sownBounds(plantingOf(decorGeometry('wildflowers')).sown, 8.5);
    expect(Math.abs(room.min.x + room.max.x)).toBeLessThan(0.3);
    expect(room.max.y).toBeGreaterThan(0.2);
    expect(sownBounds([], 8.5).isEmpty()).toBe(true);
    // Every piece of decor still has something to show for itself.
    for (const d of content.decor) {
      const g = decorGeometry(d.id);
      const grows = plantingOf(g);
      expect(g.getAttribute('position').count + grows.woody.length + grows.sown.length, d.id).toBeGreaterThan(
        0,
      );
    }
  });
});

describe('the planting board', () => {
  it('knows which chunks a bed has plants in, and marks only what changed', () => {
    const board = new PlantingBoard();
    const marked: number[] = [];
    board.watch((c) => marked.push(c));
    const planting = {
      woody: [planted('apple'), { ...planted('pear'), at: [20, 0, 0] as [number, number, number] }],
      sown: [],
    };
    const at = new Matrix4().makeTranslation(40, 0, 40);
    board.set('a', planting, at);
    expect(marked.sort()).toEqual([chunkOf(40, 40), chunkOf(60, 40)].sort());
    marked.length = 0;
    board.set('a', planting, at.clone());
    expect(marked).toEqual([]);
    expect([...board.in(chunkOf(60, 40))]).toHaveLength(1);
    board.set('a', { woody: [], sown: [] }, at);
    expect([...board.in(chunkOf(40, 40))]).toHaveLength(0);
    expect(marked).toHaveLength(2);
  });

  it('tells a late reader of what stands already, and forgets what is not kept', () => {
    const board = new PlantingBoard();
    board.set('x:1', { woody: [planted('apple')], sown: [] }, new Matrix4().makeTranslation(8, 0, 8));
    board.set('x:2', { woody: [planted('apple')], sown: [] }, new Matrix4().makeTranslation(9, 0, 8));
    const marked: number[] = [];
    board.watch((c) => marked.push(c));
    expect(marked).toEqual([chunkOf(8, 8)]);
    board.retain('x:', new Set(['x:2']));
    expect([...board.in(chunkOf(8, 8))]).toHaveLength(1);
  });
});
