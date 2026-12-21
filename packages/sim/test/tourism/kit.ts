// A Town with an inn for the tourism tests: the village fixture at Town rank with renown, benches
// between lane A and street B (each with a flower bed and a lantern, so they are worth the walk), and
// an inn south of lane A with cider in its cellar.
import { content } from '@qoti/content';
import { expect } from 'vitest';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TILE_FP } from '../../src/constants';
import type { Building, Guest, WorldState } from '../../src/contracts';
import { insertBuilding } from '../../src/state/place';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { advanceTo, createTickCtx, executeCommand, type SimCtx } from '../../src/turn';
import { villageFixture } from '../fixtures/village';

export const H = TICKS_PER_HOUR;

/** Benches between lane A and street B. */
export const SPOTS: readonly [number, number][] = [
  [44, 58],
  [50, 58],
  [56, 58],
  [44, 63],
  [50, 63],
  [56, 63],
];

/** Tick of `hour`:00 on day `day` (tick 0 is 06:00 on day 0). */
export function at(day: number, hour: number, extra = 0): number {
  return day * TICKS_PER_DAY + (hour - 6) * H + extra;
}

export const goodIx = (id: string): number => content.goodIndex.get(id)!;

/** Builds a def at a tile, finished, and tells the place pass. */
export function build(s: WorldState, def: string, x: number, z: number, rot: 0 | 1 | 2 | 3 = 0): Building {
  const b = insertBuilding(s, null, content.buildingById.get(def)!, x, z, rot, 0, { site: false });
  bumpPlaceInputs(s);
  return b;
}

export interface Town {
  s: WorldState;
  ctx: SimCtx;
  inn: Building;
}

/**
 * The village as a Town: rank, renown level 3, benches worth the walk and an inn at (46, 52) with
 * `cider` units to pour.
 */
export function town(
  opts: { spots?: readonly [number, number][]; cider?: number; inn?: boolean } = {},
): Town {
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
      const ok = executeCommand(
        s,
        {
          seat: 0,
          seq: 1,
          cmd: { t: 'decor.place', def, fx: (x + dx) * TILE_FP + 128, fz: z * TILE_FP + 128, rot: 0 },
        },
        ctx,
      );
      expect(ok, `${def} at ${x + dx},${z}`).toBe(true);
    }
  }
  ctx.events.length = 0;
  const inn = build(s, 'inn', 46, 52);
  inn.rt!.input.fill(0);
  inn.rt!.input[goodIx('cider')] = opts.cider ?? 40;
  if (opts.inn === false) {
    s.buildings = s.buildings.filter((b) => b.id !== inn.id);
    bumpPlaceInputs(s);
  }
  return { s, ctx, inn };
}

/** Runs the sim (empty turns) until tick `t`, dropping events. */
export function runTo(s: WorldState, ctx: SimCtx, t: number, each?: () => void): void {
  while (s.tick < t) {
    advanceTo(s, s.lastTurn + 1, ctx);
    ctx.events.length = 0;
    each?.();
  }
}

/** Puts `n` guests in an inn's rooms, arrived on `day` for `nights`. */
export function lodge(s: WorldState, inn: Building, n: number, day: number, nights = 3): Guest[] {
  const out: Guest[] = [];
  for (let k = 0; k < n; k++) {
    const g: Guest = { id: s.tourism.next++, inn: inn.id, arrived: day, nights, stops: [] };
    s.tourism.guests.push(g);
    out.push(g);
  }
  return out;
}
