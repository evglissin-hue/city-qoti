import { AGE_STEP, artKitId, kitById, SURFACE } from '@qoti/art';
import { content } from '@qoti/content';
import { BoxGeometry, BufferAttribute, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { BLANK_LEAST, blankWalls, type BlankWall } from './blankWalls';

/** A block of one surface and one color, its foot at y. */
function block(
  w: number,
  h: number,
  d: number,
  at: [number, number, number],
  surface: number,
): BufferGeometry {
  const g = new BoxGeometry(w, h, d).translate(at[0], at[1] + h / 2, at[2]);
  g.deleteAttribute('uv');
  const n = g.getAttribute('position').count;
  g.setAttribute('surface', new BufferAttribute(new Uint8Array(n).fill(surface), 1));
  g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(0.4), 3));
  return g;
}
const facing = (walls: BlankWall[], nx: number, nz: number): BlankWall | undefined =>
  walls.find((w) => w.nx === nx && w.nz === nz);

describe('blank walls', () => {
  it('finds the whole of a plain wall on every side, and says what it is of', () => {
    const walls = blankWalls(block(2.4, 1.2, 1.8, [0, 0, 0], SURFACE.brick + AGE_STEP));
    expect(walls).toHaveLength(4);
    const front = facing(walls, 0, 1)!;
    expect(front.width).toBeCloseTo(2.4, 1);
    expect(front.height).toBeCloseTo(1.2, 1);
    expect(front.z).toBeCloseTo(0.9, 4);
    expect(front.x).toBeCloseTo(0, 1);
    expect(front.surface).toBe(SURFACE.brick + AGE_STEP);
    expect(front.color[0]).toBeCloseTo(0.4, 4);
    expect(facing(walls, 1, 0)!.x).toBeCloseTo(1.2, 4);
  });

  it('keeps clear of a window, and of an eave that hangs before the wall', () => {
    const house = mergeGeometries([
      block(3.6, 1.5, 1.8, [0, 0, 0], SURFACE.plaster),
      // A window a third of the way along the front, and an eave over the whole of it.
      block(0.4, 0.5, 0.06, [-0.8, 0.5, 0.9], SURFACE.glass),
      block(3.8, 0.12, 2.2, [0, 1.3, 0], SURFACE.tile),
    ])!;
    const front = facing(blankWalls(house), 0, 1)!;
    expect(front.x - front.width / 2).toBeGreaterThanOrEqual(-0.61);
    expect(front.width).toBeGreaterThan(2.2);
    expect(front.y + front.height / 2).toBeLessThanOrEqual(1.33);
  });

  it('has nothing to say of a small wall, a boarded one of iron, or a roof', () => {
    expect(blankWalls(block(0.6, 0.5, 0.6, [0, 0, 0], SURFACE.brick))).toEqual([]);
    expect(blankWalls(block(2.4, 1.2, 1.8, [0, 0, 0], SURFACE.iron))).toEqual([]);
    expect(blankWalls(block(2.4, 1.2, 1.8, [0, 0, 0], SURFACE.tile))).toEqual([]);
  });

  it('gives a shop its blind sides and never the front with the window in it', () => {
    const def = content.buildings.find((b) => b.id === 'corner-shop')!;
    const kit = kitById.get(artKitId(def.art))!;
    let lent = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = kit.build({ size: def.size, entrance: def.entrance, seed, params: def.art.params ?? {} });
      const walls = blankWalls(g);
      if (walls.length >= 2) lent++;
      expect(facing(walls, 0, 1), `seed ${seed}`).toBeUndefined();
      g.computeBoundingBox();
      for (const w of walls) {
        expect(w.width).toBeGreaterThanOrEqual(BLANK_LEAST.width);
        expect(w.height).toBeGreaterThanOrEqual(BLANK_LEAST.height);
        expect(w.y - w.height / 2).toBeGreaterThanOrEqual(0);
        expect(w.y + w.height / 2).toBeLessThan(g.boundingBox!.max.y);
      }
    }
    // (Most are timber-framed, and a frame leaves no room.)
    expect(lent).toBeGreaterThanOrEqual(2);
  });
});
