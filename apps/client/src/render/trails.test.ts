// Where the grass is worn: a line where people plainly go, and no net of lines where they only wander.
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Trail, trailByte, wornAt } from './trails';

const N = MAP_SIZE;
function lawn(
  worn: readonly (readonly [number, number, number?])[],
  roads: readonly [number, number][] = [],
) {
  const blank = (): Uint8Array => new Uint8Array(N * N);
  const L = { wear: blank(), road: blank(), water: blank(), occupant: blank(), terrain: blank() };
  L.terrain.fill(Terrain.grass);
  for (const [x, z, v = 200] of worn) L.wear[z * N + x] = v;
  for (const [x, z] of roads) L.road[z * N + x] = 1;
  return L;
}
const ways = (L: ReturnType<typeof lawn>, x: number, z: number): number => trailByte(L, x, z) & 15;

describe('where the grass is worn', () => {
  it('a line of worn tiles is one way from end to end', () => {
    const L = lawn([10, 11, 12, 13].map((x) => [x, 20] as const));
    for (const x of [10, 11, 12]) expect(ways(L, x, 20), `${x}`).toBe(Trail.E);
    expect(ways(L, 13, 20)).toBe(0);
    expect(trailByte(L, 11, 20) >> 4).toBe(15);
    const down = lawn([10, 11, 12].map((z) => [30, z] as const));
    expect(ways(down, 30, 10)).toBe(Trail.S);
  });

  it('a lawn crossed every which way has no ways on it, and is worn all the same', () => {
    const L = lawn(Array.from({ length: 36 }, (_, k) => [40 + (k % 6), 40 + Math.floor(k / 6)] as const));
    for (let z = 41; z < 45; z++)
      for (let x = 41; x < 45; x++) {
        expect(ways(L, x, z), `${x} ${z}`).toBe(0);
        expect(wornAt(L, x, z)).toBe(1);
      }
  });

  it('the way most take over a trodden lawn is still a way', () => {
    const L = lawn(
      Array.from({ length: 36 }, (_, k) => {
        const [x, z] = [40 + (k % 6), 40 + Math.floor(k / 6)];
        return [x, z, z === 43 ? 220 : 90] as const;
      }),
    );
    for (let x = 41; x < 44; x++) expect(ways(L, x, 43)).toBe(Trail.E);
    for (let x = 41; x < 44; x++) expect(ways(L, x, 41)).toBe(0);
  });

  it('a corner is cut only where nobody goes round it', () => {
    const cut = lawn([
      [10, 10],
      [11, 11],
      [12, 12],
    ]);
    expect(ways(cut, 10, 10)).toBe(Trail.SE);
    const round = lawn([
      [10, 10],
      [11, 10],
      [11, 11],
    ]);
    expect(ways(round, 10, 10)).toBe(Trail.E);
    expect(ways(round, 11, 10)).toBe(Trail.S);
    const back = lawn([
      [20, 10],
      [19, 11],
    ]);
    expect(ways(back, 20, 10)).toBe(Trail.SW);
  });

  it('a way runs onto a road, whichever side the road is, and never along one', () => {
    const road: [number, number][] = Array.from({ length: 12 }, (_, k) => [5 + k, 30]);
    const from = lawn(
      [32, 31].map((z) => [10, z] as const),
      road,
    );
    expect(ways(from, 10, 30)).toBe(Trail.S);
    const to = lawn(
      [28, 29].map((z) => [10, z] as const),
      road,
    );
    expect(ways(to, 10, 29)).toBe(Trail.S);
    const verge = lawn(
      Array.from({ length: 8 }, (_, k) => [6 + k, 31] as const),
      road,
    );
    for (let x = 7; x < 12; x++) expect(ways(verge, x, 30), `${x}`).toBe(0);
  });

  it('a field, a house, water and a road wear nothing', () => {
    const L = lawn([[10, 10]]);
    L.terrain[10 * N + 10] = Terrain.field;
    expect(trailByte(L, 10, 10)).toBe(0);
    L.terrain[10 * N + 10] = Terrain.grass;
    L.occupant[10 * N + 10] = 7;
    expect(trailByte(L, 10, 10)).toBe(0);
  });
});
