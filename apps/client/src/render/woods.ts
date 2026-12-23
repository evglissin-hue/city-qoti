// The woods as a place, worked out from the map and a hash of the tile, never sim state, so both seats see
// one valley: where a tile stands among the trees, which of its species' shapes a tree there has grown
// into, where a dead one is still standing, and what grows and lies on the ground of the wood and round its
// edge. Pure, and all of it here; the layers that draw it are `layers/trees.ts` and `layers/woodland.ts`.
import { GROWN_SHAPES, SHAPE, type TreeShape } from '@qoti/art';
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { hash2 } from './coords';
import { homeDistance, mownAmount, patch } from './ground';
import { treeDefAt } from './treeTable';

/** One grown tree in this many is a veteran. */
export const VETERAN_ONE_IN = 30;
/** One bare tile in this many, in the deep of a wood, has a dead tree still standing on it. */
export const SNAG_ONE_IN = 45;

/** Where a tile stands among the trees. */
export interface Standing {
  /** How deep in a wood: 0 alone or at the very rim to 1 in the heart of one. */
  deep: number;
  /** How much at an edge it is (0 to 1), and the way out of the wood from there (unit, or zero). */
  edge: number;
  ox: number;
  oz: number;
  /** Trees within `FEEL` tiles. */
  trees: number;
}

/** How far a tree feels its neighbors, in tiles. */
export const FEEL = 3;

const inMap = (x: number, z: number): boolean => x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE;

/** Where a tile stands among the trees, from the tree layer alone. */
export function standing(tree: ArrayLike<number>, x: number, z: number): Standing {
  let n = 0;
  let sx = 0;
  let sz = 0;
  for (let dz = -FEEL; dz <= FEEL; dz++)
    for (let dx = -FEEL; dx <= FEEL; dx++) {
      if ((!dx && !dz) || !inMap(x + dx, z + dz) || !tree[(z + dz) * MAP_SIZE + x + dx]) continue;
      n++;
      sx += dx;
      sz += dz;
    }
  if (n < 4) return { deep: 0, edge: 0, ox: 0, oz: 0, trees: n };
  // Its neighbors' middle lies to one side of a tree at an edge, and round a tree in the wood.
  const off = Math.hypot(sx, sz) / n;
  const edge = Math.min(1, Math.max(0, (off - 0.35) / 0.9));
  const share = n / ((FEEL * 2 + 1) ** 2 - 1);
  return {
    deep: Math.min(1, Math.max(0, (share - 0.3) / 0.38)) * (1 - 0.7 * edge),
    edge,
    ox: off > 0.05 ? -sx / n / off : 0,
    oz: off > 0.05 ? -sz / n / off : 0,
    trees: n,
  };
}

/** The shape a grown tree has for where it stands (`SHAPE`), and now and then a veteran's. */
export function shapeAt(at: Standing, x: number, z: number): TreeShape {
  if (hash2(x, z, 71) < 1 / VETERAN_ONE_IN) return SHAPE.veteran;
  const h = hash2(x, z, 7);
  if (at.edge > 0.45)
    return h < 0.62 ? SHAPE.edge : h < 0.78 ? SHAPE.round : h < 0.9 ? SHAPE.open : SHAPE.odd;
  if (at.deep < 0.12) return h < 0.58 ? SHAPE.open : h < 0.86 ? SHAPE.round : SHAPE.odd;
  const tall = 0.18 + 0.5 * at.deep;
  return h < tall ? SHAPE.tall : h < tall + 0.24 ? SHAPE.round : h < tall + 0.38 ? SHAPE.odd : SHAPE.open;
}

/** Grown shapes a species is drawn in: its five, and its veteran. */
export const TREE_SHAPES = GROWN_SHAPES + 1;

/** Where on its tile a tree's foot is: off the middle, and an edge tree a little back into its wood. */
export function trunkAt(at: Standing, x: number, z: number): [number, number] {
  return [
    x + 0.5 + (hash2(x, z, 1) - 0.5) * 0.56 - at.ox * at.edge * 0.1,
    z + 0.5 + (hash2(x, z, 2) - 0.5) * 0.56 - at.oz * at.edge * 0.1,
  ];
}

/** The map's layers the woods are read from. */
export interface WoodLayers {
  tree: ArrayLike<number>;
  terrain: ArrayLike<number>;
  water: ArrayLike<number>;
  road: ArrayLike<number>;
  occupant: ArrayLike<number>;
  lot?: ArrayLike<number>;
}

/** Whether a tile is the wood's own: dry, unbuilt, no way over it, no plot, no field, no bare mountain. */
export function wild(L: WoodLayers, x: number, z: number): boolean {
  if (!inMap(x, z)) return false;
  const i = z * MAP_SIZE + x;
  const t = L.terrain[i]!;
  return (
    !L.water[i] &&
    !L.road[i] &&
    !L.occupant[i] &&
    !L.lot?.[i] &&
    t !== Terrain.field &&
    t !== Terrain.water &&
    t !== Terrain.mountain
  );
}

/** Whether a dead tree stands on this tile: only in the deep of a wood, on ground nobody uses. */
export function snagAt(L: WoodLayers, x: number, z: number, at?: Standing): boolean {
  if (L.tree[z * MAP_SIZE + x] || hash2(x, z, 81) >= 1 / SNAG_ONE_IN) return false;
  if ((at ?? standing(L.tree, x, z)).deep < 0.5) return false;
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) if (!wild(L, x + dx, z + dz)) return false;
  return true;
}

/**
 * Whether light comes down on this tile through a hole in the wood's roof, as a shaft when the sun is low
 * (`woodShafts.ts`): a bare tile well inside a wood, with trees standing round it.
 */
export function shaftAt(L: WoodLayers, x: number, z: number): boolean {
  if (!inMap(x, z) || L.tree[z * MAP_SIZE + x] || L.water[z * MAP_SIZE + x] || L.occupant[z * MAP_SIZE + x])
    return false;
  if (hash2(x, z, 91) >= 0.3) return false;
  const at = standing(L.tree, x, z);
  return at.deep > 0.22 && at.trees > 12;
}

/** One thing on the wood's ground. */
export interface WoodThing {
  /** Its art kit, and for litter the kind of tree it fell from (`tkind`, treeMaterial.ts). */
  kit: string;
  shade?: number;
  /** A particular one of its shapes; else a hash picks. */
  variant?: number;
  x: number;
  z: number;
  yaw: number;
  scale: number;
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How far out from the last tree the wood's mantle of shrubs and tall flowers reaches, in tiles. */
export const MANTLE = 3;
/** The fungi's kinds, as `wood-fungi` numbers its shapes. */
const FUNGI = { agaric: 0, cep: 1, chanterelle: 2 } as const;

/**
 * What grows and lies on one tile of a wood, or of the ground before its edge.
 *
 * Under the crowns: litter by the trees overhead (needles or leaves), moss, ferns, bluebells and fungi,
 * each in drifts of its own; on bare ground there a log, a stump, or in a clearing bracken and foxgloves.
 * Outside, a mantle that thins over `MANTLE` tiles, tall shrubs first, then bramble and bracken, foxgloves
 * last, in bays with the grass running in between them. By a road, a plot or a field nothing tall stands,
 * and where the town mows there is only what the trees drop.
 */
export function woodlandAt(L: WoodLayers, x: number, z: number): WoodThing[] {
  if (!wild(L, x, z)) return [];
  const at = standing(L.tree, x, z);
  if (at.trees < 4) return [];
  const out: WoodThing[] = [];
  const i = z * MAP_SIZE + x;
  const h = (salt: number): number => hash2(x, z, salt);
  const own = L.tree[i]!;
  const [tx, tz] = trunkAt(at, x, z);
  const put = (kit: string, px: number, pz: number, salt: number, scale: number, more?: Partial<WoodThing>) =>
    out.push({ kit, x: px, z: pz, yaw: h(salt) * Math.PI * 2, scale, ...more });
  /** A place on the tile, clear of the trunk that stands on it. */
  const spot = (salt: number): [number, number] => {
    if (!own) return [x + 0.1 + h(salt) * 0.8, z + 0.1 + h(salt + 1) * 0.8];
    const a = h(salt) * Math.PI * 2;
    const d = 0.3 + h(salt + 1) * 0.26;
    return [tx + Math.cos(a) * d, tz + Math.sin(a) * d];
  };
  let close = 0;
  let needles = 0;
  let tended = false;
  /** The trees overhead, for whose leaves these are. */
  const over: number[] = [];
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!inMap(x + dx, z + dz)) continue;
      const j = (z + dz) * MAP_SIZE + x + dx;
      if (L.road[j] || L.occupant[j] || L.lot?.[j] || L.terrain[j] === Terrain.field) tended = true;
      const def = treeDefAt(L.tree[j]!);
      if (!def) continue;
      close++;
      over.push(def.shade);
      if (def.litter === 'needle') needles++;
    }
  const mown = mownAmount(homeDistance(L.occupant, x, z));
  const pines = close ? needles / close : 0;
  const under = close >= 3 || (own > 0 && close >= 2);
  if (under) {
    const fell = (k: number): number => over[Math.floor(h(k) * over.length)]!;
    if (h(301) < (0.5 + 0.45 * at.deep) * (1 - 0.5 * mown))
      put('litter', x + 0.2 + h(302) * 0.6, z + 0.2 + h(303) * 0.6, 304, 1 + h(305) * 0.45, {
        shade: fell(306),
      });
    if (h(307) < 0.5 * at.deep)
      put('litter', x + h(308), z + h(309), 310, 0.8 + h(311) * 0.4, { shade: fell(312) });
  }
  // The lawns' trees have only that; and nobody lets a bramble in at the garden.
  if (mown > 0.45) return out;
  if (under) {
    const moss = smooth(0.42, 0.74, patch(x, z, 3.5, 321)) * (pines > 0.5 ? 0.95 : 0.4);
    if (h(322) < moss * (0.35 + 0.65 * at.deep)) put('wood-moss', ...spot(323), 325, 0.9 + h(326) * 0.7);
    const fern = smooth(0.4, 0.68, patch(x, z, 5, 331)) * (pines > 0.5 ? 0.35 : 0.9);
    if (h(332) < fern) put('wood-fern', ...spot(333), 335, 0.85 + h(336) * 0.6);
    if (h(337) < fern * 0.45) put('wood-fern', ...spot(338), 340, 0.7 + h(341) * 0.5);
    const bells = pines < 0.4 ? smooth(0.48, 0.64, patch(x, z, 8, 351)) : 0;
    for (let k = 0; k < 3; k++)
      if (h(352 + k * 5) < bells * (0.95 - k * 0.25))
        put('bluebells', ...spot(353 + k * 5), 355 + k * 5, 0.9 + h(356 + k * 5) * 0.5);
    if (h(371) < 0.055) {
      const by = over[Math.floor(h(372) * over.length)]!;
      const variant = by === 1 || by === 2 ? FUNGI.agaric : by === 0 ? FUNGI.cep : FUNGI.chanterelle;
      put('wood-fungi', ...spot(373), 375, 0.9 + h(376) * 0.6, { variant });
    }
  }
  if (tended) {
    // By a path, only what bends out of the way.
    if (!under && at.edge > 0.4 && h(381) < 0.22) put('foxglove', ...spot(382), 384, 0.85 + h(385) * 0.3);
    return out;
  }
  if (own) {
    // A boulder a root has run over, on the emptiest side of an old tree's foot.
    if (at.deep > 0.35 && h(391) < 0.014) {
      const free = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ].find(([dx, dz]) => wild(L, x + dx!, z + dz!) && !L.tree[(z + dz!) * MAP_SIZE + x + dx!]);
      if (free)
        out.push({
          kit: 'root-boulder',
          x: tx,
          z: tz,
          yaw: Math.atan2(-free[1]!, free[0]!),
          scale: 1 + h(392) * 0.4,
        });
    } else if (at.edge > 0.4 && h(393) < 0.62) {
      // On the light's side of the last trees.
      const px = tx + at.ox * (0.36 + h(394) * 0.16) + at.oz * (h(395) - 0.5) * 0.5;
      const pz = tz + at.oz * (0.36 + h(394) * 0.16) - at.ox * (h(395) - 0.5) * 0.5;
      const k = h(396);
      put(
        k < 0.34 ? 'bramble' : k < 0.62 ? 'bracken' : k < 0.8 ? 'foxglove' : 'wood-fern',
        px,
        pz,
        397,
        0.8 + h(398) * 0.35,
      );
    }
    return out;
  }
  if (snagAt(L, x, z, at)) return out;
  if (at.deep > 0.3) {
    // Bare ground in the wood.
    if (h(401) < 0.085 && close >= 2) {
      const open = (dx: number, dz: number): boolean =>
        !L.tree[(z + dz) * MAP_SIZE + x + dx] && !L.tree[(z - dz) * MAP_SIZE + x - dx];
      const way = open(1, 0) ? 0 : open(0, 1) ? Math.PI / 2 : open(1, 1) ? -Math.PI / 4 : Math.PI / 4;
      out.push({
        kit: 'mossy-log',
        x: x + 0.5,
        z: z + 0.5,
        yaw: way + (h(402) - 0.5) * 0.4,
        scale: 0.85 + h(403) * 0.4,
      });
      return out;
    }
    if (h(404) < 0.05) {
      put('wood-stump', x + 0.3 + h(405) * 0.4, z + 0.3 + h(406) * 0.4, 407, 0.85 + h(408) * 0.4);
      return out;
    }
    if (close <= 3) {
      if (h(411) < 0.6) put('bracken', ...spot(412), 414, 0.9 + h(415) * 0.4);
      if (h(416) < 0.36) put('foxglove', ...spot(417), 419, 0.9 + h(420) * 0.3);
      if (h(421) < 0.16) put('bramble', ...spot(422), 424, 0.9 + h(425) * 0.3);
    }
    return out;
  }
  // The mantle: how far the nearest tree is, and whether this stretch of the edge is a bay of grass.
  let far = MANTLE + 1;
  for (let dz = -MANTLE; dz <= MANTLE; dz++)
    for (let dx = -MANTLE; dx <= MANTLE; dx++)
      if (inMap(x + dx, z + dz) && L.tree[(z + dz) * MAP_SIZE + x + dx])
        far = Math.min(far, Math.max(Math.abs(dx), Math.abs(dz)));
  if (far > MANTLE || at.edge < 0.25) return out;
  // In clumps, the smaller and the farther between the farther out they stand.
  const thick =
    smooth(0.28, 0.54, patch(x, z, 5, 431)) *
    smooth(0.12 + far * 0.13, 0.34 + far * 0.13, patch(x, z, 2.3, 430));
  const share = [0.95, 0.8, 0.55][far - 1]! * thick;
  if (h(432) >= share) return out;
  // Nearer the trees by a little than the tile's middle, and off any line.
  const px = x + 0.5 - at.ox * 0.16 + (h(433) - 0.5) * 0.6;
  const pz = z + 0.5 - at.oz * 0.16 + (h(434) - 0.5) * 0.6;
  // Each stretch leans to one shrub, as they do where one has seeded the next.
  const k = Math.min(0.999, h(435) * 0.6 + patch(x, z, 6, 436) * 0.4);
  const kit =
    far === 1
      ? k < 0.3
        ? 'hazel'
        : k < 0.5
          ? 'bramble'
          : k < 0.68
            ? 'hawthorn'
            : k < 0.84
              ? 'bracken'
              : 'foxglove'
      : far === 2
        ? k < 0.34
          ? 'bramble'
          : k < 0.62
            ? 'bracken'
            : k < 0.72
              ? 'hawthorn'
              : 'foxglove'
        : k < 0.55
          ? 'bracken'
          : 'foxglove';
  put(kit, px, pz, 437, (kit === 'hazel' || kit === 'hawthorn' ? 0.95 : 0.85) + h(438) * 0.4);
  // Flowers and fern at the shrub's foot.
  if (far < 3 && h(441) < 0.4)
    put(h(442) < 0.5 ? 'foxglove' : 'bracken', ...spot(443), 445, 0.75 + h(446) * 0.3);
  return out;
}
