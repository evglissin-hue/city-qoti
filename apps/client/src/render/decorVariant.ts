// No two alike. A piece's look (its finish, the pot it is, what somebody has planted in it) is picked from a
// hash of the place it stands on, so a row of pots or of benches is not one piece stamped, and both players
// see the same look at the same place. Nothing is saved: a look is a pure function of (kit, fx, fz).
import {
  artKitId,
  BENCH_BACKS,
  BENCH_LOOKS,
  BOARD_LOOKS,
  BOAT_LOOKS,
  DECK_LOOKS,
  FENCE_ROPE,
  GATE_IN_WALL,
  HAMMOCK_LOOKS,
  packRunLook,
  PICNIC_LOOKS,
  PLANTINGS,
  POST_LOOKS,
  POT_LOOKS,
  RUN_HANDS,
  RUN_KINDS_OF,
  SEESAW_LOOKS,
  SIGN_LOOKS,
  STORE_LOOKS,
  SWING_LOOKS,
  SWING_SEAT_LOOKS,
  TABLE_LOOKS,
  VANE_LOOKS,
} from '@qoti/art';
import { content } from '@qoti/content';
import { DECOR_ROTATIONS, TILE_FP, type DecorView, type MapReader } from '@qoti/sim';
import { placeHash } from '../state/placeHash';
import { fpToWorld } from './coords';
import { runKit, type RunPiece } from './runs';

/** How many looks what is made of a piece has (the kits read `params.variant`). Others have one. */
export const DECOR_VARIANTS: ReadonlyMap<string, number> = new Map([
  ['barrels', STORE_LOOKS],
  ['bench', BENCH_LOOKS],
  ['cafe-table', TABLE_LOOKS],
  ['crates', STORE_LOOKS],
  ['deck-chairs', DECK_LOOKS],
  ['hammock', HAMMOCK_LOOKS],
  ['notice-board', BOARD_LOOKS],
  ['picnic-blanket', PICNIC_LOOKS],
  ['planter', POT_LOOKS],
  ['rowing-boat', BOAT_LOOKS],
  ['see-saw', SEESAW_LOOKS],
  ['shop-sign', SIGN_LOOKS],
  ['signpost', POST_LOOKS],
  ['swing', SWING_LOOKS],
  ['swing-seat', SWING_SEAT_LOOKS],
  ['weathervane', VANE_LOOKS],
]);

const kitOf = (defId: string): string => {
  const def = content.decorById.get(defId);
  return def ? artKitId(def.art) : '';
};

/**
 * Pieces one corner of town has from one hand: every one of `kinds` ways of making it is picked by the
 * neighborhood it stands in, and only the finish by its own place, so the benches along a street are
 * neighbors and not a catalog.
 */
const LOCAL_KINDS: ReadonlyMap<string, number> = new Map([['bench', BENCH_BACKS]]);
/** How far a hand's work reaches, in tiles. */
const NEIGHBORHOOD = 14;

/** The number of looks of a decor def (1 when it has no variants). */
export function variantCount(defId: string): number {
  return DECOR_VARIANTS.get(kitOf(defId)) ?? 1;
}

/** The look of the piece of `defId` standing at (fx, fz): 0 to variantCount - 1. */
export function decorVariant(defId: string, fx: number, fz: number): number {
  const n = variantCount(defId);
  if (n <= 1) return 0;
  const own = placeHash(fx, fz);
  const kinds = LOCAL_KINDS.get(kitOf(defId));
  if (!kinds) return own % n;
  const cell = NEIGHBORHOOD * TILE_FP;
  const kind = placeHash(Math.floor(fx / cell), Math.floor(fz / cell), 7) % kinds;
  return kind + kinds * (own % (n / kinds));
}

/** How near water (tiles) a run counts as the waterside's. */
const WATERSIDE = 2;

/** Whether water lies within `WATERSIDE` tiles of a place. */
function byWater(map: Pick<MapReader, 'water'>, x: number, z: number): boolean {
  const [tx, tz] = [Math.floor(x), Math.floor(z)];
  for (let j = -WATERSIDE; j <= WATERSIDE; j++)
    for (let i = -WATERSIDE; i <= WATERSIDE; i++) if (map.water(tx + i, tz + j)) return true;
  return false;
}

/**
 * The look of a piece that stands in a run (a fence, a wall, a railing): the run's kind, what each end of
 * this piece does, whether a path goes over it, and a hand's difference between it and its neighbor, as
 * the one number its kit reads (`packRunLook`). The kind is picked where the run's first piece stands.
 */
export function runVariant(map: Pick<MapReader, 'road' | 'water'>, d: DecorView, run: RunPiece): number {
  // A gate is told the kind of the run it opens in.
  const kit = run.opens ?? runKit(d.def);
  const kinds = RUN_KINDS_OF.get(kit) ?? 1;
  let kind = run.run % kinds;
  if (kit === 'fence') {
    // Post and rope is the waterside's fence, and nobody else's.
    const wet = byWater(map, run.first[0], run.first[1]);
    kind = wet && run.run % 4 !== 0 ? FENCE_ROPE : run.run % FENCE_ROPE;
  }
  // Pales, rails, hurdle and rope it can be built of; anything else is stone.
  if (run.opens) kind = kit === 'fence' ? kind : GATE_IN_WALL;
  const a = (d.rot * 2 * Math.PI) / DECOR_ROTATIONS;
  const [x, z] = [fpToWorld(d.fx), fpToWorld(d.fz)];
  const roadAt = (k: number): number =>
    map.road(Math.floor(x - Math.sin(a) * k), Math.floor(z + Math.cos(a) * k));
  return packRunLook({
    left: run.left,
    right: run.right,
    kind,
    hand: placeHash(d.fx, d.fz, 3) % RUN_HANDS,
    crossed: !run.opens && kit === 'low-wall' && roadAt(0.8) > 0 && roadAt(-0.8) > 0,
  });
}

/** How many ways a def is planted (`params.planting`): it costs no draw, since the made part is the same. */
export const plantingCount = (defId: string): number => PLANTINGS[kitOf(defId)] ?? 1;

/** What somebody has planted in the piece standing at (fx, fz): 0 to plantingCount - 1. */
export function decorPlanting(defId: string, fx: number, fz: number): number {
  const n = plantingCount(defId);
  return n <= 1 ? 0 : placeHash(fx, fz, 29) % n;
}
