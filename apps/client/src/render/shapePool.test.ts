// Many shapes, one draw: a pool's rows hold each kind's vertices as its geometry had them, padded to nothing.
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { POOL_GLSL, ShapePool } from './shapePool';

/** A geometry of `n` vertices whose every number says what it is. */
function shape(kind: number, n: number): BufferGeometry {
  const g = new BufferGeometry();
  const fill = (name: string, size: number, from: number): void => {
    const a = new Float32Array(n * size);
    for (let v = 0; v < n; v++)
      for (let k = 0; k < size; k++) a[v * size + k] = kind * 1000 + v * 10 + from + k * 0.1;
    g.setAttribute(name, new Float32BufferAttribute(a, size));
  };
  fill('position', 3, 0);
  fill('dab', 1, 1);
  fill('normal', 3, 2);
  fill('surface', 1, 3);
  fill('color', 3, 4);
  fill('tkind', 1, 5);
  fill('card', 4, 6);
  fill('lobe', 4, 7);
  return g;
}

describe('the shape pool', () => {
  it('builds a row when it is asked for, once, and draws as many vertices as its longest', () => {
    const asked: number[] = [];
    const pool = new ShapePool(3, (k) => (asked.push(k), shape(k, 3 + k * 3)), 12);
    expect(pool.vertices).toBe(0);
    expect(pool.row(1)).toBe(1);
    expect(pool.row(1)).toBe(1);
    expect(asked).toEqual([1]);
    expect(pool.vertices).toBe(6);
    pool.row(0);
    expect(pool.vertices).toBe(6);
    pool.row(2);
    expect(pool.vertices).toBe(9);
    expect(pool.geometry.drawRange.count).toBe(9);
    pool.dispose();
  });

  it('keeps every number of a vertex where the shader looks for it, and pads with vertices at one point', () => {
    const pool = new ShapePool(2, (k) => shape(k, 3), 6);
    pool.row(1);
    const { data, width } = pool.texture.image as { data: Float32Array; width: number };
    const texel = (row: number, v: number, t: number): number[] =>
      Array.from(data.slice((row * width + v * 5 + t) * 4, (row * width + v * 5 + t) * 4 + 4)).map(
        (x) => Math.round(x * 10) / 10,
      );
    expect(texel(1, 2, 0)).toEqual([1020, 1020.1, 1020.2, 1021]); // position, dab
    expect(texel(1, 2, 1)).toEqual([1022, 1022.1, 1022.2, 1023]); // normal, surface
    expect(texel(1, 2, 2)).toEqual([1024, 1024.1, 1024.2, 1025]); // color, tkind
    expect(texel(1, 2, 3)).toEqual([1026, 1026.1, 1026.2, 1026.3]); // card
    expect(texel(1, 2, 4)).toEqual([1027, 1027.1, 1027.2, 1027.3]); // lobe
    for (let v = 3; v < 6; v++) for (let t = 0; t < 5; t++) expect(texel(1, v, t)).toEqual([0, 0, 0, 0]);
    expect(POOL_GLSL).toContain('gl_VertexID * 5');
  });

  it('runs a long row on over the lines below it, where the shader looks for it', () => {
    const pool = new ShapePool(2, (k) => shape(k, 2000), 2000);
    const { data, width, height } = pool.texture.image as {
      data: Float32Array;
      width: number;
      height: number;
    };
    // Whole vertices to a line, and the second kind starts on a line of its own.
    expect(width % 5).toBe(0);
    expect(width).toBeLessThanOrEqual(4096);
    const start = pool.row(1);
    expect(start * 2).toBe(height);
    for (const v of [0, 799, 800, 1999]) {
      const at = v * 5;
      const o = ((start + Math.floor(at / width)) * width + (at % width)) * 4;
      expect(data[o]).toBeCloseTo(1000 + v * 10, 1);
    }
    // Only its own lines go to the card.
    expect(pool.texture.updateRanges.length).toBe(height / 2);
    expect(pool.texture.updateRanges.every((r) => r.count === width * 4)).toBe(true);
    expect(POOL_GLSL).toContain('at / across');
  });

  it('writes its rows again when its kinds have changed, and forgets the longer ones', () => {
    let n = 9;
    const pool = new ShapePool(2, (k) => shape(k, n), 12);
    pool.row(0);
    pool.row(1);
    const version = pool.texture.version;
    n = 3;
    pool.refresh();
    expect(pool.vertices).toBe(3);
    expect(pool.texture.version).toBeGreaterThan(version);
  });

  it('says so when a shape is longer than a row', () => {
    const pool = new ShapePool(1, (k) => shape(k, 9), 6);
    expect(() => pool.row(0)).toThrow(/9 vertices, more than 6/);
  });
});
