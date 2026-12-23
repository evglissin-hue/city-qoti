// What is set down on a bank moves the shore: which tiles are drawn again.
import { MAP_SIZE, Terrain, TILE_FP, Water } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../state/mirror';
import { BankDecor } from './bankDecor';

const N = MAP_SIZE;

describe('decor on a bank', () => {
  it('asks for its tile when it comes, moves or goes, and for nothing away from the water', () => {
    const m = new Mirror();
    m.layers.terrain.fill(Terrain.grass);
    for (let z = 0; z < N; z++) for (let x = 40; x < 43; x++) m.layers.water[z * N + x] = Water.river;
    const put = (id: number, x: number, z: number): void => {
      m.decor.set(id, {
        id,
        def: 'bench',
        fx: (x + 0.5) * TILE_FP,
        fz: (z + 0.5) * TILE_FP,
        rot: 0,
      } as never);
    };
    const banks = new BankDecor(m);
    expect(banks.changed()).toEqual([]);
    put(1, 39, 20);
    put(2, 60, 20);
    expect(banks.changed()).toEqual([[39, 20, 39, 20]]);
    expect(banks.changed()).toEqual([]);
    put(1, 43, 22);
    expect(banks.changed()).toHaveLength(2);
    m.decor.delete(1);
    expect(banks.changed()).toEqual([[43, 22, 43, 22]]);
  });
});
