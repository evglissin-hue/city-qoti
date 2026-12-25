// Flowers that look seeded: the brush's default, a dragged row that wanders within the sim's
// spacing rules, and looks that follow the place and nothing else.
import { content } from '@qoti/content';
import { canPlaceDecorPieces, DECOR_ROTATIONS, TILE_FP } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { reader } from '../../../../../packages/sim/test/helpers';
import { standardWorld } from '../../../../../packages/sim/test/hearth/helpers';
import { decorPlanting, decorVariant, plantingCount, variantCount } from '../../render/decorVariant';
import { placedKey } from '../../render/layers/decor';
import { BRUSH_WILD, brushChoice, brushPieces, brushSeed, isBrushFlower, strokeTiles } from './brush';
import { FLOWER_WANDER, flowerPieces, wanderAt } from './runs';

const c = (t: number) => t * TILE_FP + TILE_FP / 2;
const bed = content.decorById.get('flower-bed')!;
const wild = content.decorById.get('wildflowers')!;
const offered = content.decor.filter((d) => isBrushFlower(d) && !d.locked);

describe('the wildflowers piece', () => {
  it('is free, the Hearth is not locked out of it, and it counts as a flower', () => {
    expect(wild.cost).toBeUndefined();
    expect(wild.lane).toBe('hearth');
    expect(wild.locked).toBeUndefined();
    expect(wild.tags).toContain('flower');
    expect(isBrushFlower(wild)).toBe(true);
  });

  it('sits closer than a bed and charms a little less', () => {
    expect(wild.radius).toBeLessThan(bed.radius / 1.5);
    expect(wild.charm![0]!.value).toBeLessThan(bed.charm![0]!.value);
    expect(wild.charm![0]!.value).toBeGreaterThan(0);
  });
});

describe('the Flowers brush', () => {
  it('scatters wildflowers by default, from a stroke over open ground', () => {
    const w = standardWorld();
    const stroke = strokeTiles(Array.from({ length: 9 }, (_, i) => [c(40 + i), c(50)] as [number, number]));
    const pieces = brushPieces(reader(w), brushChoice(offered, false), stroke, brushSeed(40, 50));
    expect(pieces.length).toBeGreaterThan(8);
    expect(new Set(pieces.map((p) => p.def))).toEqual(new Set([BRUSH_WILD]));
  });

  it('takes beds and planters by choice, and never wildflowers then', () => {
    const formal = brushChoice(offered, true);
    expect(formal.length).toBeGreaterThan(0);
    expect(formal.some((d) => d.id === BRUSH_WILD)).toBe(false);
  });

  it('falls back to the mix when wildflowers are not on offer, and the other way round', () => {
    const noWild = offered.filter((d) => d.id !== BRUSH_WILD);
    expect(brushChoice(noWild, false)).toEqual(noWild);
    expect(brushChoice([wild], true)).toEqual([wild]);
  });
});

describe('a dragged row of flowers wanders', () => {
  const from: [number, number] = [c(40), c(51)];
  const to: [number, number] = [c(49), c(51)];

  it('strays at most a fifth of a tile and turns, the same way every time', () => {
    const w = standardWorld();
    const a = flowerPieces(reader(w), bed, from, to);
    expect(a).toHaveLength(10);
    expect(flowerPieces(reader(w), bed, from, to)).toEqual(a);
    a.forEach((p, i) => {
      expect(Math.hypot(p.fx - c(40 + i), p.fz - c(51))).toBeLessThanOrEqual(FLOWER_WANDER);
      expect(p.rot).toBeGreaterThanOrEqual(0);
      expect(p.rot).toBeLessThan(DECOR_ROTATIONS);
    });
    // Not ruled: not every piece on the line, not every piece turned alike.
    expect(new Set(a.map((p) => p.fz)).size).toBeGreaterThan(3);
    expect(new Set(a.map((p) => p.rot)).size).toBeGreaterThan(3);
  });

  it('keeps every piece the sim accepts, and loses none the straight run would have kept', () => {
    const w = standardWorld();
    for (const def of [bed, wild, content.decorById.get('planter')!]) {
      for (const z of [51, 60, 70, 83]) {
        const pieces = flowerPieces(reader(w), def, [c(40), c(z)], [c(52), c(z)]);
        expect(pieces, `${def.id} row ${z}`).toHaveLength(13);
        expect(canPlaceDecorPieces(reader(w), pieces).ok, `${def.id} row ${z}`).toBe(true);
      }
    }
  });

  it('the wander is a function of the place alone', () => {
    expect(wanderAt(c(41), c(51))).toEqual(wanderAt(c(41), c(51)));
    expect(wanderAt(c(41), c(51))).not.toEqual(wanderAt(c(42), c(51)));
  });
});

describe('no two alike', () => {
  it('a place always has the same planting, and places differ', () => {
    for (const def of ['flower-bed', 'wildflowers', 'planter']) {
      const n = plantingCount(def);
      expect(n, def).toBeGreaterThan(5);
      const seen = new Set<number>();
      for (let x = 0; x < 120; x++) {
        const v = decorPlanting(def, c(40 + x), c(50));
        expect(v).toBe(decorPlanting(def, c(40 + x), c(50)));
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(n);
        seen.add(v);
      }
      expect(seen.size, def).toBe(n);
    }
    expect(decorPlanting('bench', c(40), c(50))).toBe(0);
  });

  it('only what is made differently is a draw of its own, and the field key follows the look', () => {
    expect(variantCount('flower-bed')).toBe(1);
    expect(variantCount('planter')).toBe(3);
    expect(variantCount('sundial')).toBe(1);
    expect(decorVariant('sundial', c(40), c(50))).toBe(0);
    expect(placedKey('sundial', null, c(40), c(50))).toBe('sundial');
    const keys = new Set<string>();
    for (let x = 0; x < 40; x++) keys.add(placedKey('planter', null, c(40 + x), c(50)));
    expect(keys.size).toBe(3);
    for (const k of keys) expect(k).toMatch(/^planter(~v[12])?$/);
  });
});
