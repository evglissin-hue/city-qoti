// Village projects (P7I, docs/build/cycle-p7i-projects.md): the rules both the commands and the
// system read. Pure unless a name says otherwise.
//
// The site is the def's building under construction. Its `construction.needs` hold only the current
// stage's goods (the haulers bring them as for any site); `delivered` adds up over the stages, so a
// cancel or a removal gives everything back. `construction.work` stays 0, so no builder ever takes
// the site and its status only ever says it waits for materials. `construction.workDone` counts the
// hands that have come on this stage's work days so far: a short-handed day is not wasted, and a
// small town finishes over another day or two.
import { content, type ProjectDef, type ProjectStage } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  FESTIVAL,
  SEASONS_PER_YEAR,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '../../constants';
import type { ActiveProject, Building, EntityId, Resident, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { isStandard } from '../../state/hamlet';
import { methodOf, isFood } from '../../state/zones';
import { rankAtLeast } from '../../state/village';
import { defOf } from '../logistics/stores';
import { isWorkingAge } from '../residents/places';
import { dayIndex } from '../economy/time';

/** The work day's hours: volunteers walk out at 09:00, and the stage is judged at 16:00. */
export const WORK_FROM = 9;
export const WORK_TO = 16;
/** A volunteer is in a good mood: at least this. */
export const VOLUNTEER_MOOD = 50;
/** Most volunteers on any one day, whatever the stage asks. */
export const VOLUNTEER_CAP = 12;
/** A happy town sends up to this many more than the stage asks for (more hands, an easier day). */
export const VOLUNTEER_SPARE = 4;
/** Jobs that keep the projects' own materials moving, so they never volunteer. */
const KEEPS_WORKING: readonly string[] = ['builder', 'porter'];

export function projectDef(id: string): ProjectDef | undefined {
  return content.projectById.get(id);
}

/** The project's stage now, or undefined past the last. */
export function stageOf(p: ActiveProject): ProjectStage | undefined {
  return projectDef(p.def)?.stages[p.stage];
}

/** The site of the project under way, or null. */
export function activeSite(state: WorldState): Building | null {
  const p = state.projects.active;
  return p ? (findById(state.buildings, p.siteId) ?? null) : null;
}

/** True for the building that is the site of the project under way. */
export function isProjectSite(state: WorldState, b: Building): boolean {
  return state.projects.active?.siteId === b.id && b.stage === 'construction';
}

/** True once the stage's goods are all at the site. */
export function materialsIn(site: Building): boolean {
  const c = site.rt?.construction;
  if (!c) return false;
  for (let g = 0; g < c.needs.length; g++) if (c.needs[g]! > 0) return false;
  return true;
}

/** Hands that have come on this stage's work days so far (see the file comment). */
export function handsSoFar(site: Building): number {
  return site.rt?.construction?.workDone ?? 0;
}

/** True when some finished project lists `id` in its unlocks. */
function unlockedByDone(state: WorldState, id: string): boolean {
  for (const d of state.projects.done) if (projectDef(d.def)?.unlocks?.includes(id)) return true;
  return false;
}

/** True when another project's unlocks name this one (it waits for that one to be finished). */
function gated(id: string): boolean {
  for (const p of content.projects) if (p.unlocks?.includes(id)) return true;
  return false;
}

/**
 * Why a project cannot be started now: 'NOT_ALLOWED' outside a standard valley, 'LOCKED' below its
 * rank or before the project that opens it is finished, 'TOO_MANY' while one is under way,
 * 'NOT_READY' when it is already finished, 'NOT_FOUND' for an unknown id; else null.
 */
export function startBlocked(
  state: WorldState,
  id: string,
): 'NOT_ALLOWED' | 'LOCKED' | 'TOO_MANY' | 'NOT_READY' | 'NOT_FOUND' | null {
  const def = projectDef(id);
  if (!def || !content.buildingById.has(def.building)) return 'NOT_FOUND';
  if (!isStandard(state)) return 'NOT_ALLOWED';
  if (state.projects.active) return 'TOO_MANY';
  if (state.projects.done.some((d) => d.def === id)) return 'NOT_READY';
  if (!rankAtLeast(state, def.rank)) return 'LOCKED';
  if (gated(id) && !unlockedByDone(state, id)) return 'LOCKED';
  return null;
}

// --- The calendar --------------------------------------------------------------------------------

/** The first tick of day `day` (00:00; tick 0 is 06:00 on day 0). */
export function dayStartTick(day: number): number {
  return day * TICKS_PER_DAY - START_HOUR * TICKS_PER_HOUR;
}

/** True when no work day can be held on `day`: the festival's day, or the County Show's. */
export function restDay(day: number): boolean {
  const ofSeason = (day % DAYS_PER_SEASON) + 1;
  if (ofSeason === FESTIVAL.day) return true;
  const show = content.show;
  if (!show) return false;
  const season = Math.floor(day / DAYS_PER_SEASON) % SEASONS_PER_YEAR;
  return season === show.season && ofSeason === show.day;
}

/** The first day after `day` that may hold a work day. */
export function nextWorkDay(day: number): number {
  let d = day + 1;
  while (restDay(d)) d++;
  return d;
}

/** The day a work day called now would fall on. */
export function workDayFromNow(state: WorldState): number {
  return nextWorkDay(dayIndex(state.tick));
}

// --- Volunteers ------------------------------------------------------------------------------------

/** True when a workplace makes or sells Food (it never loses more than half its hands, or its last). */
export function feedsTown(b: Building): boolean {
  const m = methodOf(b);
  if (m) for (const o of m.outputs) if (isFood(content.goodIndex.get(o[0]) ?? -1)) return true;
  return !!defOf(b)?.tags?.includes('outlet') && !defOf(b)?.tags?.includes('storehouse');
}

/** Hands a Food workplace with `n` workers may spare for a day: at most half, never the last. */
export function spareHands(n: number): number {
  return Math.max(0, Math.min(Math.floor(n / 2), n - 1));
}

function willing(state: WorldState, r: Resident): boolean {
  if (!isWorkingAge(r) || r.mood < VOLUNTEER_MOOD) return false;
  if (r.activity.kind === 'task' || r.activity.kind === 'leave' || r.activity.kind === 'arrive') return false;
  if (r.jobId !== 0) {
    const w = findById(state.buildings, r.jobId);
    const role = w ? defOf(w)?.jobs?.role : undefined;
    if (role && KEEPS_WORKING.includes(role)) return false;
  }
  return true;
}

/** A resident's place in the day's queue: a hash of id and day, so both laptops agree. */
function queueKey(id: EntityId, day: number): number {
  return Math.imul(id ^ Math.imul(day + 1, 0x27d4eb2d), 0x9e3779b1) >>> 0;
}

export interface VolunteerPlan {
  /** Who comes, sorted by id. */
  ids: EntityId[];
  /** Workplaces that lose hands for the day, [building, hands], by building id. */
  losing: [EntityId, number][];
  /** Willing residents in town (before the cap). */
  willing: number;
}

/**
 * Who turns out for a work day of `stage` on `day`: willing residents (working age, mood 50 or more,
 * not a builder or porter, not hauling), in the day's hashed order; a few plus more for a happier
 * town (the town's average mood of the willing), at least the stage's own ask when that many are
 * willing, up to the stage's ask and VOLUNTEER_SPARE, at most VOLUNTEER_CAP. A Food workplace
 * spares at most spareHands of its workers.
 */
export function planVolunteers(state: WorldState, stage: ProjectStage, day: number): VolunteerPlan {
  const pool: Resident[] = [];
  let moodSum = 0;
  for (const r of state.residents) {
    if (!willing(state, r)) continue;
    pool.push(r);
    moodSum += r.mood;
  }
  const keys = new Map<EntityId, number>();
  for (const r of pool) keys.set(r.id, queueKey(r.id, day));
  pool.sort((a, b) => keys.get(a.id)! - keys.get(b.id)! || a.id - b.id);
  const avg = pool.length > 0 ? Math.floor(moodSum / pool.length) : 0;
  // Mood 50 sends the stage's ask; every 10 points over that, one more (up to VOLUNTEER_SPARE).
  const spare = Math.min(VOLUNTEER_SPARE, Math.max(0, Math.floor((avg - VOLUNTEER_MOOD) / 10)));
  const want = Math.min(VOLUNTEER_CAP, stage.volunteers + spare);

  const taken = new Map<EntityId, number>();
  const ids: EntityId[] = [];
  for (const r of pool) {
    if (ids.length >= want) break;
    if (r.jobId !== 0) {
      const w = findById(state.buildings, r.jobId);
      if (w && feedsTown(w)) {
        const n = w.rt?.workers.length ?? 0;
        if ((taken.get(w.id) ?? 0) >= spareHands(n)) continue;
      }
      taken.set(r.jobId, (taken.get(r.jobId) ?? 0) + 1);
    }
    ids.push(r.id);
  }
  ids.sort((a, b) => a - b);
  const losing = [...taken].sort((a, b) => a[0] - b[0]);
  return { ids, losing, willing: pool.length };
}

// --- The barn dance --------------------------------------------------------------------------------

/** Once a year, on an autumn evening, the town dances in the great barn (barn-raising's gift). */
export const BARN_DANCE = { season: 2, day: 3, from: 19, to: 22 } as const;

/** The finished great barn, if the town has raised one and it still stands. */
export function greatBarn(state: WorldState): Building | null {
  for (const d of state.projects.done) {
    if (d.def !== 'barn-raising') continue;
    const b = findById(state.buildings, d.siteId);
    if (b && b.stage === 'built') return b;
  }
  return null;
}

/** True on the barn dance's day (the evening's hours are BARN_DANCE.from to .to). */
export function barnDanceDay(day: number): boolean {
  const season = Math.floor(day / DAYS_PER_SEASON) % SEASONS_PER_YEAR;
  return season === BARN_DANCE.season && (day % DAYS_PER_SEASON) + 1 === BARN_DANCE.day;
}

/** A third of the town comes (any age, in a fair mood), by a hash of id and day. */
export function barnDanceGuest(r: Resident, day: number): boolean {
  return r.mood >= 40 && queueKey(r.id, day) % 3 === 0;
}
