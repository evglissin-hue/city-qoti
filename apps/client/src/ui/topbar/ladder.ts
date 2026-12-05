// P5A: the top bar is one row at every width from 1250 to 2000. What is not read every second
// gives up its words first as the bar narrows; its glyph stays and its words move to the hover.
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
  /** Each store's good icon before its label. */
  goodIcons: boolean;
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
  ['jobsWord', 1366],
  ['dialWords', 1440],
  ['coverDays', 1600],
  ['rankWord', 1600],
  ['valley', 1700],
  ['goodIcons', 1700],
  ['flavorPips', 1800],
  ['demandWords', 1900],
  ['goalWords', 2000],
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
