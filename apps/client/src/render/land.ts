// Where the land's own pieces stand (kits/land.ts): the long broken steps the hill's rock makes in the turf
// (ledges.ts) and the scree that has run out below them; a boulder in a meadow that nobody has ever moved;
// anthills in turf no plow has been over. Pure, from the map and a hash of the tile, and all of
// it gives way to what is built, sown or trodden.
import { LEDGE_HALF } from '@qoti/art';
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { hash2 } from './coords';
import { hayAmount } from './patchwork';
import { RIM_TILES } from './surface';
import { homeDistance, mownAmount, patch, type Sward } from './sward';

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
  kit: 'anthill' | 'field-stone' | 'haycock' | 'ledge' | 'scree' | 'standing-stone' | 'swath';
  x: number;
  z: number;
  yaw: number;
  scale: number;
  /** The draw of its shape (0 to 1). */
  lot: number;
  /** How far it is sunk in the ground (tiles, none when left out). */
  sink?: number;
}

/** How high a ledge's face stands at a scale of one (kits/land.ts). */
const LEDGE_TALL = 0.3;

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
  const clear = (tx: number, tz: number): boolean => {
    if (Math.min(tx, tz, N - 1 - tx, N - 1 - tz) < CLEAR) return false;
    for (let dz = -CLEAR; dz <= CLEAR; dz++)
      for (let dx = -CLEAR; dx <= CLEAR; dx++) {
        const j = (tz + dz) * N + tx + dx;
        if (L.water[j] || L.road[j] || L.occupant[j] || L.lot?.[j] || L.tree[j] || decor.has(j)) return false;
        if (L.terrain[j] === Terrain.field) return false;
      }
    return mownAmount(homeDistance(L.occupant, tx, tz)) <= 0.05;
  };
  const ledges = sward.ledges.get(i);
  for (const l of ledges ?? []) {
    // Clear from end to end.
    const [c, s] = [Math.cos(l.yaw), Math.sin(l.yaw)];
    const half = LEDGE_HALF * l.scale * 0.9;
    let free = true;
    for (const d of [-1, -0.5, 0, 0.5, 1])
      free &&= clear(Math.floor(l.x + c * half * d), Math.floor(l.z - s * half * d));
    if (!free) continue;
    out.push({
      kit: 'ledge',
      x: l.x,
      z: l.z,
      yaw: l.yaw,
      scale: l.scale,
      lot: l.lot,
      sink: l.sink * LEDGE_TALL * l.scale,
    });
    // What has come off a step that stands clear lies below it, and has run farther below a tall one.
    if (l.sink > 0.2) continue;
    for (const [k, far] of [0.7, 1.45].entries()) {
      const g = (salt: number): number => hash2(x * 2 + k, z, salt);
      if (g(1110) > (k ? 0.75 * (l.scale - 0.7) : 0.8)) continue;
      const down = (far + 0.25 * g(1111)) * (0.45 + 0.55 * l.scale);
      const aside = (g(1112) - 0.5) * half;
      out.push({
        kit: 'scree',
        x: l.x - s * down + c * aside,
        z: l.z - c * down - s * aside,
        yaw: l.yaw + Math.PI + (g(1113) - 0.5) * 0.8,
        scale: (k ? 1 : 0.8) + 0.6 * g(1114) * l.scale,
        lot: g(1115),
      });
    }
  }
  if (ledges) return out;
  // Most tiles have nothing: ask the dice before the neighbors.
  const boulder = h(1102) < 0.0028 + 0.03 * stone * stone;
  const old = !boulder && stone < 0.2 && h(1103) < 0.16 * smoothstep(0.62, 0.8, patch(x, z, 8, 1104));
  if ((!boulder && !old) || !clear(x, z)) return out;
  const px = x + 0.2 + h(1105) * 0.6;
  const pz = z + 0.2 + h(1106) * 0.6;
  if (boulder) {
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
