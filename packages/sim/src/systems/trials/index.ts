// Trials (docs/spec/15-progression.md, Ranks and Charters). Daily at 00:08 the trial machinery
// moves the Charter's trial through its life: upcoming (announced, with an evening or a season to
// prepare), running (through its season, measuring), then judged the first day after, or for the
// raid within the hour the raid is over. Passed seals the Charter (a County letter, a Chronicle
// page, renown through addRenown); failed returns the next time its season comes round and costs
// nothing else. The claim still grants the rank; the trial that follows seals it.
//
// Kinds are a table (TRIAL_KINDS): the season a kind runs in, what it measures each day, and how it
// is judged. `winter` is the first winter after the claim (everyone warm and the larder never
// empty); `raid` is the Town's (./raid: a bandit gang at dusk on day 5 of the season after the claim,
// or a muster on the Peaceful dial), judged once its dusk is done instead of at the season's end. The flood adds a row here, without new contracts.
//
// The seal: a weathered trial writes the Charter into `charter.sealed`, turns the era when that
// Charter's seal opens one (../era/turn), and puts the next Charter on the board (../charter).
import { content, raidTrial } from '@qoti/content';
import { DAYS_PER_SEASON, TICKS_PER_HOUR } from '../../constants';
import type { SeasonIndex, System, TickCtx, TrialState, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { trialView } from '../../view/seasons';
import { chronicle } from '../chronicle/api';
import { openSealedCharter } from '../charter';
import { eraSealedBy, turnEra } from '../era/turn';
import { addRenown } from '../renown/api';
import { seasonNow } from '../seasons/api';
import { larder } from '../seasons/stores';
import { dailyOffset, dayIndex, hourOf } from '../economy/time';
import {
  measureRaidTrial,
  raidTrialHeld,
  raidTrialMorning,
  raidTrialOver,
  raidTrialPassed,
  raidTrialRoom,
} from './raid';

export { larder };

/** Renown a weathered trial brings. */
export const TRIAL_RENOWN = 3;

/** A kind's own letters and Chronicle lines; the winter's are the templates' and the generic letters. */
export interface TrialWords {
  /** The County's letter when the trial is first set ({trial}, {when}). */
  announced: string;
  /** When a failed trial is set again. */
  returns: string;
  /** When a season went by with nothing to judge and the trial is set again. */
  postponed: string;
  /** Chronicle lines under `trial-passed` ({trial}, {charter}, {town}). */
  passed: readonly string[];
  /** Chronicle lines under `trial-failed`. */
  failed: readonly string[];
  /** The County's letter at the seal, when the seal opens no era ({trial}, {charter}). */
  sealedLetter: string;
  failedLetter: string;
}

export interface TrialKind {
  /** Season it runs through: a fixed one (the winter), or 'next', the season after it is set. */
  season: SeasonIndex | 'next';
  /** Today's measures as [name, value]; `prev` holds yesterday's (for running minimums). */
  measure: (state: WorldState, prev: readonly [string, number][]) => [string, number][];
  /** True when weathered, from the last measures. */
  passed: (measured: readonly [string, number][]) => boolean;
  /** What the morning's measuring sets going, beyond the numbers (the muster's letter). */
  morning?: (
    state: WorldState,
    ctx: TickCtx,
    before: readonly [string, number][],
    after: readonly [string, number][],
  ) => void;
  /**
   * True once there is nothing more to wait for, so the trial is judged that morning instead of
   * the first morning after its season. Absent: judged after the season.
   */
  over?: (state: WorldState, measured: readonly [string, number][]) => boolean;
  /**
   * False when its season went by without the trial taking place: nothing is judged and it is set
   * again. Absent: a season run is a trial held.
   */
  held?: (measured: readonly [string, number][]) => boolean;
  /**
   * For a kind set for the season running now: false when that season can no longer hold it (too
   * late for the raid to be telegraphed, or the season's raid has already come), so it is set for
   * the season after instead. Absent: any day of its season will do.
   */
  room?: (state: WorldState) => boolean;
  /** The kind's own words, chosen by what it measured and the valley's dial. */
  words?: (state: WorldState, measured: readonly [string, number][]) => TrialWords;
}

function value(m: readonly [string, number][], name: string, fallback: number): number {
  return m.find(([k]) => k === name)?.[1] ?? fallback;
}

// prettier-ignore
export const TRIAL_KINDS: ReadonlyMap<TrialState['kind'], TrialKind> = new Map<TrialState['kind'], TrialKind>([
  ['winter', {
    season: 3,
    measure: (state, prev) => {
      const food = larder(state);
      return [
        ['coldHouseholds', state.warmth.coldHouseholds.length],
        ['coldHouseholdDays', state.warmth.coldHouseholdDays],
        ['larderLow', Math.min(food, value(prev, 'larderLow', food))],
        ['larder', food],
      ];
    },
    passed: (m) => value(m, 'coldHouseholds', 0) === 0 && value(m, 'larderLow', 1) > 0,
  }],
  ['raid', {
    season: 'next',
    measure: measureRaidTrial,
    passed: raidTrialPassed,
    morning: raidTrialMorning,
    over: raidTrialOver,
    held: raidTrialHeld,
    room: raidTrialRoom,
    words: (state, m) => {
      const muster = state.settings.threat === 'peaceful';
      const L = raidTrial.letters;
      return {
        announced: muster ? L.announcedMuster : L.announced,
        returns: muster ? L.returnsMuster : L.returns,
        postponed: L.postponed,
        passed: value(m, 'muster', 0) === 1 ? raidTrial.mustered : raidTrial.passed,
        failed: raidTrial.failed,
        sealedLetter: L.sealed,
        failedLetter: L.failed,
      };
    },
  }],
]);

/** 00:08, the day's step. */
export const TRIALS_OFFSET = dailyOffset(0, 8);

// Hourly at eight past: the day's step at 00:08, and on the other hours only a look at whether a
// running trial that can end before its season does (the raid) is over, which costs a valley with no
// such trial one comparison.
export const trials: System = {
  id: 'trials',
  order: 95,
  every: TICKS_PER_HOUR,
  offset: TRIALS_OFFSET % TICKS_PER_HOUR,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    if (hourOf(state.tick) === 0) stepTrial(state, ctx);
    else settleTrial(state, ctx);
  },
};

/** The Charter whose rank the valley holds now, when it has a trial to seal. */
function claimedCharter(state: WorldState): { id: string; kind: TrialState['kind'] } | null {
  for (const c of content.charters) {
    if (c.rank === state.charter.rank && c.trial) return { id: c.id, kind: c.trial.kind };
  }
  return null;
}

/** Absolute season number (year * 4 + season). */
function seasonNumber(year: number, season: number): number {
  return year * 4 + season;
}

/** The next time `season` comes round after the current one (this year or next). */
function nextSeason(state: WorldState, season: number): { season: SeasonIndex; year: number } {
  const now = seasonNow(state);
  const year = season > now.season ? now.year : now.year + 1;
  return { season: season as SeasonIndex, year };
}

/**
 * When a trial of kind `k` runs. A fixed season: the next time it comes round. 'next': the season
 * after this one when first set; set again after a failure or a season with nothing to judge, the
 * season after the one it was last set for (`after`, an absolute season), never one already gone.
 */
function comingSeason(
  state: WorldState,
  k: TrialKind,
  after?: number,
): { season: SeasonIndex; year: number } {
  if (k.season !== 'next') return nextSeason(state, k.season);
  const now = seasonNow(state);
  const today = seasonNumber(now.year, now.season);
  let at = after === undefined ? today + 1 : Math.max(after + 1, today);
  if (at === today && k.room && !k.room(state)) at = today + 1;
  return { season: (at % 4) as SeasonIndex, year: Math.floor(at / 4) };
}

function fill(text: string, pairs: readonly [string, string][]): string {
  let out = text;
  for (const [k, v] of pairs) out = out.split(`{${k}}`).join(v);
  return out;
}

/** The Charter's name as the County writes it: "Village", "Town". */
function charterTitle(charter: string): string {
  const rank = content.charterById.get(charter)?.rank ?? '';
  return rank.charAt(0).toUpperCase() + rank.slice(1);
}

/**
 * Sets a trial for the next time its season comes round. `again` sets one already run once more: a
 * failed trial returning, or one whose season went by with nothing to judge (`after` is then the
 * absolute season it was last set for).
 */
export function openTrial(
  state: WorldState,
  ctx: TickCtx | null,
  charter: string,
  kind: TrialState['kind'],
  again?: { why: 'returns' | 'postponed'; after: number },
): void {
  const k = TRIAL_KINDS.get(kind);
  if (!k) return;
  const when = comingSeason(state, k, again?.after);
  state.trial = { kind, charter, season: when.season, year: when.year, status: 'upcoming', measured: [] };
  ctx?.events.push({ e: 'trial.updated', t: trialView(state)! });
  const def = content.charterById.get(charter)?.trial;
  if (!def || !ctx) return;
  const words = k.words?.(state, []);
  if (!words) {
    ctx.events.push({ e: 'notify', kind: 'letter', text: `${def.name}: ${def.blurb}` });
    return;
  }
  const now = seasonNow(state);
  const soon = seasonNumber(when.year, when.season) === seasonNumber(now.year, now.season);
  const line = again ? words[again.why] : words.announced;
  ctx.events.push({
    e: 'notify',
    kind: 'letter',
    text: fill(line, [
      ['trial', def.name],
      ['charter', charterTitle(charter)],
      ['when', soon ? 'this season' : 'next season'],
    ]),
  });
}

/** One day of the trial machinery. */
export function stepTrial(state: WorldState, ctx: TickCtx): void {
  const claimed = claimedCharter(state);
  const t = state.trial;
  const now = seasonNow(state);
  const today = seasonNumber(now.year, now.season);
  if (claimed && (!t || t.charter !== claimed.id)) {
    openTrial(state, ctx, claimed.id, claimed.kind);
    return;
  }
  if (!t) return;
  const k = TRIAL_KINDS.get(t.kind);
  if (!k) return;
  const at = seasonNumber(t.year, t.season);
  if (t.status === 'failed' && today > at) {
    // A failed trial returns the next time its season comes round.
    openTrial(state, ctx, t.charter, t.kind, { why: 'returns', after: at });
    return;
  }
  if ((t.status === 'upcoming' || t.status === 'running') && today === at) {
    const before = t.status === 'running' ? t.measured : [];
    t.status = 'running';
    t.measured = k.measure(state, before);
    k.morning?.(state, ctx, before, t.measured);
    ctx.events.push({ e: 'trial.updated', t: trialView(state)! });
    if (k.over?.(state, t.measured)) judge(state, ctx, t, k);
    return;
  }
  if (t.status === 'running' && today > at) {
    // The last day's burning and eating count too.
    t.measured = k.measure(state, t.measured);
    if (k.held && !k.held(t.measured)) {
      // Its season went by with nothing to judge: set it again, and count nothing against the town.
      openTrial(state, ctx, t.charter, t.kind, { why: 'postponed', after: at });
      return;
    }
    judge(state, ctx, t, k);
  }
  // An upcoming trial whose season slipped by (a valley loaded late) waits for the next one.
  if (t.status === 'upcoming' && today > at)
    openTrial(state, ctx, t.charter, t.kind, { why: 'postponed', after: at });
}

/**
 * Between the day's steps: a running trial whose kind can be over before its season ends is judged
 * the hour it is (the raid's, once the gang has gone), not the next midnight.
 */
export function settleTrial(state: WorldState, ctx: TickCtx): void {
  const t = state.trial;
  if (!t || t.status !== 'running') return;
  const k = TRIAL_KINDS.get(t.kind);
  if (!k?.over) return;
  const measured = k.measure(state, t.measured);
  if (!k.over(state, measured)) return;
  t.measured = measured;
  judge(state, ctx, t, k);
}

function judge(state: WorldState, ctx: TickCtx, t: TrialState, k: TrialKind): void {
  const name = content.charterById.get(t.charter)?.trial?.name ?? 'The trial';
  const charterName = charterTitle(t.charter);
  // A kind with its own words picks its Chronicle line by the day, so it rolls no dice; the
  // winter's lines are picked as they always were.
  const words = k.words?.(state, t.measured);
  const own = (lines: readonly string[]) => (words ? { lines, variant: dayIndex(state.tick) } : {});
  const pairs: [string, string][] = [
    ['trial', name],
    ['charter', charterName],
  ];
  if (k.passed(t.measured)) {
    t.status = 'passed';
    chronicle(state, ctx, 'trial-passed', {
      text: pairs,
      seats: [...state.time.connected],
      ...own(words?.passed ?? []),
    });
    addRenown(state, ctx, TRIAL_RENOWN, 'trial');
    // The record of sealed Charters outlives the one trial slot (the wave notes, Ruling 9).
    const sealed = state.charter.sealed ?? [];
    if (!sealed.includes(t.charter)) state.charter.sealed = [...sealed, t.charter];
    // The seal of the Town's Charter turns the era, and the era's letter is the County's.
    const era = eraSealedBy(t.charter);
    const turned = era !== null && turnEra(state, ctx, era);
    if (!turned) {
      ctx.events.push({
        e: 'notify',
        kind: 'letter',
        text: words
          ? fill(words.sealedLetter, pairs)
          : `The County Clerk writes: ${name} is weathered, and the ${charterName} Charter is sealed. A plaque is on its way.`,
      });
    }
    // The next Charter goes up on the board (a County letter of its own).
    openSealedCharter(state, ctx);
  } else {
    t.status = 'failed';
    chronicle(state, ctx, 'trial-failed', { text: [['trial', name]], ...own(words?.failed ?? []) });
    ctx.events.push({
      e: 'notify',
      kind: 'letter',
      text: words
        ? fill(words.failedLetter, pairs)
        : `The County Clerk writes: ${name} was a hard one. The Charter keeps; try again when the season comes round.`,
    });
  }
  ctx.events.push({ e: 'trial.updated', t: trialView(state)! });
}

/** Days until the trial's season begins (0 while it runs), for the season card. */
export function daysToTrial(state: WorldState): number | null {
  const t = state.trial;
  if (!t || t.status !== 'upcoming') return null;
  const start = seasonNumber(t.year, t.season) * DAYS_PER_SEASON;
  const now =
    seasonNumber(seasonNow(state).year, seasonNow(state).season) * DAYS_PER_SEASON + seasonNow(state).day - 1;
  return Math.max(0, start - now);
}
