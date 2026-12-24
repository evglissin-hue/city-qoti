// Stepping stones the river has laid across itself: they are found like a bridge and are none. Whoever crosses
// goes from top to top, the water parts round each, and no deck, rail or shade is drawn over them.
import { ShapeBuilder } from '@qoti/art';
import { MAP_SIZE, Road, Water } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { buildBridge } from './bridgeGeometry';
import {
  bridgeAt,
  bridgesIn,
  deckAt,
  fordStones,
  pierStones,
  shadeUnder,
  type BridgeReader,
} from './bridges';
import { WATER_Y } from './river';

const N = MAP_SIZE;
/** A river three wide down x 60 to 62, crossed by stones at z 40 and by a footbridge at z 50. */
const reader = (ford = true): BridgeReader => ({
  road: (x, z) => ((z === 40 || z === 50) && x >= 58 && x <= 64 ? Road.path : 0),
  water: (x) => (x >= 60 && x <= 62 ? Water.river : 0),
  height: () => 0,
  ...(ford && { ford: (x: number, z: number) => z === 40 && x >= 60 && x <= 62 }),
});

describe('stepping stones', () => {
  it('are a crossing from bank to bank, and no bridge', () => {
    const b = bridgeAt(reader(), 61, 40)!;
    expect(b).toMatchObject({ ford: true, alongX: true, from: 60, to: 62, crown: 0 });
    expect(bridgeAt(reader(), 61, 50)!.ford).toBeUndefined();
    expect(bridgeAt(reader(false), 61, 40)!.ford).toBeUndefined();
    const s = new ShapeBuilder();
    buildBridge(s, b);
    expect(s.triangles).toBe(0);
    buildBridge(s, bridgeAt(reader(), 61, 50)!);
    expect(s.triangles).toBeGreaterThan(20);
  });

  it('are stood on: level all the way over, a hand above the water', () => {
    const r = reader();
    const over = [60.1, 60.9, 61.5, 62.4].map((x) => deckAt(r, x, 40.5)!);
    for (const y of over) expect(y).toBeCloseTo(over[0]!, 9);
    expect(over[0]! - WATER_Y).toBeGreaterThan(0.03);
    expect(over[0]! - WATER_Y).toBeLessThan(0.15);
  });

  it('are two to a tile, about a stride apart, all of them in the water, and the current knows them', () => {
    const b = bridgeAt(reader(), 60, 40)!;
    const stones = fordStones(b);
    expect(stones).toHaveLength(6);
    expect(pierStones(b)).toEqual(stones);
    expect(fordStones(bridgeAt(reader(), 62, 40)!)).toEqual(stones);
    stones.forEach((s, k) => {
      expect(s.x).toBeGreaterThan(60);
      expect(s.x).toBeLessThan(63);
      expect(Math.abs(s.z - 40.5)).toBeLessThan(0.2);
      if (k > 0) expect(s.x - stones[k - 1]!.x).toBeGreaterThan(0.35);
    });
    expect(shadeUnder([b], 61.5, 40.5)).toBe(0);
    expect(shadeUnder(bridgesIn(reader(), 0, 45, N - 1, 55), 61.5, 50.5)).toBeGreaterThan(0.5);
  });
});
