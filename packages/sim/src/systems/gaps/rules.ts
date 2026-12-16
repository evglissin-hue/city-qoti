// The three R2 gap rules (docs/spec/19-evenings.md, Gaps), read once an evening at 21:10 from Village
// rank on a fair evening. Numbers come from content.gaps (threshold, openAfter, closeAfter). Each rule
// walks its candidates in sorted order and keeps `state.gaps.streaks` (sorted by kind, then subject,
// compared with `<`): a (kind, subject) has one streak, toward opening while no gap is open for it,
// toward closing while one is. A streak is deleted when its condition fails on an evaluated evening,
// when its gap opens and when its gap closes. Pure of everything but saved state and the place index.
import { content, type GapDef, type GapKind } from '@qoti/content';
import { MAP_SIZE, RoundFlags } from '../../constants';
import type { EntityId, GapStreak, PlaceId, SeatId, TickCtx, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { placeState } from '../../state/evenings';
import { dayIndex } from '../economy/time';
import { sellsTreats, treatsOnShelf } from '../market/round';
import { placeById, placesNear, placeServes } from '../places/api';
import { closeGap, dropGap, findGap, openGap } from './api';
import { buildingCredit, placeCredit } from './credit';
import {
  darkDoorFront,
  darkDoorSeason,
  darkDoorStore,
  darkDoorSubject,
  doorLanternSeats,
  doorWatched,
  richestStores,
} from './darkDoor';
import { homeStreet, streetsByTile } from './homeStreet';
import { householdKeptIn } from '../residents/keptIn';

/** How near a place must be to a shop to count as walking by it (the spec's "within 3 tiles"). */
const NEAR_TILES = 3;

/** One evening's pass over the rules: whether anything a viewer sees changed. */
export interface GapPass {
  state: WorldState;
  ctx: TickCtx;
  changed: boolean;
  /**
   * The rule being read may open a gap: the town can build what would close it (achievable.ts).
   * When it cannot, its opening streaks hold as they are, and open gaps still close or drop.
   */
  canOpen?: boolean;
  /**
   * R2X: whether something could close a gap of this kind about this subject where it stands (R2E's
   * placement rule, view/health.ts gapClosable). A gap nothing could close is never opened: the audit
   * flagged a shop with no room for a seat near its door.
   */
  closable?: (kind: GapKind, subject: string, tile: number) => boolean;
}

// --- streaks -------------------------------------------------------------------------------------

function before(a: GapStreak, kind: GapKind, subject: string): boolean {
  return a.kind < kind || (a.kind === kind && a.subject < subject);
}

function streakIndex(state: WorldState, kind: GapKind, subject: string): number {
  const list = state.gaps.streaks;
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (before(list[mid]!, kind, subject)) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Counts one more evening on the streak (making it at 1), marks it held tonight, returns its count. */
function bump(state: WorldState, held: Set<string>, kind: GapKind, subject: string): number {
  const list = state.gaps.streaks;
  const at = streakIndex(state, kind, subject);
  const row = list[at];
  held.add(subject);
  if (row && row.kind === kind && row.subject === subject) {
    row.n += 1;
    return row.n;
  }
  list.splice(at, 0, { kind, subject, n: 1 });
  return 1;
}

function clearStreak(state: WorldState, kind: GapKind, subject: string): void {
  const at = streakIndex(state, kind, subject);
  const row = state.gaps.streaks[at];
  if (row && row.kind === kind && row.subject === subject) state.gaps.streaks.splice(at, 1);
}

/** Deletes this kind's streaks that did not hold tonight (the condition failed, or nothing was evaluated). */
function sweep(state: WorldState, kind: GapKind, held: ReadonlySet<string>): void {
  const list = state.gaps.streaks;
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i]!;
    if (s.kind === kind && !held.has(s.subject)) list.splice(i, 1);
  }
}

// --- one subject's evening -----------------------------------------------------------------------

interface Reading {
  /** The opening condition holds tonight. */
  opens: boolean;
  /** The number the words quote (read only when a gap opens or is refreshed). */
  n: number;
  /** The closing condition holds tonight (read only while a gap is open). */
  closes: boolean;
  /** Who is credited when it closes (read only then). */
  closers: () => SeatId[];
  /** Refresh the open gap's number while the opening condition holds. */
  refresh: boolean;
}

function advance(
  pass: GapPass,
  held: Set<string>,
  def: GapDef,
  subject: string,
  tile: number,
  r: Reading,
): void {
  const { state, ctx } = pass;
  const gap = findGap(state, def.kind, subject);
  if (!gap) {
    if (!r.opens) return;
    if (pass.canOpen === false || (pass.closable && !pass.closable(def.kind, subject, tile))) {
      // Nothing the town can build would close it yet: keep the streak, open nothing.
      const at = streakIndex(state, def.kind, subject);
      const row = state.gaps.streaks[at];
      if (row && row.kind === def.kind && row.subject === subject) held.add(subject);
      return;
    }
    if (bump(state, held, def.kind, subject) < def.openAfter) return;
    clearStreak(state, def.kind, subject);
    openGap(state, ctx, def.kind, subject, tile, r.n);
    pass.changed = true;
    return;
  }
  // P3A (the class behind the audit's gap-dead-end): a gap nothing could close any more (the lots
  // around the shop filled in after it opened) is not left open, a tag with no remedy. It reopens by
  // itself when ground frees up. A gap that is closing tonight closes with its credit as usual. The
  // two seat kinds only: a place's missing outlet is looked for by walking every building def over
  // the ground nearby, which is dear to repeat on every open gap every evening.
  if (!r.closes && def.kind !== 'nothingToSell' && pass.closable && !pass.closable(def.kind, subject, tile)) {
    dropGap(state, ctx, gap);
    clearStreak(state, def.kind, subject);
    pass.changed = true;
    return;
  }
  if (r.refresh && r.opens && gap.n !== r.n) {
    gap.n = r.n;
    pass.changed = true;
  }
  if (!r.closes) return;
  if (bump(state, held, def.kind, subject) < def.closeAfter) return;
  clearStreak(state, def.kind, subject);
  closeGap(state, ctx, gap, r.closers());
  pass.changed = true;
}

/** Removes open gaps of this kind whose subject is gone: no credit, no count, no listing. */
function dropGone(pass: GapPass, kind: GapKind, gone: (subject: string) => boolean): void {
  for (const gap of [...pass.state.gaps.open]) {
    if (gap.kind !== kind || !gone(gap.subject)) continue;
    dropGap(pass.state, pass.ctx, gap);
    clearStreak(pass.state, kind, gap.subject);
    pass.changed = true;
  }
}

function last(list: readonly number[]): number {
  return list.length > 0 ? list[list.length - 1]! : 0;
}

function def(kind: GapKind): GapDef {
  return content.gapByKind.get(kind)!;
}

// --- a place with nothing to sell ----------------------------------------------------------------

function nothingToSell(pass: GapPass): void {
  const { state } = pass;
  const d = def('nothingToSell');
  const today = dayIndex(state.tick);
  const held = new Set<string>();
  dropGone(pass, d.kind, (s) => !placeState(state, s) || !placeById(state, s));
  for (const row of state.places) {
    if (row.seenDay !== today && !findGap(state, d.kind, row.id)) continue;
    const place = placeById(state, row.id);
    if (!place) continue;
    const v = last(row.visitors);
    const s = last(row.served);
    advance(pass, held, d, row.id, place.tile, {
      opens: v >= d.threshold && s === 0,
      n: v,
      closes: s > 0,
      refresh: true,
      closers: () => {
        let outlets: EntityId[] = placeServes(state, place);
        if (outlets.length === 0) {
          outlets = place.outlets.filter((id) => {
            const b = findById(state.buildings, id);
            return !!b && sellsTreats(state, b);
          });
        }
        return buildingCredit(state, outlets);
      },
    });
  }
  sweep(state, d.kind, held);
}

// --- a shop nobody passes ------------------------------------------------------------------------

function nobodyPasses(pass: GapPass): void {
  const { state } = pass;
  const d = def('nobodyPasses');
  // R3X: the outlet's own evening customers (Building.roundSales, one a sale, stops and passing trade
  // alike), read for the evening the round wrote them under. The gaps pass runs only when
  // `tonight.day` is today (gaps/index.ts), so a row of an earlier day is a quiet evening: 0.
  const tonight = state.evenings.tonight.day;
  const held = new Set<string>();
  dropGone(pass, d.kind, (s) => !findById(state.buildings, Number(s.slice('building:'.length))));
  for (const b of state.buildings) {
    const subject = `building:${b.id}`;
    const open = findGap(state, d.kind, subject);
    if (!open && !(sellsTreats(state, b) && treatsOnShelf(state, b))) continue;
    const tile = b.z * MAP_SIZE + b.x;
    const customers = b.roundSales && b.roundSales.day === tonight ? b.roundSales.customers : 0;
    // Credit only: the seats who laid the place near the shop that drew best tonight.
    let best: PlaceId | undefined;
    let bestVisitors = -1;
    for (const p of placesNear(state, tile, NEAR_TILES)) {
      const row = placeState(state, p.id);
      const v = row ? last(row.visitors) : 0;
      if (v > bestVisitors) {
        bestVisitors = v;
        best = p.id;
      }
    }
    advance(pass, held, d, subject, tile, {
      opens: customers < d.threshold,
      n: customers,
      closes: customers >= d.threshold,
      refresh: true,
      closers: () => placeCredit(state, best === undefined ? undefined : placeById(state, best)),
    });
  }
  sweep(state, d.kind, held);
}

// --- nowhere to go -------------------------------------------------------------------------------

interface StreetTally {
  stayed: number;
  went: number;
  /** Arrived place stops tonight by the households that went out, by place. */
  visits: Map<PlaceId, number>;
}

function nowhereToGo(pass: GapPass): void {
  const { state } = pass;
  const d = def('nowhereToGo');
  const held = new Set<string>();
  const streetIds = new Set<EntityId>();
  const byTile = streetsByTile(state);
  for (const street of state.streets) streetIds.add(street.id);
  dropGone(pass, d.kind, (s) => !streetIds.has(Number(s.slice('street:'.length))));

  const tallies = new Map<EntityId, StreetTally>();
  const today = dayIndex(state.tick);
  for (const h of state.households) {
    // P12B: a household kept in while a raid's signs are out stayed in for fear, not for want of a place.
    if (householdKeptIn(state, h, today)) continue;
    let planned = false;
    let went = false;
    const arrivedAt: PlaceId[] = [];
    for (const id of h.members) {
      const r = findById(state.residents, id);
      if (!r || (r.stage !== 'young' && r.stage !== 'adult') || !r.round) continue;
      planned = true;
      for (const stop of r.round) {
        if (stop.kind === 'shop' || stop.kind === 'visit' || !(stop.flags & RoundFlags.arrived)) continue;
        went = true;
        arrivedAt.push(stop.place);
      }
    }
    if (!planned) continue;
    const street = homeStreet(state, h.homeId, byTile);
    if (street === undefined) continue;
    let t = tallies.get(street);
    if (!t) {
      t = { stayed: 0, went: 0, visits: new Map() };
      tallies.set(street, t);
    }
    if (went) {
      t.went += 1;
      for (const p of arrivedAt) t.visits.set(p, (t.visits.get(p) ?? 0) + 1);
    } else t.stayed += 1;
  }

  for (const street of state.streets) {
    const t = tallies.get(street.id) ?? { stayed: 0, went: 0, visits: new Map<PlaceId, number>() };
    advance(pass, held, d, `street:${street.id}`, street.anchor, {
      opens: t.stayed >= d.threshold,
      n: t.stayed,
      closes: t.went > 0 && t.went * 2 >= t.went + t.stayed,
      refresh: true,
      closers: () => {
        let top: PlaceId | undefined;
        let most = 0;
        for (const [p, c] of t.visits) {
          if (c > most || (c === most && top !== undefined && p < top)) {
            top = p;
            most = c;
          }
        }
        return placeCredit(state, top === undefined ? undefined : placeById(state, top));
      },
    });
  }
  sweep(state, d.kind, held);
}

// --- a dark door (P12B) ---------------------------------------------------------------------------

/**
 * One of the three richest stores (content's `threshold`) has a door front nobody will watch tonight,
 * `openAfter` evenings running while the bandits' interest is rising or high (darkDoor.ts). It closes
 * when the door is watched tonight `closeAfter` evenings running, crediting whoever laid the lanterns
 * lighting it. A store that is no longer among the richest, or a calm season, drops the gap unclosed.
 */
function darkDoor(pass: GapPass): void {
  const { state } = pass;
  const d = def('darkDoor');
  const held = new Set<string>();
  const rich = darkDoorSeason(state) ? richestStores(state, d.threshold) : [];
  const subjects = new Set(rich.map(darkDoorSubject));
  dropGone(pass, d.kind, (s) => !subjects.has(s) || !darkDoorStore(state, s));
  rich.forEach((b, i) => {
    const front = darkDoorFront(b);
    const dark = !doorWatched(state, front);
    advance(pass, held, d, darkDoorSubject(b), front, {
      opens: dark,
      n: i + 1,
      closes: !dark,
      refresh: false,
      closers: () => doorLanternSeats(state, front),
    });
  });
  sweep(state, d.kind, held);
}

/**
 * R2X: a Hamlet whose growth waits on its evenings reads the nowhere-to-go rule alone, so the town is
 * told in the feed what would bring newcomers (the caller has checked the evening and the weather).
 */
export function keepQuietStreets(pass: GapPass, achievable: (kind: GapKind) => boolean): void {
  pass.canOpen = achievable('nowhereToGo');
  nowhereToGo(pass);
  pass.canOpen = true;
}

/** Reads the three R2 rules once, and P12B's dark door. The caller has checked rank, the evening and the weather. */
export function keepGaps(pass: GapPass, achievable: (kind: GapKind) => boolean): void {
  pass.canOpen = achievable('nothingToSell');
  nothingToSell(pass);
  pass.canOpen = achievable('nobodyPasses');
  nobodyPasses(pass);
  pass.canOpen = achievable('nowhereToGo');
  nowhereToGo(pass);
  // P12B: the fifth gap, a rich store's dark door.
  pass.canOpen = achievable('darkDoor');
  darkDoor(pass);
  pass.canOpen = true;
}
