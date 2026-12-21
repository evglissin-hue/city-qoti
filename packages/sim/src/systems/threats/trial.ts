// The Town's trial raid (docs/build/i4-wave-notes.md, Rulings 10 and 11). A claimed Town is tried
// by a bandit gang at dusk on day 5 of the trial's season. The daily threat pass asks here first
// (threatDay, before its own booking), so on day 1 of that season the trial's raid takes the season's
// one slot: a Medium band of TRIAL_RAIDERS (x1.5 on Fierce, as any raid, so it may come Large), its
// side drawn from the `threats` stream, telegraphed as any raid. From there it is a raid like any
// other: the scout, held places, turn-outs and homes that stay in all meet it, and its record in
// `threats.history` is what the trial is judged from (systems/trials/raid.ts).
//
// The slot is booked on day 1; a valley whose dial left Peaceful later in the season is caught up
// on any morning that still leaves the signs their evening before (never a surprise). On Peaceful
// nothing is booked: the County takes a muster instead (systems/trials/muster.ts).
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '../../constants';
import type { RaidRecord, ScheduledRaid, TickCtx, TrialState, WorldState } from '../../contracts';
import { dayIndex } from '../economy/time';
import { seasonNow } from '../seasons/api';
import { raidStartTick } from './api';
import {
  bandFor,
  latestTelegraph,
  pickSide,
  RAIDERS_MAX,
  RAIDERS_MIN,
  raidsPossible,
  warningDays,
} from './pressure';

/** The day of its season the trial's raid comes, at dusk. */
export const TRIAL_RAID_DAY = 5;
/** Raiders the trial brings on the Standard dial: a Medium band. */
export const TRIAL_RAIDERS = 7;

/** The raid trial set for the season that is running now, still waiting to be judged; else null. */
export function raidTrialNow(state: WorldState): TrialState | null {
  const t = state.trial;
  if (!t || t.kind !== 'raid' || (t.status !== 'upcoming' && t.status !== 'running')) return null;
  const now = seasonNow(state);
  return t.season === now.season && t.year === now.year ? t : null;
}

/** Raiders the trial brings on the town's dial: x1.5 on Fierce, within what any raid may bring. */
export function trialRaiders(state: WorldState): number {
  let n = TRIAL_RAIDERS;
  if (state.settings.threat === 'fierce') n = Math.floor((n * 3) / 2);
  return Math.max(RAIDERS_MIN, Math.min(RAIDERS_MAX, n));
}

/** The first absolute day of the trial's season. */
function seasonStartDay(t: Pick<TrialState, 'season' | 'year'>): number {
  return (t.year * 4 + t.season) * DAYS_PER_SEASON;
}

/**
 * The record of the raid that came in the trial's season, once it is over (the season's one raid is
 * the trial's); undefined before, and while it is still on the map.
 */
export function trialRaidRecord(state: WorldState, t: TrialState): RaidRecord | undefined {
  const from = seasonStartDay(t);
  const h = state.threats.history;
  for (let i = h.length - 1; i >= 0; i--) {
    const day = dayIndex(h[i]!.tick);
    if (day >= from && day < from + DAYS_PER_SEASON) return h[i];
  }
  return undefined;
}

/**
 * Books the trial's raid as this season's raid. True when the season's slot is the trial's (booked
 * now or already), so the pressure's own booking stands aside; false when no raid trial waits on
 * this season, or it has been judged.
 */
export function scheduleTrialRaid(state: WorldState, ctx: TickCtx): boolean {
  const trial = raidTrialNow(state);
  if (!trial) return false;
  const t = state.threats;
  if (t.scheduled || state.raid || trialRaidRecord(state, trial)) return true;
  const { season, year, day } = seasonNow(state);
  if (day >= TRIAL_RAID_DAY || !raidsPossible(state)) return true;
  const strength = trialRaiders(state);
  const r: ScheduledRaid = {
    season: season as ScheduledRaid['season'],
    year,
    day: TRIAL_RAID_DAY,
    side: pickSide(state, ctx.rng('threats')),
    band: bandFor(strength),
    strength,
    telegraphTick: 0,
    signs: [],
  };
  r.telegraphTick = Math.min(
    latestTelegraph(r),
    Math.max(state.tick, raidStartTick(r) - warningDays(state) * TICKS_PER_DAY),
  );
  t.scheduled = r;
  return true;
}

/**
 * Calls off the trial's raid before it comes (the muster replaces it on a Peaceful day). True when
 * a raid was let go.
 */
export function callOffTrialRaid(state: WorldState): boolean {
  if (!raidTrialNow(state) || !state.threats.scheduled || state.raid) return false;
  state.threats.scheduled = null;
  return true;
}
