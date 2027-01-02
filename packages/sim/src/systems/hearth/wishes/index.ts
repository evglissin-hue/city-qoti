// Wishes (docs/spec/12-hearth.md, Wishes). Each in-game hour every active wish's target is
// checked: met means granted (mood and bond rewards through C3A's APIs, a hop, a thank-you letter,
// a line for the weekly digest), past its expiry means it fades quietly. Each day at 07:00 new
// wishes are made up to the active cap (2 + population / 15, max 12), at most two a day: residents
// are picked weighted toward low mood (no active wish, bond under 5), then a template whose offer
// conditions match and whose target is not already met, weighted by template.
//
// The repertoire rotates. A template keeps to its seasons (`seasons` in data) and a wish
// of it still open when its last season ends leaves with it, kindly: no "let go" in the counts. A
// template is open at one home at a time, and once granted, let go or gone with its season it rests
// town-wide (`rest` days, default one season). At the pick, a template not heard for a while weighs
// more, up to double after two seasons. The town's memory of all this is `state.wishMemory`.
import { chroniclePhrases, type Condition, content, type WishTemplate } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  MAX_WISHES,
  SEASONS_PER_YEAR,
  ResidentFlags,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  HOURS_PER_DAY,
  WISH_EXPIRY_DAYS,
} from '../../../constants';
import { dayIndex } from '../../economy/time';
import type {
  Building,
  EntityId,
  Resident,
  SimEvent,
  System,
  TickCtx,
  Wish,
  WishMemory,
  WorldState,
} from '../../../contracts';
import { type Binding, evaluate } from '../../../conditions';
import { buildingRect, rectGap2 } from '../../../conditions/geo';
import { findById, removeById } from '../../../state/entities';
import { isStandard } from '../../../state/hamlet';
import { residentView, townView, wishView } from '../../../view/hamlet';
import { fill, pick } from '../../chronicle/text';
import { rememberWish } from '../../keepsakes/happenings';
import { addBond, addMoodModifier } from '../../residents/api';
import { hintOrderFor } from '../patterns/engine';
import { achievable } from './achievable';
import { letGo, wishTerms } from '../../hand/wishes';

export const WISH_HOUR = 7;
/** New wishes per morning at most (tune). */
export const WISHES_PER_DAY = 2;
/** The mood boost of a granted wish lasts three days, fading as it goes. */
export const WISH_MOOD_TICKS = 3 * TICKS_PER_DAY;

export const wishes: System = {
  id: 'wishes',
  order: 74,
  every: TICKS_PER_HOUR,
  tick(state, ctx) {
    if (!isStandard(state)) return;
    checkWishes(state, ctx);
    const t = state.tick - 1;
    const hour = (Math.floor(t / TICKS_PER_HOUR) + START_HOUR) % HOURS_PER_DAY;
    if (hour === WISH_HOUR) generateWishes(state, ctx);
  },
};

/** Active wish cap for a population. */
export function wishCap(population: number): number {
  return Math.min(MAX_WISHES, 2 + Math.floor(population / 15));
}

export function homeOf(state: WorldState, r: Resident): EntityId {
  const h = findById(state.households, r.householdId);
  return h && findById(state.buildings, h.homeId) ? h.homeId : 0;
}

/** The market stall nearest a home (by footprint gap, ties to the lower id), or 0. */
export function nearestMarket(state: WorldState, homeId: EntityId): EntityId {
  const home = findById(state.buildings, homeId);
  if (!home) return 0;
  const r = buildingRect(home);
  let best = 0;
  let bestGap = Infinity;
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !content.buildingById.get(b.def)?.tags?.includes('market')) continue;
    const g = rectGap2(buildingRect(b), r);
    if (g < bestGap) {
      bestGap = g;
      best = b.id;
    }
  }
  return best;
}

/** The places a wish for this resident would be bound to right now. */
export function bindFor(state: WorldState, r: Resident): Binding {
  const home = homeOf(state, r);
  const work = r.jobId && findById(state.buildings, r.jobId) ? r.jobId : 0;
  return { residentId: r.id, home, work, market: nearestMarket(state, home) };
}

export function wishBinding(w: Wish): Binding {
  return { residentId: w.residentId, home: w.home, work: w.work, market: w.market };
}

/** True when a condition measures from `place` (work, or the market) or walks to work. */
function usesPlace(c: Condition, place: 'work' | 'nearestMarket'): boolean {
  if ('all' in c) return c.all.some((x) => usesPlace(x, place));
  if ('any' in c) return c.any.some((x) => usesPlace(x, place));
  if ('not' in c) return usesPlace(c.not, place);
  if ('near' in c) return c.near.of === place;
  if ('charm' in c) return c.charm.of === place;
  if ('stock' in c) return c.stock.at === place;
  if ('code' in c) {
    if (place === 'work') return c.code === 'pathRoute' || c.code === 'lanternRoute';
    // A shelf in reach needs some market to stand.
    return c.code === 'shelfInReach';
  }
  return false;
}

/**
 * The places a wish is checked against now: its bound workplace or market while it stands, else
 * the resident's current job or the nearest market. `gone` is set when a place the target needs
 * has nothing to rebind to, so the wish should be let go.
 */
export function liveBinding(state: WorldState, w: Wish, t: WishTemplate): Binding & { gone: boolean } {
  const r = findById(state.residents, w.residentId);
  let work = w.work;
  if (work && !findById(state.buildings, work)) {
    work = r && r.jobId && findById(state.buildings, r.jobId) ? r.jobId : 0;
  }
  let market = w.market;
  if (market && !findById(state.buildings, market)) market = nearestMarket(state, w.home);
  const gone =
    (work === 0 && w.work !== 0 && usesPlace(t.target, 'work')) ||
    (market === 0 && w.market !== 0 && usesPlace(t.target, 'nearestMarket'));
  return { residentId: w.residentId, home: w.home, work, market, gone };
}

// --- Seasons, rest and freshness -----------------------------------------------------------

/** A seasonal template is not offered with fewer days than this left of its seasons (today counts). */
export const WISH_MIN_SEASON_DAYS = 2;
/** A template not offered for this many days (two seasons), or never, weighs double; in between, linearly more. */
export const WISH_FRESH_DAYS = 2 * DAYS_PER_SEASON;

function seasonOfDay(day: number): number {
  return Math.floor(day / DAYS_PER_SEASON) % SEASONS_PER_YEAR;
}

/** True when the template may be heard in the season at `tick` (a template with no seasons: always). */
export function inSeason(t: WishTemplate, tick: number): boolean {
  return !t.seasons || t.seasons.includes(seasonOfDay(dayIndex(tick)));
}

/**
 * The day (absolute index) after the last day of the template's run of seasons that holds `tick`,
 * or -1 for a template with no seasons, one that names all four, or a tick out of season.
 */
export function seasonEndDay(t: WishTemplate, tick: number): number {
  if (!t.seasons) return -1;
  const today = dayIndex(tick);
  if (!t.seasons.includes(seasonOfDay(today))) return -1;
  let end = (Math.floor(today / DAYS_PER_SEASON) + 1) * DAYS_PER_SEASON;
  for (let i = 1; i <= SEASONS_PER_YEAR; i++) {
    if (!t.seasons.includes(seasonOfDay(end))) return end;
    if (i === SEASONS_PER_YEAR) return -1;
    end += DAYS_PER_SEASON;
  }
  return -1;
}

/** The first tick of an absolute day (00:00). */
function dayStartTick(day: number): number {
  return day * TICKS_PER_DAY - START_HOUR * TICKS_PER_HOUR;
}

/** The town's memory of a template, or undefined when it was never offered. */
export function wishMemoryOf(state: WorldState, template: string): WishMemory | undefined {
  for (const m of state.wishMemory) if (m.template === template) return m;
  return undefined;
}

/** The memory row for a template, made (in id order) when it is first needed. */
function remember(state: WorldState, template: string): WishMemory {
  const list = state.wishMemory;
  let i = 0;
  while (i < list.length && list[i]!.template < template) i++;
  if (list[i]?.template === template) return list[i]!;
  const m: WishMemory = { template, offeredTick: -1, restsUntil: 0 };
  list.splice(i, 0, m);
  return m;
}

/** True while the template rests town-wide. */
export function isResting(state: WorldState, t: WishTemplate): boolean {
  const m = wishMemoryOf(state, t.id);
  return !!m && m.restsUntil > state.tick;
}

/** Starts the template's rest: granted, let go or gone with its season. */
function rest(state: WorldState, t: WishTemplate): void {
  remember(state, t.id).restsUntil = state.tick + (t.rest ?? DAYS_PER_SEASON) * TICKS_PER_DAY;
}

/**
 * The pick weight: the template's own, times a freshness of 1 to 2 (in WISH_FRESH_DAYS steps, so
 * the sum stays whole): double when it was never offered or not for two seasons.
 */
export function pickWeight(state: WorldState, t: WishTemplate): number {
  const m = wishMemoryOf(state, t.id);
  const since =
    !m || m.offeredTick < 0 ? WISH_FRESH_DAYS : Math.floor((state.tick - m.offeredTick) / TICKS_PER_DAY);
  return templateWeight(t) * (WISH_FRESH_DAYS + Math.max(0, Math.min(WISH_FRESH_DAYS, since)));
}

/** True when the template can be offered this morning: in season with days to spare, not open, not resting. */
function inPlay(state: WorldState, t: WishTemplate): boolean {
  if (!inSeason(t, state.tick) || isResting(state, t)) return false;
  const end = seasonEndDay(t, state.tick);
  if (end >= 0 && end - dayIndex(state.tick) < WISH_MIN_SEASON_DAYS) return false;
  for (const w of state.wishes) if (w.template === t.id) return false;
  return true;
}

// --- Generation ---------------------------------------------------------------------------------

/** Makes the morning's new wishes from `templates` (all of them in play). Returns how many were made. */
export function generateWishes(
  state: WorldState,
  ctx: TickCtx,
  templates: readonly WishTemplate[] = content.wishes,
): number {
  const terms = wishTerms(state);
  const slots = Math.min(
    terms?.morning ?? WISHES_PER_DAY,
    wishCap(state.residents.length) - state.wishes.length,
  );
  if (slots <= 0) return 0;
  const rng = ctx.rng('wishes');
  const pool = state.residents.filter(
    (r) => r.wishId === 0 && r.bond < 5 && !(r.flags & ResidentFlags.leaving) && homeOf(state, r) !== 0,
  );
  let made = 0;
  while (made < slots && pool.length > 0) {
    let total = 0;
    for (const r of pool) total += residentWeight(r);
    let roll = rng.int(total);
    let i = 0;
    while (roll >= residentWeight(pool[i]!)) roll -= residentWeight(pool[i++]!);
    const r = pool.splice(i, 1)[0]!;
    const bind = bindFor(state, r);
    const options: WishTemplate[] = [];
    let weights = 0;
    for (const t of templates) {
      if (!inPlay(state, t)) continue;
      if (!evaluate(state, t.when, bind) || evaluate(state, t.target, bind)) continue;
      // Playtest item 4: never ask for what the town cannot do yet.
      if (!achievable(state, t.target)) continue;
      options.push(t);
      weights += pickWeight(state, t);
    }
    if (options.length === 0) continue;
    let pickW = rng.int(weights);
    let k = 0;
    while (pickW >= pickWeight(state, options[k]!)) pickW -= pickWeight(state, options[k++]!);
    makeWish(state, ctx, r, options[k]!, bind, rng.int(options[k]!.text.length));
    made++;
  }
  return made;
}

function templateWeight(t: WishTemplate): number {
  return Math.max(1, t.weight ?? 1);
}

/** Lower mood weighs more: a resident at mood 20 is about twice as likely as one at 70. */
function residentWeight(r: Resident): number {
  return 20 + Math.max(0, 100 - r.mood);
}

/** Creates a wish (also used by tests and debug tools). */
export function makeWish(
  state: WorldState,
  ctx: TickCtx,
  r: Resident,
  t: WishTemplate,
  bind: Binding = bindFor(state, r),
  variant = 0,
): Wish {
  const w: Wish = {
    id: state.nextId++,
    template: t.id,
    residentId: r.id,
    variant,
    home: bind.home ?? 0,
    work: bind.work ?? 0,
    market: bind.market ?? 0,
    createdTick: state.tick,
    expiresTick: state.tick + (wishTerms(state)?.days ?? t.expiryDays ?? WISH_EXPIRY_DAYS) * TICKS_PER_DAY,
  };
  // A seasonal wish lasts no longer than its season, and the card counts down to that.
  const end = seasonEndDay(t, state.tick);
  if (end >= 0) w.expiresTick = Math.min(w.expiresTick, dayStartTick(end));
  remember(state, t.id).offeredTick = state.tick;
  state.wishes.push(w);
  r.wishId = w.id;
  ctx.events.push({ e: 'wish.added', w: wishView(state, w) });
  ctx.events.push({ e: 'resident.updated', r: residentView(state, r) });
  return w;
}

// --- Hourly checks ------------------------------------------------------------------------------

/**
 * Grants met wishes, fades expired ones and drops orphans. Returns [granted, expired]; the seasonal
 * wishes that leave with their season are in neither count.
 */
export function checkWishes(state: WorldState, ctx: TickCtx): [number, number] {
  let granted = 0;
  let expired = 0;
  for (const w of [...state.wishes]) {
    const t = content.wishById.get(w.template);
    const r = findById(state.residents, w.residentId);
    if (!t || !r || r.wishId !== w.id || !findById(state.buildings, w.home)) {
      endWish(state, ctx, w, r && r.wishId === w.id ? r : undefined);
      expired++;
      continue;
    }
    const live = liveBinding(state, w, t);
    if (live.gone) {
      // Its workplace or market is gone with nothing to take its place: let the wish go quietly.
      endWish(state, ctx, w, r);
      expired++;
      continue;
    }
    w.work = live.work ?? 0;
    w.market = live.market ?? 0;
    // (What a founding family asked for on the way in is given in the turn it is done: ../../guide/asks.ts.)
    const first = !state.guide.over && state.guide.asks.some((a) => a.wishId === w.id);
    if (!first && evaluate(state, t.target, live)) {
      grantWish(state, ctx, w, r, t);
      granted++;
    } else if (!inSeason(t, state.tick) && inSeason(t, w.createdTick)) {
      // Its season is over. It leaves kindly: nothing counted against the town, a word for it
      // in the week's digest (systems/chronicle), and it rests.
      endWish(state, ctx, w, r, true);
      rest(state, t);
      state.stats.digestGone.push([r.id, w.template]);
    } else if (state.tick >= w.expiresTick) {
      letGo(state, r);
      endWish(state, ctx, w, r);
      rest(state, t);
      expired++;
    }
  }
  return [granted, expired];
}

function endWish(
  state: WorldState,
  ctx: TickCtx,
  w: Wish,
  r: Resident | undefined,
  withSeason = false,
): void {
  removeById(state.wishes, w.id);
  if (!withSeason) state.stats.wishesExpired += 1;
  ctx.events.push({ e: 'wish.expired', id: w.id });
  if (r) {
    r.wishId = 0;
    ctx.events.push({ e: 'resident.updated', r: residentView(state, r) });
  }
}

/** Gives somebody what they wished for. `aloud`: they say their thanks where they stand, and no letter goes out. */
export function grantWish(
  state: WorldState,
  ctx: TickCtx,
  w: Wish,
  r: Resident,
  t: WishTemplate,
  aloud = false,
): void {
  removeById(state.wishes, w.id);
  rest(state, t);
  addMoodModifier(state, r.id, { kind: 'wish-granted', value: t.reward.mood, ticks: WISH_MOOD_TICKS });
  addBond(state, r.id, t.reward.bond + (wishTerms(state)?.heart ?? 0));
  if (t.reward.unlock && !state.hearth.unlocked.includes(t.reward.unlock)) {
    state.hearth.unlocked.push(t.reward.unlock);
  }
  r.wishId = 0;
  r.flags |= ResidentFlags.hop;
  state.stats.wishesGranted += 1;
  state.stats.digest.push([r.id, w.template]);

  const home = findById(state.buildings, w.home);
  ctx.events.push({ e: 'wish.granted', id: w.id, residentId: r.id });
  ctx.events.push({ e: 'resident.updated', r: residentView(state, r) });
  if (!aloud) {
    const letter: Extract<SimEvent, { e: 'notify' }> = {
      e: 'notify',
      kind: 'letter',
      text: thankYouLetter(state, ctx, r, t, home),
    };
    if (home) letter.at = [home.x, home.z];
    ctx.events.push(letter);
  }
  // (What a family asked for on the way in is remembered from the first evening spent at it: systems/guide/asks.ts.)
  if (!aloud) rememberWish(state, ctx, w, r, home);
  ctx.events.push({ e: 'town.updated', t: townView(state) });
}

/**
 * The letter: a thank-you variant and a sign-off. Curious residents (and wishes whose reward says
 * so) add a P.S. with an extra hint: the next undiscovered pattern beyond the three the Pattern
 * Book shows, or the first shown one when every other page is found.
 */
export function thankYouLetter(
  state: WorldState,
  ctx: TickCtx,
  r: Resident,
  t: WishTemplate,
  home: Building | undefined,
): string {
  const params: [string, string][] = [
    ['name', r.given],
    ['family', r.family],
    ['place', home ? (content.buildingById.get(home.def)?.name.toLowerCase() ?? 'home') : 'home'],
  ];
  const rng = ctx.rng('wishes');
  const body = fill(t.thanks[rng.int(Math.max(1, t.thanks.length))] ?? '', params);
  const lines = [body];
  if (r.traits.includes('curious') || t.reward.hint) {
    const h = state.hearth;
    const extra = hintOrderFor(state).find(
      (p) => !h.hints.includes(p.id) && !h.discovered.some((d) => d.pattern === p.id),
    );
    const hint = extra?.hint ?? (h.hints[0] ? content.patternById.get(h.hints[0])?.hint : undefined);
    if (hint) {
      const lower = hint.charAt(0).toLowerCase() + hint.slice(1);
      lines.push(fill(pick(ctx, chroniclePhrases.curiousPostscript), [['hint', lower]]));
    }
  }
  lines.push(fill(pick(ctx, chroniclePhrases.letterSignoff), params));
  return lines.join('\n');
}
