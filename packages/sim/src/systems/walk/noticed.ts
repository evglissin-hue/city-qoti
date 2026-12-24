// What was noticed on a walk, and what becomes of it (docs/spec/23-two-at-the-table.md, 3): the morning's
// card, put right by whoever gets to it, thanked for by whoever it was about, and let go after three days.
// With every last thing put right the next walk is a lap of honor.
import { sightById, WALK, walkWords } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Noticed, SeatId, Sight, TickCtx, Walk, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { findById } from '../../state/entities';
import { residentName } from '../../view/hamlet';
import { dayIndex } from '../economy/time';
import { remember } from '../keepsakes/api';
import { addBond } from '../residents/api';
import { fillAsk } from '../table/words';
import { lineOf, tableDay } from '../table/lines';
import { walkStep } from './pace';
import { sightKey, sightRule, type Right } from './sights';

// --- Noticing --------------------------------------------------------------------------------------------

/** How many a seat (or whoever came along, -1) has noticed on a day. */
export function noticedBy(state: WorldState, by: SeatId | -1, day: number): number {
  let n = 0;
  for (const s of state.walk.noticed) if (s.by === by && s.day === day) n++;
  return n;
}

/** The sight a seat means, when it is near enough to where the walk is; null otherwise. */
export function sightNear(state: WorldState, w: Walk, kind: string, tile: number): Sight | null {
  const s = w.sights.find((x) => x.kind === kind && x.tile === tile);
  return s && Math.abs(s.at - walkStep(w, state.tick)) <= WALK.notice ? s : null;
}

/** It has been noticed already, tonight or on a walk before. */
export function isNoticed(state: WorldState, s: Pick<Sight, 'kind' | 'subject'>): boolean {
  const key = sightKey(s);
  return state.walk.noticed.some((n) => !n.done && sightKey(n) === key);
}

export function noticeSight(state: WorldState, w: Walk, s: Sight, by: SeatId | -1): void {
  state.walk.noticed.push({ ...s, id: state.walk.next, by, day: w.day, from: state.nextId });
  state.walk.next += 1;
}

/**
 * Whoever came along points at some of what was passed by: two in three of them, three at the most. True
 * when they did.
 */
export function pointOut(state: WorldState, w: Walk): boolean {
  if (w.companion === undefined || noticedBy(state, -1, w.day) >= WALK.each) return false;
  const step = walkStep(w, state.tick);
  for (const s of w.sights) {
    if (s.at > step - WALK.passed) break;
    if (isNoticed(state, s) || roll(state, 'points-out', 3, s.tile, w.day) === 0) continue;
    // Something passed long ago (the walk was joined late, a save was opened) is let be.
    if (s.at < step - WALK.passed - WALK.notice) continue;
    noticeSight(state, w, s, -1);
    return true;
  }
  return false;
}

// --- Putting right ----------------------------------------------------------------------------------------

/** How a noticed thing was put right, or null while it still waits. */
export function rightNow(state: WorldState, n: Noticed): Right | null {
  return sightRule(n.kind)?.right(state, n) ?? null;
}

/** The card's day (they change at six) on which what was noticed on an evening is let go. */
export function letGoDay(n: Pick<Noticed, 'day'>): number {
  return n.day + WALK.days + 1;
}

/** The key a noticed thing lies on the card under. */
export function noticedKey(n: Pick<Noticed, 'id'>): string {
  return `walk:${n.id}`;
}

/** What whoever it was about says, now that it is put right. */
function thank(state: WorldState, ctx: TickCtx, n: Noticed, r: Right): void {
  const who = findById(state.residents, r.who ?? n.who);
  const list = sightById.get(n.kind)?.words.right ?? [];
  if (!who || list.length === 0) return;
  if (r.who !== undefined) n.who = r.who;
  const water = /river/.test(n.text) ? 'river' : 'water';
  const line = fillAsk(list[roll(state, 'walk-right', list.length, n.id)]!, [['water', water]]);
  const x = n.tile % MAP_SIZE;
  ctx.events.push({
    e: 'notify',
    kind: 'walk',
    text: fillAsk(walkWords.right[0]!, [
      ['name', residentName(who)],
      ['line', line],
    ]),
    at: [x, (n.tile - x) / MAP_SIZE],
  });
}

/**
 * Looks at what still waits: what has been put right is thanked for, what is over for reasons of its own is
 * dropped, and what nobody got to in its three days is let go, with the rest of its evening. True when
 * anything changed.
 */
export function mindNoticed(state: WorldState, ctx: TickCtx): boolean {
  const list = state.walk.noticed;
  if (list.length === 0) return false;
  const today = tableDay(state.tick);
  let moved = false;
  for (const n of [...list]) {
    if (n.done && lapped(state, n) && today > state.walk.last!.day) {
      list.splice(list.indexOf(n), 1);
      moved = true;
    }
    if (n.done) continue;
    if (sightRule(n.kind)?.gone?.(state, n)) {
      list.splice(list.indexOf(n), 1);
      moved = true;
      continue;
    }
    // The card may have seen it first, after somebody's command: then whose it was is on its stamp.
    const line = lineOf(state, noticedKey(n));
    const right: Right | null = line?.done !== undefined ? { by: line.by ?? [] } : rightNow(state, n);
    if (!right) continue;
    n.done = { day: dayIndex(state.tick), by: right.by ?? [] };
    state.walk.putRight += 1;
    thank(state, ctx, n, right.who === undefined ? (rightNow(state, n) ?? right) : right);
    moved = true;
    if (list.every((x) => x.done)) tell(state, ctx, walkWords.all, n.id);
  }
  // A whole evening's worth goes together: what is left of it is no longer all of it.
  const stale = new Set(list.filter((n) => !n.done && today >= letGoDay(n)).map((n) => n.day));
  if (stale.size > 0) {
    tell(state, ctx, walkWords.letGo, today);
    state.walk.noticed = list.filter((n) => !stale.has(n.day));
    moved = true;
  }
  return moved;
}

function tell(state: WorldState, ctx: TickCtx, list: readonly string[], n: number): void {
  ctx.events.push({ e: 'notify', kind: 'walk', text: list[roll(state, 'walk-says', list.length, n)]! });
}

// --- The lap of honor -------------------------------------------------------------------------------------

/** Put right, and walked past on a lap of honor since: it is kept till morning, for the edition. */
function lapped(state: WorldState, n: Noticed): boolean {
  const last = state.walk.last;
  return n.done !== undefined && last?.lap === true && n.day < last.day;
}

/** Everything noticed has been put right since: the next walk is the town's to give. */
export function lapDue(state: WorldState): boolean {
  const list = state.walk.noticed.filter((n) => !lapped(state, n));
  return list.length > 0 && list.every((n) => n.done !== undefined);
}

/** The lap is walked: everybody who was helped thinks the better of you, and the place it ended at remembers. */
export function finishLap(state: WorldState, ctx: TickCtx, w: Walk): void {
  const helped = [...new Set(state.walk.noticed.filter((n) => n.done && n.day < w.day).map((n) => n.who))]
    .filter((id) => id !== 0 && findById(state.residents, id))
    .sort((a, b) => a - b);
  for (const id of helped) addBond(state, id, 1, 'other');
  if (w.end !== undefined && w.sat >= 0) remember(state, ctx, w.end, 'walk', helped, { n: helped.length });
}
