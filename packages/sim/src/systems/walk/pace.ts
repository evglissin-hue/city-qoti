// Where a walk is (docs/spec/23-two-at-the-table.md, 3): a pure function of its way and the tick, so both
// screens agree with nothing sent, and a save in the middle goes on from the very step. The client asks it
// with a part of a tick in between.
import { WALK } from '@qoti/content';
import type { Walk } from '../../contracts';

/** The step of the way the walk is at, in tiles and parts of one: 0 at the start, the last at the end. */
export function walkStep(w: Pick<Walk, 'since' | 'way'>, tick: number): number {
  if (w.since < 0 || w.way.length < 2) return 0;
  return Math.max(0, Math.min(w.way.length - 1, (tick - w.since) / WALK.pace));
}

/** The tick it comes to the end of its way. */
export function walkArrives(w: Pick<Walk, 'since' | 'way'>): number {
  return w.since + (w.way.length - 1) * WALK.pace;
}

/** Ticks since a walker came in, never below 0 (they catch up over the first of them). */
export function walkerSince(w: Pick<Walk, 'since' | 'way'>, from: number, tick: number): number {
  return Math.max(0, tick - (w.since + from * WALK.pace));
}
