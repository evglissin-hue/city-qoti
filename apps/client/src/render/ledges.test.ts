import { LEDGE_HALF } from '@qoti/art';
import { MAP_SIZE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { hillMap } from './hillFixture';
import type { Ledge } from './ledges';
import { Sward } from './sward';

const N = MAP_SIZE;

describe('the steps the rock makes in the hill', () => {
  const sward = new Sward(hillMap());
  const all: Ledge[] = [...sward.ledges.values()].flat();
  /** The two ends of a piece. */
  const ends = (l: Ledge): [number, number][] =>
    [-1, 1].map((d) => [
      l.x + d * Math.cos(l.yaw) * LEDGE_HALF * l.scale,
      l.z - d * Math.sin(l.yaw) * LEDGE_HALF * l.scale,
    ]);

  it('are on stony ground alone, each on the tile it is kept by', () => {
    expect(all.length).toBeGreaterThan(40);
    for (const [tile, ledges] of sward.ledges)
      for (const l of ledges) {
        expect(Math.floor(l.z) * N + Math.floor(l.x)).toBe(tile);
        expect(sward.stone[tile]).toBeGreaterThan(0.2);
      }
  });

  it('are long: most pieces end where another begins', () => {
    const joined = all.filter((l) =>
      ends(l).some(([x, z]) =>
        all.some((o) => o !== l && ends(o).some(([a, b]) => Math.hypot(a - x, b - z) < 0.85)),
      ),
    );
    expect(joined.length / all.length).toBeGreaterThan(0.6);
  });

  it('are of every size, and half of them are up to their shoulders in turf', () => {
    const sizes = all.map((l) => l.scale);
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(2.6);
    const sunk = all.filter((l) => l.sink > 0.25).length / all.length;
    expect(sunk).toBeGreaterThan(0.35);
    expect(sunk).toBeLessThan(0.65);
    for (const l of all) expect(l.sink).toBeLessThan(0.7);
  });

  it('lie along the contour and look down the hill', () => {
    // (The made hill climbs to the east as far as x = 172.)
    const onSlope = all.filter((l) => l.x < 170);
    expect(onSlope.length).toBeGreaterThan(8);
    const down = onSlope.filter((l) => Math.sin(l.yaw) > 0.3);
    expect(down.length / onSlope.length).toBeGreaterThan(0.75);
  });

  it('are the same every time, and are found again when the land changes', () => {
    expect([...new Sward(hillMap()).ledges]).toEqual([...sward.ledges]);
    const m = hillMap();
    const s = new Sward(m);
    const before = s.ledges.size;
    (m.terrain as Uint8Array).fill(0);
    s.refresh();
    expect(s.ledges.size).toBeLessThan(before);
  });
});
