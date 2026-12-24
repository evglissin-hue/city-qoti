// The plants people put in, as the client draws them: which shapes each kind has, which of the garden's
// kinds it is to the crown material (gardenYear.ts), and how one is built for the valley's pools, for a
// ghost and for a portrait. A kit says what grows in it (`plantingOf`); this says how.
import {
  CLIMB_SHAPES,
  CLIPPED_SHAPES,
  HEDGE_SHAPES,
  HERBS,
  IVY,
  kitById,
  ShapeBuilder,
  type HerbId,
  type Planted,
  type Planting,
  type Sown,
} from '@qoti/art';
import { Box3, BufferGeometry, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from 'three';
import { placeHash } from '../state/placeHash';
import { grown, herbIndex } from './flora';
import { GARDEN, type GardenKind } from './gardenYear';
import type { Plant, PlantRoom } from './plants';
import { markKind } from './treeMaterial';

interface PlantKind {
  id: string;
  shade: GardenKind;
  /** Shapes it has, and out of a hundred how many stand in each (evenly when not given). */
  shapes: number;
  share?: readonly number[];
}

/** Fruit trees: four grown shapes, one still at its stake and one old as the hills. */
const GROWN: Pick<PlantKind, 'shapes' | 'share'> = { shapes: 6, share: [24, 23, 18, 20, 9, 6] };

/** What grows as big as a tree. */
const TREES: readonly PlantKind[] = [
  { id: 'apple', shade: GARDEN.apple, ...GROWN },
  { id: 'cherry', shade: GARDEN.cherry, ...GROWN },
  { id: 'clipped-box', shade: GARDEN.box, shapes: CLIPPED_SHAPES },
  { id: 'espalier', shade: GARDEN.pear, shapes: 2 },
  { id: 'pear', shade: GARDEN.pear, ...GROWN },
  { id: 'pleached', shade: GARDEN.pear, shapes: 2 },
  { id: 'plum', shade: GARDEN.plum, ...GROWN },
];

/** What stands no higher than a fence, or leans on something. */
const SHRUBS: readonly PlantKind[] = [
  { id: 'climbing-rose', shade: GARDEN.rose, shapes: CLIMB_SHAPES },
  { id: 'creeper', shade: GARDEN.creeper, shapes: CLIMB_SHAPES },
  { id: 'hedge-box', shade: GARDEN.box, shapes: HEDGE_SHAPES },
  { id: 'hedge-rose', shade: GARDEN.rose, shapes: HEDGE_SHAPES },
  { id: 'hedge-thorn', shade: GARDEN.hawthorn, shapes: HEDGE_SHAPES },
  { id: 'ivy', shade: GARDEN.ivy, shapes: IVY.shapes },
  { id: 'wisteria', shade: GARDEN.wisteria, shapes: CLIMB_SHAPES },
];

/** Camera distance (at Medium) where a plant is its far level, a little past where the near one is the same drawing. */
const FAR_FROM = 30;
const SEEN_TO = 420;

/** One pool of plants: its kinds and the vertices its rows have room for. */
export interface PlantPool {
  id: 'shrubs' | 'trees';
  kinds: readonly PlantKind[];
  room: PlantRoom;
}
export const PLANT_POOLS: readonly PlantPool[] = [
  // (`planting.test.ts` holds the kinds to the room.)
  { id: 'shrubs', kinds: SHRUBS, room: { high: 960, low: 144 } },
  { id: 'trees', kinds: TREES, room: { high: 3960, low: 560 } },
];

const KINDS = new Map(PLANT_POOLS.flatMap((p) => p.kinds.map((k) => [k.id, k] as const)));

/** A shape's name in its pool. */
export const shapeId = (id: string, shape: number): string => `${id}:${shape}`;

/** Which of its kind's shapes a plant is, by its own dice and its piece's. */
export function shapeOf(p: Planted, seed: number): number {
  if (p.shape !== undefined) return p.shape;
  const kind = KINDS.get(p.id);
  if (!kind) return 0;
  const roll = placeHash(p.seed, seed, 71);
  if (!kind.share) return roll % kind.shapes;
  let left = roll % 100;
  for (let i = 0; i < kind.shapes; i++) if ((left -= kind.share[i]!) < 0) return i;
  return 0;
}

/** A plant's own geometry in one of its shapes, marked with its kind; `solid` for a material that knows no cards. */
export function plantGeometry(
  id: string,
  shape: number,
  lod: 'high' | 'low' = 'high',
  solid = false,
): BufferGeometry | null {
  const kind = KINDS.get(id);
  const kit = kitById.get(id);
  if (!kind || !kit) return null;
  const g = kit.build({ seed: 61 + shape * 13, lod, params: { shape, ...(solid ? { solid: 1 } : {}) } });
  markKind(g, kind.shade);
  return g;
}

/** A pool's plants, a row each of its texture. */
export function poolPlants(pool: PlantPool): Plant[] {
  return pool.kinds.flatMap((kind) =>
    Array.from({ length: kind.shapes }, (_, shape): Plant => ({
      id: shapeId(kind.id, shape),
      max: SEEN_TO,
      lod: FAR_FROM,
      make: (lod) => plantGeometry(kind.id, shape, lod)!,
    })),
  );
}

const turn = new Quaternion();
const up = new Vector3(0, 1, 0);

/** Where a plant stands in its kit's own space. */
export function plantMatrix(p: Planted, out = new Matrix4()): Matrix4 {
  return out.compose(
    new Vector3(...p.at),
    turn.setFromAxisAngle(up, p.yaw),
    new Vector3(p.size * (p.stretch ?? 1), p.size, p.size),
  );
}

/**
 * The day of the year a plant sits for its portrait: a cherry in flower, an apple tree with apples on it.
 * Anything else is seen in high summer.
 */
const PORTRAIT_DAYS: Readonly<Record<string, number>> = {
  apple: 12.75,
  cherry: 2.5,
  pear: 12.75,
  plum: 10.75,
};
const SUMMER = 8.5;

export const portraitDay = (planting: Planting): number =>
  PORTRAIT_DAYS[planting.woody[0]?.id ?? ''] ?? SUMMER;

/** A kit's plants each with its own geometry, in the kit's space, for a picture of it: every kind at its plainest. */
export function portraitPlants(planting: Planting): { geometry: BufferGeometry; matrix: Matrix4 }[] {
  return planting.woody.flatMap((p) => {
    const geometry = plantGeometry(p.id, p.shape ?? 0);
    return geometry ? [{ geometry, matrix: plantMatrix(p) }] : [];
  });
}

/** The room the flowers that are up on a day take, in the kit's space (empty when none is). */
export function sownBounds(sown: readonly Sown[], day: number): Box3 {
  const box = new Box3();
  const at = new Vector3();
  for (const p of sown) {
    const herb = HERBS[herbIndex(p.herb as HerbId)];
    const high = herb ? herb.tall * p.size * grown(herb.id, day) : 0;
    if (high < 0.02) continue;
    // (A card is as wide as it is high, and the plant on it a good deal less.)
    box.expandByPoint(at.set(p.at[0] - high * 0.3, p.at[1], p.at[2] - high * 0.3));
    box.expandByPoint(at.set(p.at[0] + high * 0.3, p.at[1] + high * 0.9, p.at[2] + high * 0.3));
  }
  return box;
}

/** The flowers of a high summer's day as a spindle each, in the color they leave from afar. */
function ghostFlowers(sown: readonly Sown[]): BufferGeometry[] {
  const up = sown.flatMap((p) => {
    const herb = HERBS[herbIndex(p.herb as HerbId)];
    return herb && grown(herb.id, SUMMER) > 0.5 ? [{ herb, p }] : [];
  });
  if (!up.length) return [];
  const s = new ShapeBuilder();
  for (const { herb, p } of up) {
    const high = herb.tall * p.size;
    s.blob(p.at[0], p.at[1] + high * 0.5, p.at[2], high * 0.3, high * 0.5, high * 0.3, herb.tint, 0);
  }
  return [s.build()];
}

/**
 * A kit's plants as plain lumps in one geometry, for a ghost's material (positions, normals and colors
 * only), or null for a kit with none. Which shape a tree will have is its place's say, so a ghost shows the
 * plainest.
 */
export function ghostPlants(planting: Planting): BufferGeometry | null {
  const parts = [
    ...planting.woody.flatMap((p) => {
      const g = plantGeometry(p.id, p.shape ?? 0, 'high', true);
      return g ? [g.applyMatrix4(plantMatrix(p))] : [];
    }),
    ...ghostFlowers(planting.sown),
  ];
  if (!parts.length) return null;
  const out = new BufferGeometry();
  for (const name of ['position', 'normal', 'color'] as const) {
    const total = parts.reduce((n, g) => n + g.getAttribute(name).array.length, 0);
    const all = new Float32Array(total);
    let o = 0;
    for (const g of parts) {
      all.set(g.getAttribute(name).array as Float32Array, o);
      o += g.getAttribute(name).array.length;
    }
    out.setAttribute(name, new Float32BufferAttribute(all, 3));
  }
  for (const g of parts) g.dispose();
  return out;
}
