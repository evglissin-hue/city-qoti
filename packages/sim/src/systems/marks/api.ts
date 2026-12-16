// Scars and anniversaries (P12E; docs/build/cycle-p12-one-valley.md). The only writer of
// `state.marks`. A flood, a raid or a wolf night that cost something leaves a mark on the spot: one
// mark a kind, and a later trouble of the kind adds a line, never a second mark (a later one the town
// turned away adds a line that says so). The mark unlocks its memorial piece; a piece placed within
// MARK_REACH tiles of the mark stands for it, and belongs to the place whose ground is nearest it. A
// year on, the memorial's place draws ANNIVERSARY_DRAW more on the day, and ANNIVERSARY_VISITORS at
// that place keep the year; two kept years make a page at the back of the Town Book, read from the
// mark and never written among the book's pages, so nothing that counts pages sees it.
//
// Every rule is inert on an empty `state.marks`: nothing here runs, draws or writes until a trouble
// has cost the valley something. Deterministic: marks in MARK_KINDS order, decor and places by id,
// no RNG (the Chronicle's variant is chosen, never drawn).
import { content, markWords, type MarkWords } from '@qoti/content';
import { DAYS_PER_YEAR, MAP_SIZE, SEASON_NAMES, TILE_FP } from '../../constants';
import type { Building, Decor, Mark, MarkKind, Place, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { placeState, shownName } from '../../state/evenings';
import { markOf } from '../../state/onevalley';
import { dayIndex } from '../economy/time';
import { placeIndex } from '../places/index';

const S = MAP_SIZE;

/** A memorial stands for its mark within this many tiles of the mark's tile (Chebyshev). _(tune)_ */
export const MARK_REACH = 3;
/** On the day, the memorial's place draws this many more, as a custom's day does. _(tune)_ */
export const ANNIVERSARY_DRAW = 15;
/** Visitors at the memorial's place that evening who keep the year. _(tune)_ */
export const ANNIVERSARY_VISITORS = 12;
/** Kept years that give the anniversary its page. _(tune)_ */
export const ANNIVERSARY_PAGE_YEARS = 2;
/** A memorial belongs to the nearest place whose ground is within this many tiles of it. _(tune)_ */
export const MEMORIAL_PLACE_REACH = 6;
/** The hour the morning letter says it is the day, and the hour the evening is judged (after 21:00's close). */
export const ANNIVERSARY_MORNING_HOUR = 7;
export const ANNIVERSARY_JUDGE_HOUR = 21;

// --- Words -------------------------------------------------------------------------------------

/** A mark kind's words (content/marks.ts). */
export function wordsOf(kind: MarkKind): MarkWords {
  return markWords[kind];
}

/** The memorial piece (a decor def id) of a mark kind. */
export function memorialPiece(kind: MarkKind): string {
  return markWords[kind].piece;
}

/** "Spring 3" for a day index: the day of its season, the same each year. */
export function yearDayText(day: number): string {
  const c = seasonOfDay(day);
  return `${SEASON_NAMES[c.season]} ${c.day}`;
}

/** "Spring 3 of year 2" for a day index. */
export function markDateText(day: number): string {
  return `${yearDayText(day)} of year ${Math.floor(day / DAYS_PER_YEAR) + 1}`;
}

function seasonOfDay(day: number): { season: number; day: number } {
  const inYear = day % DAYS_PER_YEAR;
  const perSeason = DAYS_PER_YEAR / SEASON_NAMES.length;
  return { season: Math.floor(inYear / perSeason), day: (inYear % perSeason) + 1 };
}

/** A building as the words call it ("the sawmill", "the Underbank bakery"). */
export function buildingWords(state: WorldState, b: Building | undefined): string {
  if (!b) return 'the spot';
  const def = content.buildingById.get(b.def);
  const what = (
    (b.trade ? content.tradeById.get(b.trade)?.name : undefined) ??
    def?.name ??
    b.def
  ).toLowerCase();
  const keeper = b.keeperId ? findById(state.residents, b.keeperId) : undefined;
  return keeper ? `the ${keeper.family} ${what}` : `the ${what}`;
}

// --- Geometry ----------------------------------------------------------------------------------

/** Tiles between two tiles, the larger of the two axes (a square reach). */
export function tileDistance(a: number, b: number): number {
  return Math.max(Math.abs((a % S) - (b % S)), Math.abs(Math.floor(a / S) - Math.floor(b / S)));
}

/** The tile a decor piece stands on. */
export function decorTile(d: Pick<Decor, 'fx' | 'fz'>): number {
  return Math.floor(d.fz / TILE_FP) * S + Math.floor(d.fx / TILE_FP);
}

/** True when a piece standing on `tile` would stand for a mark at `markTile`. */
export function withinMarkReach(markTile: number, tile: number): boolean {
  return tileDistance(markTile, tile) <= MARK_REACH;
}

/** The memorial standing for the mark now, or undefined (none placed, or taken up since). */
export function memorialOf(state: WorldState, mark: Mark): Decor | undefined {
  if (mark.memorialId === 0) return undefined;
  const d = findById(state.decor, mark.memorialId);
  return d && d.def === memorialPiece(mark.kind) ? d : undefined;
}

/**
 * The place whose ground is nearest a tile, within MEMORIAL_PLACE_REACH (ties to the lower id), or
 * null. A porch is a household's own seats, never where a town gathers. `places` are sorted by id.
 */
export function nearestPlace(places: readonly Place[], tile: number): Place | null {
  let best: Place | null = null;
  let bestD = MEMORIAL_PLACE_REACH + 1;
  for (const p of places) {
    if (p.household !== undefined) continue;
    let d = bestD;
    for (const t of p.tiles) {
      const k = tileDistance(t, tile);
      if (k < d) d = k;
    }
    if (d < bestD || (d === bestD && best !== null && p.id < best.id)) {
      best = p;
      bestD = d;
    }
  }
  return bestD <= MEMORIAL_PLACE_REACH ? best : null;
}

/** The place the mark's memorial belongs to now, or null (no memorial, or no place near it). */
export function memorialPlace(state: WorldState, mark: Mark, places?: readonly Place[]): Place | null {
  const d = memorialOf(state, mark);
  if (!d) return null;
  return nearestPlace(places ?? placeIndex(state).places, decorTile(d));
}

// --- The calendar --------------------------------------------------------------------------------

/** The day of the mark's first trouble, or -1 for a mark with no lines. */
export function firstDay(mark: Mark): number {
  return mark.lines[0]?.day ?? -1;
}

/** The year (since the valley began) whose anniversary falls on `day`, or -1 when none does. */
export function anniversaryYear(mark: Mark, day: number): number {
  const first = firstDay(mark);
  if (first < 0 || day <= first || (day - first) % DAYS_PER_YEAR !== 0) return -1;
  return Math.floor(day / DAYS_PER_YEAR);
}

/** The next anniversary on or after `today` (days since the valley began). */
export function nextAnniversary(mark: Mark, today: number): number {
  const first = firstDay(mark);
  if (first < 0) return -1;
  const k = Math.max(1, Math.ceil((today - first) / DAYS_PER_YEAR));
  return first + k * DAYS_PER_YEAR;
}

/** True once the mark has its page (two years kept). */
export function markHasPage(mark: Mark): boolean {
  return mark.kept.length >= ANNIVERSARY_PAGE_YEARS;
}

/**
 * Places that draw more today for an anniversary, by place id (ANNIVERSARY_DRAW), or null with none:
 * the draw pass adds it to the place's custom part, so the evening planner reads it as a custom's
 * day. Takes the places being refreshed, never the index, so it can be asked while the index builds.
 */
export function anniversaryDraws(state: WorldState, places: readonly Place[]): Map<string, number> | null {
  if (state.marks.length === 0) return null;
  const today = dayIndex(state.tick);
  let out: Map<string, number> | null = null;
  for (const m of state.marks) {
    if (m.memorialId === 0 || anniversaryYear(m, today) < 0) continue;
    const place = memorialPlace(state, m, places);
    if (!place) continue;
    out ??= new Map();
    out.set(place.id, (out.get(place.id) ?? 0) + ANNIVERSARY_DRAW);
  }
  return out;
}

/** The anniversary (a content anniversary id) has its page: its mark kept two years. */
export function anniversaryFound(state: WorldState, id: string): boolean {
  const def = content.anniversaryById.get(id);
  if (!def?.mark) return false;
  const m = markOf(state, def.mark);
  return m !== undefined && markHasPage(m);
}

/** A festival's ground covers the anniversary's memorial (its twist holds). */
export function anniversaryKeptIn(
  state: WorldState,
  id: string,
  rect: readonly [number, number, number, number],
): boolean {
  const def = content.anniversaryById.get(id);
  const m = def?.mark ? markOf(state, def.mark) : undefined;
  const d = m && markHasPage(m) ? memorialOf(state, m) : undefined;
  if (!d) return false;
  const t = decorTile(d);
  const x = t % S;
  const z = Math.floor(t / S);
  return x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3];
}

/** The content anniversary of a mark kind. */
export function anniversaryOf(kind: MarkKind): (typeof content.anniversaries)[number] | undefined {
  return content.anniversaries.find((a) => a.mark === kind);
}

/** Visitors at a place on its last evening (the evening under way, or the last one closed). */
export function lastVisitors(state: WorldState, placeId: string): number {
  const row = placeState(state, placeId);
  return row ? (row.visitors[row.visitors.length - 1] ?? 0) : 0;
}

/** The place's name now (a seat's rename, else the generated one), or '' without a row. */
export function placeNameOf(state: WorldState, placeId: string): string {
  const row = placeState(state, placeId);
  return row ? shownName(row) : '';
}
