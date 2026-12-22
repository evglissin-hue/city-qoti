// The era's turn as the client shows it (docs/spec/18-eras.md, The era moment). The sim turns the
// era the hour the Town Charter's trial is judged, usually in the small hours; the title card shows
// then, and everything else waits for one evening, the first dusk the lamps are lit after it: the
// gas light, the fireworks, the warmer grade and the music's turn. Everything here is pure in the
// Mirror's views (the era and its Chronicle entry) and the tick, so both seats and a seat that
// joins later see the same evening.
import { content, type Era } from '@qoti/content';
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type EraView } from '@qoti/sim';

export const ERA_ORDER: readonly Era[] = ['old', 'steam', 'bright'];

/** The era before `era` (the Old Age's is itself). */
export function eraBefore(era: Era): Era {
  return ERA_ORDER[Math.max(0, ERA_ORDER.indexOf(era) - 1)]!;
}

/** What the era's turn is read from (the Mirror satisfies it). */
export interface EraSource {
  readonly era: { readonly value: Pick<EraView, 'era' | 'since'> | null };
  readonly chronicle?: { readonly value: readonly { readonly kind: string; readonly tick: number }[] };
}

/** The Chronicle entry the era's turn writes (the sim's `turnEra`). */
export const ERA_BEGAN = 'era-began';

/** The sim's day index at a tick (days turn at midnight; tick 0 is 06:00 on day 0). */
export const dayOfTick = (tick: number): number =>
  Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
const turnTicks = new WeakMap<object, number>();

/**
 * The tick the valley's era turned, or null in the Old Age: its Chronicle entry's tick (the entry is
 * written in the tick the era turns, and a seat that joins later has it in its snapshot), else the
 * midnight that began its day. Remembered by the era view it was read for.
 */
export function eraTurnTick(src: EraSource): number | null {
  const era = src.era.value;
  if (!era || era.era === 'old') return null;
  const known = turnTicks.get(era);
  if (known !== undefined) return known;
  let turned = era.since * TICKS_PER_DAY - START_HOUR * TICKS_PER_HOUR;
  const entries = src.chronicle?.value ?? [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i]!;
    if (e.kind === ERA_BEGAN && dayOfTick(e.tick) === era.since) {
      turned = e.tick;
      break;
    }
  }
  turnTicks.set(era, turned);
  return turned;
}

/**
 * The tick from which the valley's lamps burn the light of an era that turned at `turned`: at once
 * when the lamps are out (07:00 to 18:00), else from the morning they next go out. The seal is
 * usually judged in the small hours with the night's lamps lit; they burn the old light until
 * morning, and the lamplighter's round that evening is the first in the new one, so no lamp ever
 * changes color while it is lit.
 */
export function eraLightTick(turned: number): number {
  const ofDay = (((turned + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) + TICKS_PER_DAY) % TICKS_PER_DAY;
  const out = content.supplies.outHour * TICKS_PER_HOUR;
  const lit = content.supplies.litHour * TICKS_PER_HOUR;
  if (ofDay >= out && ofDay < lit) return turned;
  return turned + (ofDay < out ? out - ofDay : TICKS_PER_DAY - ofDay + out);
}

/**
 * The day whose evening is the era's moment: the first dusk the lamps are lit in the new light
 * (`eraLightTick`), so the fireworks, the warm grade and the gas light share one evening.
 */
export function eraMomentDay(turned: number): number {
  return dayOfTick(eraLightTick(turned));
}

/** The hour the moment's evening begins: the music turns, and the grade starts to warm. */
export const ERA_DUSK_HOUR = 17;
/** The hour the era's fireworks go up (the together moment's own hour, so the two are one show). */
export const ERA_SHOW_HOUR = 21;

/** The tick of `hour` on the sim's day `day`. */
export function tickAtHour(day: number, hour: number): number {
  return day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
}

/**
 * The era the valley lives in at `tick`, as its evenings have it: the new era from the dusk of its
 * moment (`ERA_DUSK_HOUR` on `eraMomentDay`), the era before it until then. The music and the
 * residents' clothes count from here.
 */
export function eraFelt(src: EraSource, tick: number): Era {
  const turned = eraTurnTick(src);
  const era = src.era.value;
  if (turned === null || !era) return 'old';
  return tick >= tickAtHour(eraMomentDay(turned), ERA_DUSK_HOUR) ? era.era : eraBefore(era.era);
}

/** Whole days since the era's moment at `tick` (0 on its day), or -1 before it and in the Old Age. */
export function daysOfEra(src: EraSource, tick: number): number {
  const turned = eraTurnTick(src);
  if (turned === null) return -1;
  const d = dayOfTick(tick) - eraMomentDay(turned);
  return d < 0 ? -1 : d;
}

/**
 * How much of the era's evening it is at `hour` (the hour shown, 0 to 24) on the day of `tick`: 0
 * on any other day; on the moment's day it rises through the dusk (17:00 to 18:30), holds through
 * the fireworks and is gone by a quarter to midnight.
 */
export function eraEveningAt(src: EraSource, tick: number, hour: number): number {
  const turned = eraTurnTick(src);
  if (turned === null || dayOfTick(tick) !== eraMomentDay(turned)) return 0;
  const up = Math.min(1, Math.max(0, (hour - ERA_DUSK_HOUR) / 1.5));
  const down = Math.min(1, Math.max(0, (23.75 - hour) / 1.75));
  const k = Math.min(up, down);
  return k * k * (3 - 2 * k);
}

/** True until the era's evening is over at `tick`: its fireworks are still to come, or going up. */
export function eraEveningAhead(src: EraSource, tick: number): boolean {
  const turned = eraTurnTick(src);
  return turned !== null && tick < tickAtHour(eraMomentDay(turned), ERA_SHOW_HOUR + 1);
}

/**
 * True while the era's fireworks are due at `tick`: the hour from `ERA_SHOW_HOUR` on the moment's
 * day (a few minutes in, so the together moment's fireworks of the same hour arrive first and the
 * layer shows one show, not two).
 */
export function eraShowDue(src: EraSource, tick: number): boolean {
  const turned = eraTurnTick(src);
  if (turned === null) return false;
  const from = tickAtHour(eraMomentDay(turned), ERA_SHOW_HOUR) + Math.floor(TICKS_PER_HOUR / 12);
  return tick >= from && tick < tickAtHour(eraMomentDay(turned), ERA_SHOW_HOUR + 1);
}
