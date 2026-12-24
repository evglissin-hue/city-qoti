import { MAP_SIZE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { hillMap } from './hillFixture';
import { outcropIn, soften, Sward, swardOf } from './sward';

const N = MAP_SIZE;
const at = (x: number, z: number): number => z * N + x;

describe('the sward', () => {
  const s = new Sward(hillMap());

  it('keeps every field between 0 and 1, and lays none of them with a ruler', () => {
    for (const f of [s.hay, s.heath, s.stone, s.wet])
      for (let z = 1; z < N; z++)
        for (let x = 1; x < N; x++) {
          const v = f[at(x, z)]!;
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
          // From one tile to the next no more than some of the way: no seam is a line between two tiles.
          if (x > 64 || x < 58) expect(Math.abs(v - f[at(x - 1, z)]!)).toBeLessThan(0.6);
        }
  });

  it('turns from meadow to heath to rock over a dozen tiles', () => {
    const row = (f: Float32Array): number[] => Array.from({ length: 40 }, (_, k) => f[at(140 + k, 100)]!);
    const [heath, stone] = [row(s.heath), row(s.stone)];
    const from = heath.findIndex((v) => v > 0.35);
    const rock = stone.findIndex((v) => v > 0.8);
    expect(rock - from).toBeGreaterThan(5);
    expect(rock - from).toBeLessThan(18);
  });

  it('has long grass in the meadow, wet ground by the water, no rock on the valley floor', () => {
    expect(s.hay[at(80, 90)]).toBeGreaterThan(0.95);
    expect(s.wet[at(65, 90)]).toBeGreaterThan(0.4);
    expect(s.wet[at(90, 90)]).toBeLessThan(0.05);
    let most = 0;
    for (let z = 20; z < N - 20; z++)
      for (let x = 20; x < 110; x++) most = Math.max(most, s.stone[at(x, z)]!);
    expect(most).toBe(0);
  });

  it('lets the rock through on the hill in places, never on low ground', () => {
    let some = 0;
    for (let cz = 0; cz < 10; cz++)
      for (let cx = 0; cx < 10; cx++) {
        expect(outcropIn(cx, cz, () => 2)).toBeNull();
        if (outcropIn(cx, cz, () => 9)) some++;
      }
    expect(some).toBeGreaterThan(20);
  });

  it('is worked out once a map, the same for the same map', () => {
    const m = hillMap();
    expect(swardOf(m)).toBe(swardOf(m));
    expect(swardOf(m).stone).toEqual(s.stone);
  });

  it('knows a crown from a hollow, and an even slope from both', () => {
    // (The made hill climbs from x = 106 to its flat top at 172.)
    const { lies } = new Sward(hillMap());
    const mean = (x0: number, x1: number): number => {
      let sum = 0;
      for (let z = 60; z < 120; z++) for (let x = x0; x < x1; x++) sum += lies[z * N + x]!;
      return sum / (60 * (x1 - x0));
    };
    expect(mean(169, 175)).toBeGreaterThan(0.2);
    expect(mean(103, 109)).toBeLessThan(-0.2);
    expect(Math.abs(mean(130, 148))).toBeLessThan(0.1);
    expect(lies.every((v) => v >= -1 && v <= 1)).toBe(true);
  });
});

describe('soften', () => {
  it('spreads a tile over its reach and loses none of it, and leaves an even field alone', () => {
    const f = new Float32Array(N * N);
    f[at(90, 90)] = 1;
    soften(f, 3);
    let sum = 0;
    for (const v of f) sum += v;
    expect(sum).toBeCloseTo(1, 4);
    expect(f[at(90, 90)]).toBeCloseTo(1 / 16, 5);
    expect(f[at(93, 90)]).toBeGreaterThan(0);
    expect(f[at(94, 90)]).toBeCloseTo(0, 6);
    const flat = new Float32Array(N * N).fill(0.7);
    soften(flat, 4);
    expect(flat[at(0, 0)]).toBeCloseTo(0.7, 5);
    expect(flat[at(N - 1, 77)]).toBeCloseTo(0.7, 5);
  });
});
