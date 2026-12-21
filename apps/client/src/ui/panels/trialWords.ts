// The trial card's words for the Town's trial (docs/spec/15-progression.md, Ranks and Charters): a
// bandit gang at dusk on day 5 of the season after the claim, or on the Peaceful dial a muster of
// the Watch before the County's inspector. The winter's words talk of hearths and larders ("stock
// up"), so the raid brings its own: when it comes, what the telegraph has shown so far, what holds a
// door, how it went and what it sealed. Pure, from the views; nobody here names a partner, so a solo
// valley reads the same lines.
import {
  calendar,
  DAYS_PER_SEASON,
  SEASON_NAMES,
  type EraView,
  type ThreatView,
  type TrialView,
} from '@qoti/sim';
import { eraName, pastOldAge } from '../era';
import { BAND_WORD, SIDE_WORD, whenWord } from '../seasons';

/** The day of its season the gang comes (or the muster is taken), at dusk: the sim's TRIAL_RAID_DAY. */
export const TRIAL_DAY = 5;

/** A measure of the trial by name (0 when it was never written). */
export function measured(t: TrialView, name: string): number {
  return t.measured.find(([k]) => k === name)?.[1] ?? 0;
}

/** The County takes a muster instead of a raid: the dial is Peaceful, or the muster was called. */
export function isMuster(t: TrialView, peaceful: boolean): boolean {
  return measured(t, 'muster') === 1 || (peaceful && measured(t, 'raid') === 0);
}

/** The trial's season is the one running now. */
export function inTrialSeason(t: TrialView, tick: number): boolean {
  const c = calendar(tick);
  return c.season === t.season && c.year === t.year + 1;
}

/** Whole days from today to the trial's dusk, or null when its season is not on (or the day is past). */
export function daysToDusk(t: TrialView, tick: number): number | null {
  if (!inTrialSeason(t, tick)) return null;
  const left = TRIAL_DAY - calendar(tick).day;
  return left < 0 ? null : left;
}

/** "dusk on day 5 of Summer". */
export function duskWords(t: TrialView): string {
  return `dusk on day ${TRIAL_DAY} of ${SEASON_NAMES[t.season]}`;
}

/** When it comes, counted from today: "Dusk on day 5 of Summer: in 3 days." */
export function whenLine(t: TrialView, tick: number): string {
  const left = daysToDusk(t, tick);
  const dusk = duskWords(t);
  const head = dusk[0]!.toUpperCase() + dusk.slice(1);
  if (left === null) return `${head}, when the season comes.`;
  return left === 0
    ? `${head}: this evening.`
    : `${head}: ${whenWord(left).replace('tonight', 'this evening')}.`;
}

/** What the telegraph has shown of the trial's gang so far, or that it has shown nothing yet. */
export function telegraphLine(t: TrialView, threat: ThreatView | null, tick: number): string {
  if (!inTrialSeason(t, tick)) return 'No sign of them yet. The signs come two days ahead, as for any raid.';
  if (threat?.band && threat.side)
    return `The signs say ${BAND_WORD[threat.band].toLowerCase()} from ${SIDE_WORD[threat.side]}, ${whenWord(threat.daysLeft ?? 0)}.`;
  return 'No sign of them yet. The signs come two days ahead, three with a watchtower built.';
}

/** One thing that helps on the night, and the book that sets it (if any). */
export interface TrialHelp {
  id: string;
  text: string;
  opens?: 'watch' | 'turn-out';
}

/**
 * What holds a door (the trial's letter says the first three plainly) and what else helps, each one
 * line. The same list for either lens: the Watch and the walls are the Ledger's by habit, the
 * lanterns and the places folk hold are the Hearth's, and either seat may do any of it.
 */
export const RAID_HELPS: readonly TrialHelp[] = [
  {
    id: 'posted',
    text: 'A Watch member posted at a door stays at that door and meets whoever comes to it.',
    opens: 'watch',
  },
  { id: 'tower', text: 'A watchtower beside a store wears the gang down before it gets there.' },
  {
    id: 'lanterns',
    text: 'Lanterns lit: a gang loses heart in the light, and faster with every lamp burning.',
  },
  {
    id: 'walls',
    text: 'Walls and shut gates cost them time. The bell shuts the gates and sends folk indoors.',
  },
  { id: 'held', text: 'Places folk are fond of hold too: neighbors stay out at them, arms folded.' },
  {
    id: 'turn-out',
    text: 'A turn-out, once the gang is forecast, keeps the richest door with whoever is free.',
    opens: 'turn-out',
  },
];

/** The muster's one line of advice. */
export const MUSTER_HELP =
  'On the Peaceful dial no gang comes. The Watch musters outside the Town Hall at dusk, and a muster always holds.';

/** How the evening is going, while the trial runs: one line each, most telling first. */
export function raidProgress(t: TrialView, peaceful: boolean, tick: number): string[] {
  if (measured(t, 'raid') === 1) {
    const stolen = measured(t, 'stolen');
    const captured = measured(t, 'captured');
    return [
      measured(t, 'repelled') === 1
        ? 'The gang came and was seen off.'
        : 'The gang came, and had the better of it.',
      stolen === 0 ? 'Nothing stolen' : `${stolen} goods carried off`,
      ...(captured > 0 ? [`${captured} of them caught`] : []),
    ];
  }
  if (isMuster(t, peaceful)) {
    const left = daysToDusk(t, tick);
    return [
      left === 0
        ? "The County's inspector takes the muster at dusk today. Somebody should find him a chair."
        : "The County's inspector takes the muster at dusk on day 5.",
    ];
  }
  const day = calendar(tick).day;
  return [
    `Day ${Math.min(DAYS_PER_SEASON, Math.max(1, day))} of ${DAYS_PER_SEASON}: the gang has not come yet.`,
  ];
}

/** The word once it is weathered, and what the seal brought with it. */
export function raidPassed(t: TrialView, era: EraView | null): string {
  const how =
    measured(t, 'muster') === 1
      ? 'Sealed. The inspector counted the Watch twice and found nothing to write down.'
      : 'Sealed. The gang went home to think about it, and the County came out from behind its hedge.';
  const sealed = pastOldAge(era)
    ? ` It sealed the Town Charter, and with it ${eraName(era.era).replace(/^The /, 'the ')} began.`
    : ' It sealed the Town Charter.';
  return how + sealed;
}

/** The kind word after a bad evening, and when it comes round again. */
export const RAID_FAILED =
  'Not this time. The gang had the better of the evening, and that is all it had: the Charter keeps, nothing else is owed, and they come back next season to try it again. So does the Watch.';
