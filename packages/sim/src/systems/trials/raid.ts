// The Town's trial (docs/build/i4-wave-notes.md, Rulings 10 and 11): the `raid` row of TRIAL_KINDS.
// It runs in the season after the claim. The threat pass books its raid for dusk on day 5
// (systems/threats/trial.ts), and the trial is judged from that raid's record within the hour the
// raid is over (a gang takes most of the night, so the seal usually comes in the small hours of day
// 6): repelled (the raids' own meaning) seals the Charter; otherwise it returns next season and
// takes nothing beyond what the gang carried off.
//
// On the Peaceful dial there are no raids, so the County takes a muster instead: the dial is read
// once, on the morning of day 5, and written into what the trial measured, so both seats and a seat
// that joins later read the same day. A muster always holds. A raid already booked for that dusk is
// called off.
//
// A season that goes by with neither (the dial left Peaceful too late for a raid to be telegraphed
// and was not Peaceful on the day) judges nothing: the trial is set again for the season after.
import { raidTrial } from '@qoti/content';
import type { TickCtx, TrialState, WorldState } from '../../contracts';
import { threatView } from '../../view/seasons';
import { dayIndex } from '../economy/time';
import { seasonNow } from '../seasons/api';
import { callOffTrialRaid, TRIAL_RAID_DAY, trialRaidRecord } from '../threats/trial';

function value(m: readonly [string, number][], name: string): number {
  return m.find(([k]) => k === name)?.[1] ?? 0;
}

/** The trial's season is the one running now. */
function inSeason(state: WorldState, t: TrialState): boolean {
  const now = seasonNow(state);
  return t.season === now.season && t.year === now.year;
}

/** What the raid trial measures: whether a muster was called, and the raid's record once it is over. */
export function measureRaidTrial(state: WorldState, prev: readonly [string, number][]): [string, number][] {
  const t = state.trial;
  const rec = t ? trialRaidRecord(state, t) : undefined;
  const today =
    !!t &&
    !rec &&
    inSeason(state, t) &&
    seasonNow(state).day === TRIAL_RAID_DAY &&
    state.settings.threat === 'peaceful';
  return [
    ['muster', value(prev, 'muster') === 1 || today ? 1 : 0],
    ['raid', rec ? 1 : 0],
    ['repelled', rec?.repelled ? 1 : 0],
    ['stolen', rec?.stolen ?? 0],
    ['captured', rec?.captured ?? 0],
  ];
}

/** The muster was called this morning: the letter, and the raid booked for the same dusk stands down. */
export function raidTrialMorning(
  state: WorldState,
  ctx: TickCtx,
  before: readonly [string, number][],
  after: readonly [string, number][],
): void {
  if (value(after, 'muster') !== 1 || value(before, 'muster') === 1) return;
  if (callOffTrialRaid(state)) ctx.events.push({ e: 'threat.updated', t: threatView(state) });
  ctx.events.push({ e: 'notify', kind: 'letter', text: raidTrial.letters.musterToday });
}

export function raidTrialPassed(m: readonly [string, number][]): boolean {
  return value(m, 'muster') === 1 || (value(m, 'raid') === 1 && value(m, 'repelled') === 1);
}

/** Nothing more to wait for: the raid is over, or the muster's dusk has passed. */
export function raidTrialOver(state: WorldState, m: readonly [string, number][]): boolean {
  if (value(m, 'raid') === 1) return true;
  const t = state.trial;
  return value(m, 'muster') === 1 && (!t || !inSeason(state, t) || seasonNow(state).day > TRIAL_RAID_DAY);
}

/** A raid came, or a muster was taken. */
export function raidTrialHeld(m: readonly [string, number][]): boolean {
  return value(m, 'raid') === 1 || value(m, 'muster') === 1;
}

/**
 * The season running now can still hold the trial: its raid can be booked with an evening of
 * warning (or the muster's day is still ahead), and no raid has come this season already, so the
 * trial is never judged from a raid that came before it was set.
 */
export function raidTrialRoom(state: WorldState): boolean {
  if (state.raid || seasonNow(state).day >= TRIAL_RAID_DAY) return false;
  const first = dayIndex(state.tick) - (seasonNow(state).day - 1);
  for (const h of state.threats.history) if (dayIndex(h.tick) >= first) return false;
  return true;
}

/** True on the day the Watch musters: the trial's day 5, once the morning called it. */
export function musterDay(state: WorldState): boolean {
  const t = state.trial;
  if (!t || t.kind !== 'raid' || t.status !== 'running') return false;
  return value(t.measured, 'muster') === 1 && inSeason(state, t) && seasonNow(state).day === TRIAL_RAID_DAY;
}
