// Where the land's own pieces stand (kits/land.ts): the beds of rock on the hill's outcrops, all of them
// running the one way the valley's rock lies; scree under a steep place; a boulder in a meadow that nobody has
// ever moved; anthills in turf no plow has been over. Pure, from the map and a hash of the tile, and all of
// it gives way to what is built, sown or trodden.
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { hash2 } from './coords';
import { hayAmount } from './patchwork';
import { RIM_TILES } from './surface';
import { homeDistance, mownAmount, patch, STRIKE, type Sward } from './sward';

const N = MAP_SIZE;

export interface LandLayers {
  terrain: ArrayLike<number>;
  water: ArrayLike<number>;
  height: ArrayLike<number>;
  tree: ArrayLike<number>;
  road: ArrayLike<number>;
  occupant: ArrayLike<number>;
  lot?: ArrayLike<number>;
}

export interface LandPiece {
  kit: 'anthill' | 'field-stone' | 'haycock' | 'outcrop' | 'scree' | 'standing-stone' | 'swath';
  x: number;
  z: number;
  yaw: number;
  scale: number;
  /** The draw of its shape (0 to 1). */
  lot: number;
}

/** The turn that lays a piece's length along the strike, its beds dipping one way everywhere. */
export const STRIKE_YAW = Math.atan2(-STRIKE[1], STRIKE[0]);

/** How far from a piece's middle the ground must be nobody's, in tiles. */
const CLEAR = 1;

/** The pieces that stand on a tile (by their middles). */
export function landAt(
  L: LandLayers,
  sward: Sward,
  x: number,
  z: number,
  decor: ReadonlySet<number>,
): LandPiece[] {
  const i = z * N + x;
  const out: LandPiece[] = [];
  if (Math.min(x, z, N - 1 - x, N - 1 - z) < RIM_TILES + 1) return out;
  const t = L.terrain[i]!;
  if (t === Terrain.field || t === Terrain.water || t === Terrain.forestFloor || t === Terrain.sand)
    return out;
  const h = (salt: number): number => hash2(x, z, salt);
  const stone = sward.stone[i]!;
  // Most tiles have nothing: ask the dice before the neighbors.
  const bed = stone > 0.3 && h(1101) < 0.02 + 0.075 * stone;
  const boulder = h(1102) < 0.0028 + 0.034 * stone * stone;
  const old = !bed && !boulder && stone < 0.2 && h(1103) < 0.16 * smoothstep(0.62, 0.8, patch(x, z, 8, 1104));
  if (!bed && !boulder && !old) return out;
  for (let dz = -CLEAR; dz <= CLEAR; dz++)
    for (let dx = -CLEAR; dx <= CLEAR; dx++) {
      const j = i + dz * N + dx;
      if (L.water[j] || L.road[j] || L.occupant[j] || L.lot?.[j] || L.tree[j] || decor.has(j)) return out;
      if (L.terrain[j] === Terrain.field) return out;
    }
  if (mownAmount(homeDistance(L.occupant, x, z)) > 0.05) return out;
  const px = x + 0.2 + h(1105) * 0.6;
  const pz = z + 0.2 + h(1106) * 0.6;
  if (bed) {
    out.push({
      kit: 'outcrop',
      x: px,
      z: pz,
      yaw: STRIKE_YAW + (h(1107) - 0.5) * 0.24,
      scale: 0.8 + 0.75 * h(1108) * (0.45 + 0.55 * stone),
      lot: h(1109),
    });
    // What has come off it lies below.
    if (h(1110) < 0.5) {
      const [sx, sz] = [-STRIKE[1], STRIKE[0]];
      const down = 0.62 + 0.2 * h(1111);
      out.push({
        kit: 'scree',
        x: px - sx * down,
        z: pz - sz * down,
        yaw: STRIKE_YAW + Math.PI + (h(1112) - 0.5) * 0.5,
        scale: 0.8 + 0.5 * h(1113),
        lot: h(1114),
      });
    }
  } else if (boulder) {
    const upright = stone < 0.2 && h(1115) < 0.09;
    out.push({
      kit: upright ? 'standing-stone' : 'field-stone',
      x: px,
      z: pz,
      yaw: h(1116) * Math.PI * 2,
      scale: upright ? 1 + 0.3 * h(1117) : 0.6 + 0.8 * h(1117) * h(1118),
      lot: h(1119),
    });
  } else if (old && t === Terrain.grass && hayAmount(x, z) < 0.05) {
    out.push({
      kit: 'anthill',
      x: px,
      z: pz,
      yaw: h(1120) * Math.PI * 2,
      scale: 0.75 + 0.5 * h(1121),
      lot: h(1122),
    });
  }
  return out;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
