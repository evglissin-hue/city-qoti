// Helpers for the tourism tests: the Town with an inn (townFixture.ts), the clock, and guests put
// straight into rooms.
import { content } from '@qoti/content';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, Guest, WorldState } from '../../src/contracts';
import { advanceTo, type SimCtx } from '../../src/turn';
import { BY_THE_INN, build, SPOTS, townFixture, type TownFixture } from './townFixture';

export { BY_THE_INN, build, SPOTS };
export type Town = TownFixture;
export const town = townFixture;

export const H = TICKS_PER_HOUR;

/** Tick of `hour`:00 on day `day` (tick 0 is 06:00 on day 0). */
export function at(day: number, hour: number, extra = 0): number {
  return day * TICKS_PER_DAY + (hour - 6) * H + extra;
}

export const goodIx = (id: string): number => content.goodIndex.get(id)!;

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
