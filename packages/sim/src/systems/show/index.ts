// The County Show (P7J; docs/build/cycle-p7j-county-show.md). Once a year, on the show's day at its
// results hour (summer day 4, 21:00), the classes are judged: each class's measure (countOf, or the
// rosette points of the classes before it for Best Village) against the rank's thresholds, raised by
// the valley's own last show (`showBar`). Rosettes 1 to 4 (highly commended, third, second, first).
// Best Village's first earns the year's prize, a decor piece unlocked to place. One result a year:
// a save loaded on the day judges once, and nothing is judged twice. The judge's walk and the results
// card are the client's; the sim only judges, writes the Chronicle and tells the Mirror.
import { content, showBar, showDefend, type ShowClass, type ShowDef } from '@qoti/content';
import { RANKS, TICKS_PER_DAY } from '../../constants';
import type { ShowClassResult, ShowResult, System, TickCtx, WorldState } from '../../contracts';
import { countOf } from '../../conditions';
import { isStandard } from '../../state/hamlet';
import { SHOW_YEARS_KEPT } from '../../state/community';
import { showView } from '../../view/community';
import { chronicle } from '../chronicle/api';
import { calendar } from '../clock/calendar';
import { dailyOffset } from '../economy/time';

/** The class's thresholds at the town's rank: the entry for the rank, or the last listed below it. */
export function baseThresholds(cls: ShowClass, rank: string): [number, number, number, number] {
  const at = RANKS.indexOf(rank as (typeof RANKS)[number]);
  let best = cls.thresholds[0]![1];
  for (const [r, t] of cls.thresholds) if (RANKS.indexOf(r) <= at) best = t;
  return [best[0], best[1], best[2], best[3]];
}

/**
 * The bar this year: the rank's thresholds, each raised to `showBar` percent of last show's value for
 * the class (integers, rounded down), and first to `showDefend` percent when last show's was a first.
 * With no last show, the rank's thresholds.
 */
export function thresholdsFor(
  cls: ShowClass,
  rank: string,
  last: ShowClassResult | undefined,
): [number, number, number, number] {
  const base = baseThresholds(cls, rank);
  if (!last) return base;
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const pct = k === 3 && last.rosette === 4 ? showDefend : showBar[k]!;
    out[k] = Math.max(base[k]!, Math.floor((last.value * pct) / 100));
  }
  return out;
}

/** 0 none, else the highest rosette whose threshold the value meets (1 highly commended to 4 first). */
export function rosetteFor(value: number, bar: readonly number[]): 0 | 1 | 2 | 3 | 4 {
  let r = 0;
  for (let k = 0; k < 4; k++) if (value >= bar[k]!) r = k + 1;
  return r as 0 | 1 | 2 | 3 | 4;
}

/** The show's day and hour as `calendar` gives them, for the year's judging. */
export function isShowHour(def: ShowDef, tick: number): boolean {
  const c = calendar(tick);
  return c.season === def.season && c.day === def.day && c.hour === def.hours.results && c.minute === 0;
}

/** Judges this year's show: the result, or null when it was judged already. Writes state. */
export function judgeShow(state: WorldState, ctx: TickCtx, def: ShowDef): ShowResult | null {
  const year = calendar(state.tick).year - 1;
  const results = state.show.results;
  if (results.some((r) => r.year === year)) return null;
  const last = results[results.length - 1];
  const rank = state.charter.rank;
  const classes: ShowClassResult[] = [];
  for (const cls of def.classes) {
    const prev = last?.classes.find((c) => c.cls === cls.id);
    let raw: number;
    if (cls.measure.what === 'showPoints') {
      raw = 0;
      for (const c of classes) raw += c.rosette;
    } else raw = countOf(state, cls.measure.what, cls.measure.ref);
    const value = cls.growth ? Math.max(0, raw - (prev?.raw ?? 0)) : raw;
    classes.push({ cls: cls.id, raw, value, rosette: rosetteFor(value, thresholdsFor(cls, rank, prev)) });
  }
  const result: ShowResult = { year, tick: state.tick, classes };
  // Best Village's first (the shared class) earns the next prize in turn.
  const best = def.classes.findIndex((c) => c.lane === 'shared');
  if (best >= 0 && classes[best]!.rosette === 4 && def.prizes.length > 0) {
    let won = 0;
    for (const r of results) if (r.prize) won++;
    const prize = def.prizes[won % def.prizes.length]!;
    result.prize = prize;
    if (!state.hearth.unlocked.includes(prize)) state.hearth.unlocked.push(prize);
  }
  results.push(result);
  if (results.length > SHOW_YEARS_KEPT) results.splice(0, results.length - SHOW_YEARS_KEPT);
  writeChronicle(state, ctx, def, result);
  const view = showView(state);
  ctx.events.push({ e: 'show.judged', r: view[view.length - 1]! });
  return result;
}

function writeChronicle(state: WorldState, ctx: TickCtx, def: ShowDef, r: ShowResult): void {
  let firsts = 0;
  let rosettes = 0;
  for (const c of r.classes) {
    if (c.rosette > 0) rosettes++;
    if (c.rosette === 4) firsts++;
  }
  const best = def.classes.findIndex((c) => c.lane === 'shared');
  const bestRosette = best >= 0 ? r.classes[best]!.rosette : 0;
  const kind = rosettes === 0 ? 'show-none' : bestRosette === 4 ? 'show-best' : 'show';
  chronicle(state, ctx, kind, {
    text: [
      // Never at the start of a sentence: "the judge from the County Show".
      ['show', def.name.replace(/^The /, 'the ')],
      ['rosettes', `${rosettes} ${rosettes === 1 ? 'rosette' : 'rosettes'}`],
      ['firsts', firsts === 0 ? 'no firsts' : `${firsts} ${firsts === 1 ? 'first' : 'firsts'}`],
      ['prize', r.prize ? (content.decorById.get(r.prize)?.name ?? r.prize).toLowerCase() : 'nothing'],
    ],
    seats: [...state.time.connected],
  });
}

const def = content.show;

export const show: System = {
  id: 'show',
  // After the callings (88), before the achievements (90) read the result.
  order: 89,
  every: TICKS_PER_DAY,
  offset: dailyOffset(def?.hours.results ?? 21),
  tick(state, ctx) {
    if (!def || !isStandard(state)) return;
    if (!isShowHour(def, state.tick)) return;
    judgeShow(state, ctx, def);
  },
};
