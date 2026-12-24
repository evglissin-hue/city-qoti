import { MAP_SIZE, Water } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { LIE_MOST, LIE_REACH, lieAt, lieBlock, lieOff, type LieReader } from './lie';

const level = (r: LieReader, x: number, z: number): number => r.height(x, z);
const reader = (
  height: (x: number, z: number) => number,
  water: (x: number, z: number) => number = () => 0,
): LieReader => ({ height, water });

describe('the lie of the land', () => {
  it('leaves level ground level', () => {
    expect(
      lieOff(
        reader(() => 4),
        50,
        50,
        level,
      ),
    ).toBe(0);
  });

  it('draws a flight of terraces as one slope', () => {
    const r = reader((x) => Math.floor(x / 6));
    const y = Array.from({ length: 40 }, (_, k) => r.height(60 + k, 9) + lieOff(r, 60 + k, 9, level));
    for (let k = 1; k + 1 < y.length; k++) {
      // Always up, by about a sixth of a level a tile, and no crease the pen would find.
      expect(y[k]! - y[k - 1]!).toBeGreaterThan(0.06);
      expect(y[k]! - y[k - 1]!).toBeLessThan(0.3);
      expect(Math.abs(y[k + 1]! - 2 * y[k]! + y[k - 1]!)).toBeLessThan(0.1);
    }
  });

  it('never strays half a level from the level', () => {
    const r = reader((x, z) => ((x * 7 + z * 13) % 11 < 5 ? 3 : 4) + (x > 80 ? 6 : 0));
    for (let z = 0; z < MAP_SIZE; z += 5)
      for (let x = 0; x < MAP_SIZE; x += 3) expect(Math.abs(lieOff(r, x, z, level))).toBeLessThan(LIE_MOST);
  });

  it('keeps to its levels by the river, whose banks are cut from them', () => {
    const r = reader(
      (x) => (x < 104 ? 1 : 2),
      (x) => (x >= 100 && x < 103 ? Water.river : 0),
    );
    expect(lieOff(r, 103, 40, level)).toBe(0);
    expect(Math.abs(lieOff(r, 104, 40, level))).toBeLessThan(0.02);
  });

  it('a face is a face: the ground over it and under it keep to themselves', () => {
    const r = reader((x) => (x < 50 ? 2 : 5));
    expect(lieOff(r, 49, 20, level)).toBe(0);
    expect(lieOff(r, 50, 20, level)).toBe(0);
  });

  it('works out a block as it does its tiles', () => {
    const r = reader((x, z) => Math.floor((x + z * 2) / 9));
    const out = new Float32Array(12 * 7);
    lieBlock(r, 30, 40, 12, 7, level, out);
    for (let z = 0; z < 7; z++)
      for (let x = 0; x < 12; x++) expect(out[z * 12 + x]).toBeCloseTo(lieOff(r, 30 + x, 40 + z, level), 6);
  });

  it('a map that tells of its changes keeps what it has worked out, and forgets what a change touched', () => {
    let tell: (c: { full?: boolean; rects: Map<string, number[][]> }) => void = () => {};
    let hill = 0;
    let asked = 0;
    const map = {
      height: (x: number, z: number) => {
        asked++;
        return x === 60 && z === 60 ? hill : 0;
      },
      water: () => 0,
      onChange: (cb: typeof tell) => ((tell = cb), () => {}),
    };
    expect(lieAt(map, 60 + LIE_REACH, 60, level)).toBe(0);
    const once = asked;
    lieAt(map, 60 + LIE_REACH, 60, level);
    expect(asked).toBe(once);
    hill = 1;
    tell({ rects: new Map([['height', [[60, 60, 60, 60]]]]) });
    expect(lieAt(map, 60, 60, level)).toBeLessThan(-0.3);
    expect(lieAt(map, 61, 60, level)).toBeGreaterThan(0.02);
    hill = 0;
    tell({ full: true, rects: new Map() });
    expect(lieAt(map, 61, 60, level)).toBe(0);
  });
});
