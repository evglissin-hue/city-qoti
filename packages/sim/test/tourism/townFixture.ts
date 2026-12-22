// A Town with an inn, built directly in state on the village fixture (no test runner needed, so the
// determinism script replays it too): Town rank, renown, benches between lane A and street B (each
// with a flower bed and a lantern, so they are worth the walk) and an inn south of lane A with cider
// in its cellar.
import { content } from '@qoti/content';
import { TILE_FP } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { insertBuilding } from '../../src/state/place';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { createTickCtx, executeCommand, type SimCtx } from '../../src/turn';
import { villageFixture } from '../fixtures/village';

/** Benches between lane A and street B. */
export const SPOTS: readonly [number, number][] = [
  [44, 58],
  [50, 58],
  [56, 58],
  [44, 63],
  [50, 63],
  [56, 63],
];

/** The kit's benches, and one by the inn's door that its jug serves. */
export const BY_THE_INN: readonly [number, number][] = [...SPOTS, [47, 57]];

/** Builds a def at a tile, finished, and tells the place pass. */
export function build(s: WorldState, def: string, x: number, z: number, rot: 0 | 1 | 2 | 3 = 0): Building {
  const b = insertBuilding(s, null, content.buildingById.get(def)!, x, z, rot, 0, { site: false });
  bumpPlaceInputs(s);
  return b;
}

export interface TownFixture {
  s: WorldState;
  ctx: SimCtx;
  inn: Building;
}

/**
 * The village as a Town: rank, renown level 3, benches worth the walk and an inn at (46, 52) with
 * `cider` units to pour (`inn: false` pulls it down again, for a Town with nowhere to stay).
 */
export function townFixture(
  opts: { spots?: readonly [number, number][]; cider?: number; inn?: boolean } = {},
): TownFixture {
  const { state: s } = villageFixture();
  const ctx = createTickCtx(s);
  s.charter.rank = 'town';
  s.renown.level = 3;
  for (const [x, z] of opts.spots ?? SPOTS) {
    for (const [def, dx] of [
      ['bench', 0],
      ['flower-bed', 1],
      ['lantern', -1],
    ] as const) {
      const cmd = {
        t: 'decor.place',
        def,
        fx: (x + dx) * TILE_FP + 128,
        fz: z * TILE_FP + 128,
        rot: 0,
      } as const;
      if (!executeCommand(s, { seat: 0, seq: 1, cmd }, ctx))
        throw new Error(`no room for a ${def} at ${x + dx},${z}`);
    }
  }
  ctx.events.length = 0;
  const inn = build(s, 'inn', 46, 52);
  inn.rt!.input.fill(0);
  inn.rt!.input[content.goodIndex.get('cider')!] = opts.cider ?? 40;
  if (opts.inn === false) {
    s.buildings = s.buildings.filter((b) => b.id !== inn.id);
    bumpPlaceInputs(s);
  }
  return { s, ctx, inn };
}
