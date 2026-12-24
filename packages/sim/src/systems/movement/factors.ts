// The walk hook: one registry of ticks-per-tile multipliers for residents and carts, so no
// I3 track edits movement or traffic. Each returns permille of the tile's ticks (1000 = normal,
// 1300 = 30% slower); they multiply. Snow (-30%); C5D: fences and hedges for raiders only.
import type { Resident, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { townEffect } from '../effects/api';
import { snowWalk } from '../weather/effects';
import { slowedByDecor } from '../defenses/factors';

/** Who is moving: residents and carts here; raiders and wolves use the same hook in C5D. */
export type Mover =
  { kind: 'resident'; id: number } | { kind: 'cart'; id: number } | { kind: 'raider'; id: number };

export type WalkFactor = (state: WorldState, mover: Mover, tile: number) => number;

// Registry: one line per source, alphabetical by id.
// prettier-ignore
export const walkFactors: readonly [id: string, factor: WalkFactor][] = [
  ['fences-hedges', slowedByDecor],
  ['snow', snowWalk],
];

/** A porter out with a barrow (a haul, or the empty way back), whose pace is a cart's business. */
export function wheelsBarrow(r: Resident): boolean {
  return r.activity.kind === 'task' && r.activity.taskId >= 0;
}

/**
 * Ticks a cart or a barrow takes over a tile that would take it `exact`, at the pace the town's rules
 * set for both. A tile is a handful of ticks, so a tenth more pace is a tick less on some of them (by a
 * roll on the cart and the tile, the same all the way across), and the round to whole ticks it always
 * was with nothing in force.
 */
export function haulTicks(state: WorldState, id: number, tile: number, exact: number): number {
  const e = townEffect(state, 'carting');
  if (e === 0) return Math.max(1, Math.round(exact));
  const bent = (exact * 100) / (100 + e);
  const whole = Math.floor(bent);
  return Math.max(1, whole + (roll(state, 'carting', 1000, id, tile) < (bent - whole) * 1000 ? 1 : 0));
}

let extra: readonly [string, WalkFactor][] = [];

/** Tests only: runs `fn` with extra factors registered after the real ones. */
export function withWalkFactors<T>(list: readonly [string, WalkFactor][], fn: () => T): T {
  const before = extra;
  extra = [...before, ...list];
  try {
    return fn();
  } finally {
    extra = before;
  }
}

/** The product of every registered factor for this mover entering `tile`, permille. */
export function walkPermille(state: WorldState, mover: Mover, tile: number): number {
  if (walkFactors.length === 0 && extra.length === 0) return 1000;
  let p = 1000;
  for (const [, f] of walkFactors) p = Math.floor((p * f(state, mover, tile)) / 1000);
  for (const [, f] of extra) p = Math.floor((p * f(state, mover, tile)) / 1000);
  return Math.max(1, p);
}
