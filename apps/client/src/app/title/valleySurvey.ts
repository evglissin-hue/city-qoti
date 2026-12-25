// The County's survey of a valley on offer: what there is of it within a walk of the hall, in marks out of five.
// Counted from that very valley (the worker that paints its map has it in hand), so two of a kind can differ, and a
// card never says more than the ground does. Pure, so it is tested without a worker.
import {
  Deposit,
  FIELD_GOOD_FERTILITY,
  MAP_SIZE,
  TREE_MATURE,
  treeStage,
  Water,
  type GeneratedValley,
} from '@qoti/sim';

/** What is surveyed, in the order it is read out. */
export const SURVEYED = ['water', 'soil', 'woods', 'stone', 'room'] as const;
export type Surveyed = (typeof SURVEYED)[number];
/** Marks from one to five for each. */
export type ValleySurvey = Readonly<Record<Surveyed, number>>;

/** Tiles from the hall that count as within a walk. */
export const WALK = 40;

/** What each mark after the first takes, in tiles: set so that an ordinary valley mostly gets two or three. */
const MARKS: Readonly<Record<Surveyed, readonly [number, number, number, number]>> = {
  water: [150, 245, 320, 440],
  soil: [800, 1600, 2800, 4500],
  woods: [800, 1300, 1750, 2300],
  stone: [90, 180, 360, 800],
  room: [1700, 2200, 2700, 3200],
};

/** Soil a farm does best on: half as good again as what will do. */
const RICH = Math.round(FIELD_GOOD_FERTILITY * 1.75);
/** Ground this high or lower is level enough to build a street on. */
const LOW = 2;

/** The tiles of each thing within a walk of the hall. */
export function measure(valley: GeneratedValley): Record<Surveyed, number> {
  const { map } = valley;
  const { startArea } = valley.meta;
  const cx = (startArea[0] + startArea[2]) / 2;
  const cz = (startArea[1] + startArea[3]) / 2;
  const out: Record<Surveyed, number> = { water: 0, soil: 0, woods: 0, stone: 0, room: 0 };
  for (let z = 0; z < MAP_SIZE; z++)
    for (let x = 0; x < MAP_SIZE; x++) {
      if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > WALK) continue;
      const i = z * MAP_SIZE + x;
      if (map.water[i] !== Water.none) {
        out.water++;
        continue;
      }
      const tree = map.tree[i]!;
      if (map.fertility[i]! >= RICH) out.soil++;
      if (tree && treeStage(tree) >= TREE_MATURE) out.woods++;
      if (map.deposit[i] === Deposit.stone || map.deposit[i] === Deposit.clay) out.stone++;
      if (!tree && map.height[i]! <= LOW) out.room++;
    }
  return out;
}

/** The survey: how many marks each of them earns. */
export function surveyOf(valley: GeneratedValley): ValleySurvey {
  const tiles = measure(valley);
  const mark = (k: Surveyed) => 1 + MARKS[k].filter((least) => tiles[k] >= least).length;
  return {
    water: mark('water'),
    soil: mark('soil'),
    woods: mark('woods'),
    stone: mark('stone'),
    room: mark('room'),
  };
}
