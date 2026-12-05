// P5C: the wheat tiles (blades and ears), the stubble and the stook: what they cost and where they stand.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { stookGeometry, stubbleTileGeometry, WHEAT_ROWS, wheatTileGeometry } from './kits/fields';

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

function bounds(g: BufferGeometry): { min: number[]; max: number[] } {
  const p = g.getAttribute('position');
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)];
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k]!, v[k]!);
      max[k] = Math.max(max[k]!, v[k]!);
    }
  }
  return { min, max };
}

describe('wheat tiles', () => {
  it('grow taller stage by stage and stay on their tile', () => {
    let last = 0;
    for (let stage = 0; stage < 4; stage++) {
      const b = bounds(wheatTileGeometry(stage));
      expect(b.max[1]!).toBeGreaterThan(last);
      last = b.max[1]!;
      // Blades bow a little over the tile's edge, never far into the next tile.
      expect(b.min[0]!).toBeGreaterThan(-0.15);
      expect(b.max[0]!).toBeLessThan(1.15);
      expect(b.min[2]!).toBeGreaterThan(-0.15);
      expect(b.max[2]!).toBeLessThan(1.15);
      expect(b.min[1]!).toBeGreaterThanOrEqual(0);
    }
    // Ripe wheat stands about a third of a tile, well under a resident's shoulder.
    expect(last).toBeLessThan(0.5);
  });

  it('keep to a budget: a ripe tile under 900 triangles, the cheap tile under the old spikes', () => {
    for (let stage = 0; stage < 4; stage++) {
      const high = tris(wheatTileGeometry(stage));
      const low = tris(wheatTileGeometry(stage, 'low'));
      console.log(`wheat stage ${stage}: ${high} triangles, cheap ${low}`);
      expect(high).toBeLessThan(900);
      expect(low).toBeLessThan(high);
      // The spikes this replaced were 192 to 384 triangles a tile: Low must not cost more.
      expect(low).toBeLessThanOrEqual(192);
    }
    expect(tris(wheatTileGeometry(3))).toBeGreaterThan(tris(wheatTileGeometry(0)));
  });

  it('are the same tile every time (both seats build the same field)', () => {
    const a = wheatTileGeometry(2).getAttribute('position').array;
    const b = wheatTileGeometry(2).getAttribute('position').array;
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('stand on the four ridges the ground paints', () => {
    // Sprouts stay close to their ridge: every root is within a tenth of a tile of a row line.
    const p = wheatTileGeometry(0).getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0.001) continue;
      const row = p.getZ(i) * WHEAT_ROWS - 0.5;
      expect(Math.abs(row - Math.round(row)) / WHEAT_ROWS).toBeLessThan(0.1);
    }
  });
});

describe('after the harvest', () => {
  it('stubble is short and cheap, a stook stands about a third of a tile', () => {
    const stubble = stubbleTileGeometry();
    expect(bounds(stubble).max[1]!).toBeLessThan(0.1);
    expect(tris(stubble)).toBeLessThan(300);
    const stook = bounds(stookGeometry());
    expect(stook.max[1]!).toBeGreaterThan(0.28);
    expect(stook.max[1]!).toBeLessThan(0.45);
    expect(Math.max(-stook.min[0]!, stook.max[0]!, -stook.min[2]!, stook.max[2]!)).toBeLessThan(0.25);
    expect(tris(stookGeometry())).toBeLessThan(200);
  });
});
