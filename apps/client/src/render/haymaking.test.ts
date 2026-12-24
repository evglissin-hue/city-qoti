import { MAP_SIZE, Terrain } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Haymaking, hayState } from './haymaking';
import { Sward } from './sward';

const N = MAP_SIZE;

function meadow(town: boolean): { haymaking: Haymaking; occupant: Int32Array } {
  const n = N * N;
  const layers = {
    terrain: new Uint8Array(n).fill(Terrain.meadow),
    water: new Uint8Array(n),
    height: new Uint8Array(n).fill(2),
    occupant: new Int32Array(n),
  };
  if (town) for (let z = 90; z < 100; z++) for (let x = 90; x < 100; x++) layers.occupant[z * N + x] = 1;
  return { haymaking: new Haymaking(layers, new Sward(layers)), occupant: layers.occupant };
}

describe('haymaking', () => {
  it('is cut by the town and nowhere else, a field at a time, in the middle of summer', () => {
    const { haymaking } = meadow(true);
    expect(haymaking.tiles.length).toBeGreaterThan(300);
    const days = new Set<number>();
    for (const i of haymaking.tiles) {
      const [x, z] = [i % N, Math.floor(i / N)];
      expect(Math.hypot(x - 95, z - 95)).toBeLessThan(60);
      const d = haymaking.day[i]!;
      expect(d).toBeGreaterThan(7.5);
      expect(d).toBeLessThan(11);
      days.add(Math.round(d * 100));
    }
    expect(days.size).toBeGreaterThan(2);
    expect(meadow(false).haymaking.tiles).toEqual([]);
  });

  it('stands, lies in swathes, is raked into cocks, is carted; and the field greens over', () => {
    const { haymaking } = meadow(true);
    const i = haymaking.tiles[Math.floor(haymaking.tiles.length / 2)]!;
    const cut = haymaking.day[i]!;
    const all = (day: number): Record<string, number> => {
      const out: Record<string, number> = {};
      for (const t of haymaking.tiles) {
        if (haymaking.day[t] !== cut) continue;
        const [x, z] = [t % N, Math.floor(t / N)];
        for (const p of haymaking.piecesAt(x, z, day)) {
          out[p.kit] = (out[p.kit] ?? 0) + 1;
          // Each on the tile that asked for it, so none is laid twice.
          expect([Math.floor(p.x), Math.floor(p.z)]).toEqual([x, z]);
        }
      }
      return out;
    };
    expect(all(cut - 0.1)).toEqual({});
    const lying = all(cut + 0.1);
    const raked = all(cut + 1.5);
    expect(lying.haycock).toBeUndefined();
    expect(raked.swath).toBeUndefined();
    expect(raked.haycock).toBeGreaterThan(2);
    // A dozen lengths of swath go into a cock.
    expect(lying.swath! / raked.haycock!).toBeGreaterThan(7);
    expect(lying.swath! / raked.haycock!).toBeLessThan(20);
    expect(all(cut + 3.5)).toEqual({});
    expect(hayState(cut, cut - 0.1)).toEqual({ cut: 0, stubble: 0, aftermath: 0 });
    expect(hayState(cut, cut + 0.2).stubble).toBeGreaterThan(0.9);
    expect(hayState(cut, cut + 3).aftermath).toBeGreaterThan(0.9);
    expect(hayState(cut, 19).aftermath).toBe(0);
  });

  it('looks the fields over again on a new day of the season, not as a house goes up', () => {
    const { haymaking, occupant } = meadow(true);
    haymaking.turnTo(9);
    const before = haymaking.revision;
    for (let z = 30; z < 36; z++) for (let x = 140; x < 146; x++) occupant[z * N + x] = 2;
    haymaking.turnTo(9);
    expect(haymaking.revision).toBe(before);
    haymaking.turnTo(9.25);
    expect(haymaking.revision).toBe(before + 1);
    haymaking.turnTo(9.5);
    expect(haymaking.revision).toBe(before + 1);
  });
});
