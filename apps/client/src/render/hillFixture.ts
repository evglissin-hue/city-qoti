// A small made valley for the tests of what grows on the land: a river down its middle, meadow beside it, a
// hill to the east with rock at its top.
import { MAP_SIZE, Terrain, Water } from '@qoti/sim';
import type { SwardLayers } from './sward';

const N = MAP_SIZE;
const at = (x: number, z: number): number => z * N + x;

export function hillMap(): SwardLayers & {
  terrain: Uint8Array;
  water: Uint8Array;
  tree: Uint8Array;
  road: Uint8Array;
  occupant: Int32Array;
  lot: Int32Array;
} {
  const n = N * N;
  const m = {
    terrain: new Uint8Array(n).fill(Terrain.grass),
    water: new Uint8Array(n),
    height: new Uint8Array(n),
    tree: new Uint8Array(n),
    road: new Uint8Array(n),
    occupant: new Int32Array(n),
    lot: new Int32Array(n),
  };
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      const i = at(x, z);
      m.height[i] = Math.max(1, Math.min(12, Math.floor((x - 100) / 6)));
      if (x >= 60 && x < 63) {
        m.water[i] = Water.river;
        m.terrain[i] = Terrain.water;
      } else if (x > 66 && x < 96) m.terrain[i] = Terrain.meadow;
      else if (x > 160) m.terrain[i] = Terrain.rock;
    }
  return m;
}
