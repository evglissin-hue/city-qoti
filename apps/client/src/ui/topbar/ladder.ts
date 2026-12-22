// The top bar is one row at every width from 1250 to 2000. What is not read every second
// gives up its words first as the bar narrows; its glyph stays and its words move to the hover.
// The icons are not a rung: every store and every demand well keeps its picture at every width.
// The ladder is pure, so the bar and its tests share it; the bar sets one class per rung.

export interface BarLadder {
  /** The valley's name under the town's. */
  valley: boolean;
  /** The rank's name beside its badge. */
  rankWord: boolean;
  /** The goal's line beside its glyph. */
  goalWords: boolean;
  /** The date and the weather under the time (else in the dial's tooltip). */
  dialWords: boolean;
  /** The family's name beside each store's icon (else the icon stands alone and the hover names it). */
  storeWords: boolean;
  /** The zoning bars' words (else their letters). */
  demandWords: boolean;
  /** Days of cover beside a store's amount (the bar stays). */
  coverDays: boolean;
  /** The flavor pips beside a store's label. */
  flavorPips: boolean;
  /** "jobs" in Folk's "48 jobs open" (else "48 open"). */
  jobsWord: boolean;
}

/**
 * Each rung and the width (in CSS pixels at an interface size of 100%) from which it shows, in the
 * order they come back as the bar widens. Measured against the grown village in both lenses.
 */
export const LADDER: readonly [keyof BarLadder, number][] = [
  // The date is read all day, so it is the first to come back: a 1440 px
  // laptop shows "Spring, day 1" under the time. Only the narrowest bars keep it in the dial's hover.
  ['dialWords', 1430],
  ['jobsWord', 1500],
  ['rankWord', 1700],
  ['valley', 1700],
  ['storeWords', 1800],
  ['coverDays', 1970],
  ['flavorPips', 2050],
  ['demandWords', 2210],
  ['goalWords', 2300],
];

/** What the bar shows at a width; a larger interface size counts as a narrower screen. */
export function barLadder(width: number, uiScale = 1): BarLadder {
  const w = width / Math.max(0.5, uiScale || 1);
  const out = {} as BarLadder;
  for (const [rung, from] of LADDER) out[rung] = w >= from;
  return out;
}

/** The bar's classes for a ladder: "show-valley show-rank-word ..." for each rung that shows. */
export function ladderClass(l: BarLadder): string {
  return LADDER.filter(([rung]) => l[rung])
    .map(([rung]) => `show-${rung.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`)
    .join(' ');
}

/**
 * With the interface turned up on a small laptop the bar has no words left to give up, and whole
 * chips step out instead, the ones another door also shows: renown (the Chronicle keeps it), the
 * gaps (the feed's first line), the patterns (their own book). Each stands from this width up.
 */
export const CHIPS: readonly [chip: string, from: number][] = [
  ['renown', 1220],
  ['gaps', 1140],
  ['patterns', 1080],
];

/** The bar's classes for the chips it has no room for: "no-renown no-gaps". */
export function chipClass(width: number, uiScale = 1): string {
  const w = width / Math.max(0.5, uiScale || 1);
  return CHIPS.filter(([, from]) => w < from)
    .map(([chip]) => `no-${chip}`)
    .join(' ');
}
