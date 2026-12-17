// P12E: the writers of `state.marks` (./api.ts has the rules they read). The three troubles each make
// one call here: `markFlood` from the flood, `markRaid` from the raid's end, `markWolves` from the
// wolves' morning. The decor commands call `settleMemorials`, and the hourly system (./index.ts)
// judges the anniversaries. Nothing here draws on the RNG.
import { content, markPhrases, townBookPhrases } from '@qoti/content';
import { DAYS_PER_YEAR, MAP_SIZE } from '../../constants';
import type {
  Building,
  EntityId,
  LiveRaid,
  Mark,
  MarkKind,
  MarkLine,
  MarkSpared,
  TickCtx,
  WorldState,
} from '../../contracts';
import { findById } from '../../state/entities';
import { isStandard } from '../../state/hamlet';
import { markOf, sortMarks } from '../../state/onevalley';
import { townView } from '../../view';
import { fillText } from '../../view/hamlet';
import { anniversaryText, marksView } from '../../view/marks';
import { townBookView } from '../../view/townBook';
import { chronicle } from '../chronicle/api';
import { dayIndex } from '../economy/time';
import { frontOf, heldValue } from '../threats/api';
import type { FloodToll } from '../weather';
import {
  ANNIVERSARY_PAGE_YEARS,
  ANNIVERSARY_VISITORS,
  anniversaryOf,
  anniversaryYear,
  buildingWords,
  decorTile,
  firstDay,
  lastVisitors,
  memorialOf,
  memorialPiece,
  memorialPlace,
  placeNameOf,
  withinMarkReach,
  wordsOf,
} from './api';

const S = MAP_SIZE;

function at(tile: number): [number, number] {
  return [tile % S, Math.floor(tile / S)];
}

/** What each state last sent (derived, never saved): a seat that joins gets the snapshot's marks. */
const sent = new WeakMap<WorldState, string>();

/** Tells both lenses the marks moved. */
export function marksChanged(state: WorldState, ctx: TickCtx): void {
  const m = marksView(state);
  sent.set(state, JSON.stringify(m));
  ctx.events.push({ e: 'marks.updated', m });
}

/** Sends the marks when what the lenses read has moved since the last send (checked hourly). */
export function marksIfMoved(state: WorldState, ctx: TickCtx): void {
  const m = marksView(state);
  const key = JSON.stringify(m);
  if (sent.get(state) === key) return;
  sent.set(state, key);
  ctx.events.push({ e: 'marks.updated', m });
}

/**
 * A mark keeps its first line and the latest few: a valley years old has had many wolf nights, and
 * its card (and its save) should not list every one. _(tune)_
 */
export const MARK_LINES_KEPT = 6;

/** Adds a later line, dropping the oldest after the first once the mark is full. */
function addLine(mark: Mark, line: MarkLine): void {
  mark.lines.push(line);
  while (mark.lines.length > MARK_LINES_KEPT) mark.lines.splice(1, 1);
}

/** Where a trouble cost something: the spot and the building that says so. */
export interface MarkAt {
  tile: number;
  buildingId: EntityId;
}

/**
 * A trouble of `kind` came today. `at` when it cost something: the first makes the mark (and unlocks
 * its memorial, with a letter that says where it can stand and why), a later one adds a line. Without
 * `at` it cost nothing: a line that says the town turned it away (`spared`), only on a mark that
 * already stands. Standard valleys only.
 */
export function markTrouble(
  state: WorldState,
  ctx: TickCtx,
  kind: MarkKind,
  where: MarkAt | null,
  spared?: MarkSpared,
): void {
  if (!isStandard(state)) return;
  const day = dayIndex(state.tick);
  const mark = markOf(state, kind);
  if (!where) {
    if (!mark || spared === undefined) return;
    addLine(mark, { day, spared });
    marksChanged(state, ctx);
    return;
  }
  if (mark) {
    addLine(mark, { day });
    marksChanged(state, ctx);
    return;
  }
  const made: Mark = {
    kind,
    tile: where.tile,
    buildingId: where.buildingId,
    lines: [{ day }],
    memorialId: 0,
    kept: [],
  };
  state.marks.push(made);
  sortMarks(state);
  const piece = memorialPiece(kind);
  if (!state.hearth.unlocked.includes(piece)) state.hearth.unlocked.push(piece);
  // A piece already standing in reach (a sandbox valley's, say) stands for it at once.
  settleMemorials(state);
  const building = findById(state.buildings, where.buildingId);
  ctx.events.push({
    e: 'notify',
    kind: 'letter',
    text: fillText(wordsOf(kind).made, [['building', buildingWords(state, building)]]),
    at: at(where.tile),
  });
  ctx.events.push({ e: 'town.updated', t: townView(state) });
  marksChanged(state, ctx);
}

/** The richest of these buildings (goods held, by value), ties to the lower id. */
function richest(state: WorldState, ids: readonly EntityId[]): Building | undefined {
  let best: Building | undefined;
  let bestV = -1;
  for (const id of ids) {
    const b = findById(state.buildings, id);
    if (!b) continue;
    const v = heldValue(b);
    if (v > bestV || (v === bestV && best && b.id < best.id)) {
      best = b;
      bestV = v;
    }
  }
  return best;
}

/**
 * The flood's one call (systems/weather `flood`): a flood that stood in a building marks the richest
 * one it reached, at its door; one wholly kept off (sandbags, or the bank's shelter) adds a spared
 * line to a mark that already stands.
 */
export function markFlood(state: WorldState, ctx: TickCtx, toll: FloodToll): void {
  if (toll.hit.length > 0) {
    const b = richest(state, toll.hit);
    if (b) markTrouble(state, ctx, 'flood', { tile: frontOf(b), buildingId: b.id });
    return;
  }
  if (toll.spared.length === 0) return;
  const by = toll.spared.some(([, why]) => why === 'sandbags') ? 'sandbags' : 'shelter';
  markTrouble(state, ctx, 'flood', null, by);
}

/** The building with the most in `m`, ties to the lower id; buildings gone since are skipped. */
function most(state: WorldState, m: Map<EntityId, number>): Building | undefined {
  let best: Building | undefined;
  let top = 0;
  for (const id of [...m.keys()].sort((a, b) => a - b)) {
    const b = findById(state.buildings, id);
    const n = m.get(id)!;
    if (b && n > top) {
      best = b;
      top = n;
    }
  }
  return best;
}

/**
 * The raid's one call (systems/raids `endRaid`, after its raiders are counted): a raid that got away
 * with goods marks the building it took the most from (by value), else, having done damage, the
 * building most of its band went for; one repelled with nothing lost adds a spared line.
 */
export function markRaid(state: WorldState, ctx: TickCtx, raid: LiveRaid, damage: number): void {
  const taken = new Map<EntityId, number>();
  const went = new Map<EntityId, number>();
  for (const r of raid.raiders) {
    if (r.target === 0) continue;
    went.set(r.target, (went.get(r.target) ?? 0) + 1);
    if (r.state === 'captured') continue;
    let v = 0;
    // A unit counts one more than its price, so a load of something cheap still says where it came from.
    for (const [g, n] of r.load) v += n * ((content.goods[g]?.basePrice ?? 0) + 1);
    if (v > 0) taken.set(r.target, (taken.get(r.target) ?? 0) + v);
  }
  const b = most(state, taken) ?? (damage > 0 ? most(state, went) : undefined);
  if (b) {
    markTrouble(state, ctx, 'raid', { tile: frontOf(b), buildingId: b.id });
    return;
  }
  if (taken.size === 0 && damage === 0) markTrouble(state, ctx, 'raid', null, 'repelled');
}

/**
 * The wolves' one call (systems/raids/wolves at 05:00): a night the pack came down to a farm marks
 * that farm; a night it found no farm to its taste adds a spared line.
 */
export function markWolves(state: WorldState, ctx: TickCtx, farm: Building | null): void {
  if (farm) markTrouble(state, ctx, 'wolves', { tile: frontOf(farm), buildingId: farm.id });
  else markTrouble(state, ctx, 'wolves', null, 'guarded');
}

/**
 * Settles which piece stands for each mark: a memorial taken up (or moved out of reach) stands for it
 * no more, and with none the lowest-id piece of its kind within reach takes its place. True when a
 * mark's memorial changed (and, with `ctx`, says so). Called by the decor commands and hourly.
 */
export function settleMemorials(state: WorldState, ctx?: TickCtx): boolean {
  if (state.marks.length === 0) return false;
  let changed = false;
  for (const m of state.marks) {
    if (m.memorialId !== 0) {
      const d = memorialOf(state, m);
      if (d && withinMarkReach(m.tile, decorTile(d))) continue;
      m.memorialId = 0;
      changed = true;
    }
    const piece = memorialPiece(m.kind);
    let best = 0;
    for (const d of state.decor) {
      if (d.def !== piece || !withinMarkReach(m.tile, decorTile(d))) continue;
      if (best === 0 || d.id < best) best = d.id;
    }
    if (best !== 0) {
      m.memorialId = best;
      changed = true;
    }
  }
  if (changed && ctx) marksChanged(state, ctx);
  return changed;
}

/** "A year", "Two years", "5 years": how long ago the mark's day was, for the morning letter. */
function agoText(years: number): string {
  return markPhrases.ago[years] ?? `${years} years`;
}

/** The morning of an anniversary: a letter in both lenses, pinned on the memorial. */
export function anniversaryMorning(state: WorldState, ctx: TickCtx): void {
  const today = dayIndex(state.tick);
  for (const m of state.marks) {
    const year = anniversaryYear(m, today);
    if (year < 0) continue;
    const d = memorialOf(state, m);
    const place = d ? memorialPlace(state, m) : null;
    if (!d || !place) continue;
    const years = (today - firstDay(m)) / DAYS_PER_YEAR;
    ctx.events.push({
      e: 'notify',
      kind: 'letter',
      text: fillText(wordsOf(m.kind).today, [
        ['ago', agoText(years)],
        ['place', placeNameOf(state, place.id) || townBookPhrases.anyPlace],
      ]),
      at: at(decorTile(d)),
    });
  }
}

/**
 * The evening's close for each mark whose day it is (after 21:00's tally): ANNIVERSARY_VISITORS at
 * the memorial's place keep the year; the second kept year writes its page (a Chronicle line and a
 * letter; the book's own pages, renown, hints and callings are untouched). True when a year was kept.
 */
export function judgeAnniversaries(state: WorldState, ctx: TickCtx): boolean {
  const today = dayIndex(state.tick);
  // No evening was held today (a storm, or no places yet): nothing to judge.
  if (state.evenings.tonight.day !== today) return false;
  let kept = false;
  for (const m of state.marks) {
    const year = anniversaryYear(m, today);
    if (year < 0 || m.kept.includes(year)) continue;
    const place = memorialPlace(state, m);
    if (!place || lastVisitors(state, place.id) < ANNIVERSARY_VISITORS) continue;
    m.kept.push(year);
    kept = true;
    if (m.kept.length !== ANNIVERSARY_PAGE_YEARS) continue;
    const def = anniversaryOf(m.kind);
    if (!def) continue;
    const where = placeNameOf(state, place.id) || townBookPhrases.anyPlace;
    const text = anniversaryText(state, m);
    const d = memorialOf(state, m);
    chronicle(state, ctx, 'anniversary-page', {
      text: [
        ['page', def.name],
        ['place', where],
        ['text', text],
      ],
      variant: year,
      ...(d && { snapshot: { focus: at(decorTile(d)), radius: 8 } }),
    });
    ctx.events.push({
      e: 'notify',
      kind: 'letter',
      text: fillText(markPhrases.page, [
        ['page', def.name],
        ['place', where],
        ['text', text],
      ]),
    });
    ctx.events.push({ e: 'townBook.updated', t: townBookView(state) });
  }
  return kept;
}
