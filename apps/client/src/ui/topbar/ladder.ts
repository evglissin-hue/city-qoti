// P5A: the top bar is one row at every width from 1250 to 2000. What is not read every second
// gives up its words first as the bar narrows; its glyph stays and its words move to the hover.
// P8B: the icons are not a rung: every store and every demand well keeps its picture at every width.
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
  // P8 (the player's chair): the date is read all day, so it is the first to come back: a 1440 px
  // laptop shows "Spring, day 1" under the time. Only the narrowest bars keep it in the dial's hover.
  ['dialWords', 1400],
  ['jobsWord', 1500],
  ['rankWord', 1600],
  ['valley', 1700],
  ['storeWords', 1800],
  ['coverDays', 1900],
  ['flavorPips', 2000],
  ['demandWords', 2100],
  ['goalWords', 2200],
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
