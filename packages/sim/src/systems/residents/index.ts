// The residents system (docs/spec/11-residents.md): arrivals, departures, jobs, schedules, needs,
// mood, friendships and life events in ./life. Heavy work is spread out: the daily pass at 06:00, breakfast at 07:00,
// arrivals every two hours from 08:00 to 16:00, departures at 09:00, friendships hourly at an offset, each household's needs
// (and its daily friendship chores) once an hour at its own tick, and each resident's schedule
// every THINK_EVERY ticks at its own.
import { content } from '@qoti/content';
import { ResidentFlags } from '../../constants';
import type { Resident, Rng, System, TickCtx, WorldState } from '../../contracts';
import { rngFromSeed } from '../../rng/streams';
import { isStandard } from '../../state/hamlet';
import { shownRound } from '../guide/asking';
import { askFirst } from '../guide/asks';
import { modifierValue } from './api';
import { decayFriendships, greetNeighbors, hourlyFriendships } from './friends';
import { assignJobs, auditJobs, FOOD_MOVES, rebalanceJobs, shortages } from './jobs';
import { closeEvening, keepDoorsShut } from './evening';
import { lifeEvening, lifeMorning } from './life';
import { arrivals, attractiveness, departures, morningPass, rehouse, thinkLeaving } from './lifecycle';
import { eatBreakfast, updateHouseholdNeeds } from './needs';
import { syncResident } from './records';
import { startEvening } from './round';
import { THINK_EVERY, think, thinkArrival } from './schedule';
import { HOUR, at, tickOfDay } from './time';

/** Offsets within the hour for hourly work, away from other systems' offsets (50, 100, 150). */
const FRIENDS_OFFSET = 71;
const JOBS_OFFSET = 29;
/** Upkeep (rehousing, job audit and present recount) runs this often. */
const UPKEEP_EVERY = 20;

const MORNING = at(6);
const BREAKFAST = at(7);
/**
 * Where the founder is shown round, the two founding families are at the gate as the valley opens, so that there is
 * somebody to meet: they ask for the first things to be made in it (../guide/asks.ts).
 */
const FOUNDERS = MORNING + 5;
/** Playtest round five: families walk in through the day, not once a morning. */
const FIRST_ARRIVALS = at(8);
const LAST_ARRIVALS = at(16);
const ARRIVALS_EVERY = 2 * HOUR;
const DEPARTURES = at(9);
/** Weddings: the festival evening, or the couple's own chosen evening. */
const WEDDINGS = at(18);
/**
 * The evening round's two fixed moments (content.places.eveningHour and homeHour; R2A
 * starts the evening, R2B closes it). Read once: content does not change while the sim runs.
 */
const EVENING = at(content.places.eveningHour);
const HOME = at(content.places.homeHour);
/** Friendships fade in the morning and neighbors wave over the fence in the evening. */
const MORNING_HOUR = 6;
const EVENING_HOUR = 18;

function clearHop(state: WorldState, r: Resident): void {
  if (!(r.flags & ResidentFlags.hop)) return;
  const granted = r.modifiers.find(
    (m) => m.kind === 'wish-granted' || m.kind === 'wedding' || m.kind === 'rank-up',
  );
  const since = granted ? state.tick - granted.from : HOUR;
  if (since >= HOUR || (granted && modifierValue(granted, state.tick) === 0)) r.flags &= ~ResidentFlags.hop;
}

/**
 * Each arrival wave draws from a generator of its own, seeded from the valley's seed and the
 * wave's tick as a stream is seeded, so what residents do through the day and of an evening (the
 * `residents` stream's other draws) never reshuffles who walks in. A pure function of saved state
 * (the seed and the tick), so it is never saved and a seat joining from a snapshot draws alike.
 */
export function arrivalsRng(state: WorldState): Rng {
  return rngFromSeed(`${state.seed}@${state.tick}`, 'arrivals');
}

export function residentsTick(state: WorldState, ctx: TickCtx): void {
  const t = state.tick;
  const tod = tickOfDay(t);
  const rng = ctx.rng('residents');
  if (tod === MORNING) {
    morningPass(state);
    lifeMorning(state, ctx);
  }
  if (tod === BREAKFAST) eatBreakfast(state, ctx);
  const founding = state.stats.arrivals === 0 && state.residents.length === 0;
  if (founding && tod === FOUNDERS && shownRound(state)) arrivals(state, ctx, arrivalsRng(state));
  if (tod >= FIRST_ARRIVALS && tod <= LAST_ARRIVALS && (tod - FIRST_ARRIVALS) % ARRIVALS_EVERY === 0) {
    // The morning's pull goes stale as homes go up and fill, so each wave weighs it afresh.
    if (tod !== FIRST_ARRIVALS) state.stats.attractiveness = attractiveness(state);
    arrivals(state, ctx, arrivalsRng(state));
  }
  if (founding && state.residents.length > 0) askFirst(state, ctx);
  if (tod === DEPARTURES) departures(state, ctx);
  if (tod === WEDDINGS) lifeEvening(state, ctx);
  if (tod === EVENING) {
    startEvening(state, ctx);
    // While a raid's signs are out, doors far from watched ground stay shut tonight.
    keepDoorsShut(state);
  }
  if (tod === HOME) closeEvening(state, ctx);
  if (t % UPKEEP_EVERY === 0) {
    rehouse(state, ctx);
    auditJobs(state, ctx);
  }
  if (t % HOUR === JOBS_OFFSET) {
    assignJobs(state, ctx);
    // One hand an hour moves to more important work, or FOOD_MOVES while the town is short of
    // food (in spring a dozen fields stood unworked for a day while lodges and kilns kept their
    // crews) and in an autumn whose larder could not see one more family to the thaw: a grown
    // Town's harvest was half over before its hands had walked to it one an hour.
    const short = shortages(state);
    const moves = short.food || short.winter ? FOOD_MOVES : 1;
    for (let i = 0; i < moves && rebalanceJobs(state, ctx); i++);
  }
  if (t % HOUR === FRIENDS_OFFSET) hourlyFriendships(state);

  // Each household's hourly needs at its own tick; its daily friendship chores ride along.
  const hour = Math.floor(tod / HOUR);
  const hs = state.households;
  for (let i = 0; i < hs.length; i++) {
    const h = hs[i]!;
    if ((h.id + t) % HOUR !== 0) continue;
    updateHouseholdNeeds(state, h);
    if (hour === MORNING_HOUR) decayFriendships(state, h);
    else if (hour === EVENING_HOUR) greetNeighbors(state, h);
  }

  const rs = state.residents;
  let gone: Resident[] | null = null;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i]!;
    if ((t + r.id) % THINK_EVERY !== 0) continue;
    clearHop(state, r);
    const kind = r.activity.kind;
    if (kind === 'arrive') thinkArrival(state, ctx, r);
    else if (kind === 'leave') (gone ??= []).push(r);
    else think(state, ctx, rng, r);
    syncResident(state, ctx, r);
  }
  if (gone) for (const r of gone) thinkLeaving(state, ctx, r);
}

export const residents: System = {
  id: 'residents',
  order: 50,
  every: 1,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    residentsTick(state, ctx);
  },
};
