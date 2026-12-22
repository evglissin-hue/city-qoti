import { MAP_SIZE } from '@qoti/sim';
import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import {
  DISTRICT_TINTS,
  DISTRICT_WASH_ALPHA,
  districtTiles,
  districtTint,
  districtTintValue,
} from './overlayDistrictDraw';

describe('the district tints', () => {
  it('one tint a district id, none for 0 or past the list', () => {
    expect(districtTintValue(0)).toBe(0);
    expect(districtTintValue(1)).toBe(DISTRICT_TINTS[0]);
    expect(districtTintValue(15)).toBe(DISTRICT_TINTS[14]);
    expect(districtTintValue(16)).toBe(0);
    expect(districtTint(1)).toBe('#e69f00');
  });
});

describe('the district wash', () => {
  it('tints each painted tile by its district and skips 0', () => {
    const layer = new Uint8Array(MAP_SIZE * MAP_SIZE);
    layer[3 * MAP_SIZE + 5] = 1;
    layer[4 * MAP_SIZE + 5] = 2;
    layer[4 * MAP_SIZE + 6] = 2;
    const tiles = districtTiles(layer);
    expect(tiles.map((t) => [t.x, t.z])).toEqual([
      [5, 3],
      [5, 4],
      [6, 4],
    ]);
    const c1 = new Color(DISTRICT_TINTS[0]);
    const c2 = new Color(DISTRICT_TINTS[1]);
    expect(tiles[0]!.rgba).toEqual([c1.r, c1.g, c1.b, DISTRICT_WASH_ALPHA]);
    expect(tiles[1]!.rgba).toEqual([c2.r, c2.g, c2.b, DISTRICT_WASH_ALPHA]);
    expect(tiles[2]!.rgba).toEqual(tiles[1]!.rgba);
  });

  it('is empty with no districts', () => {
    expect(districtTiles(new Uint8Array(MAP_SIZE * MAP_SIZE))).toEqual([]);
  });
});
