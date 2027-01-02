// The two founding families, for whoever plans a day by them (docs/spec/12-hearth.md, The first asks): where
// somebody waits who has just asked for a thing, where they go the moment they have it, and where the family
// spends its evenings from then on. Pure reads of what ./asks.ts writes; in a valley nobody was shown round there
// is nothing to read, and every question here is answered at once.
import { content } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../constants';
import type { Activity, Decor, FirstAsk, Place, Resident, WorldState } from '../../contracts';
import { decorTileX, decorTileZ } from '../../conditions/geo';
import { findById } from '../../state/entities';
import { dayIndex } from '../economy/time';
import { walkGrid } from '../movement/grid';
import { placesNear } from '../places/api';
import { doorOf } from '../residents/places';

const S = MAP_SIZE;
const P = content.places;

/** Below the rain and the storm: nobody stands about in the wet on the chance of a bench. */
export const FIRST_ASK_PRIORITY = 12;
/** How long somebody waits by the door for what they asked for before the day takes them, in ticks. */
export const WAITS = 5 * TICKS_PER_HOUR;
/** How long they have for it once they have it, the walk there included, in ticks. */
export const USES = 4 * TICKS_PER_HOUR;
/** How long after they set foot here whoever wants other work turns down a porter's, in ticks. */
const HOLDS_OUT = TICKS_PER_DAY;
/** The evening hours they keep for a place with nowhere to sit: a tree, the end of a path. */
const STANDS_UNTIL = P.eveningHour + 2;

/**
 * The valley's founder wanted to be shown round, and still is. (A valley nobody said either way for, as the benches
 * found them, has its families at eight in the morning as ever, and they ask for nothing.)
 */
export function shownRound(state: WorldState): boolean {
  return state.settings.guide === true && !state.guide.over;
}

/** Whoever asked for work of their own, and has none yet, is not to be had for a porter on the first day. */
export function holdsOut(state: WorldState, r: Resident): boolean {
  for (const a of state.guide.asks) {
    if (a.residentId !== r.id || a.lens !== 'ledger' || a.wishId === 0) continue;
    const w = findById(state.wishes, a.wishId);
    return !!w && state.tick - w.createdTick < HOLDS_OUT;
  }
  return false;
}

/** The `k`th tile one can stand on by `tile`: itself when it is one, then those round it. -1 with none. */
function standBy(state: WorldState, tile: number, k: number): number {
  const cost = walkGrid(state).cost;
  const x = tile % S;
  const z = (tile - x) / S;
  const free: number[] = [];
  for (const [dx, dz] of AROUND) {
    const nx = x + dx;
    const nz = z + dz;
    if (nx >= 0 && nz >= 0 && nx < S && nz < S && cost[nz * S + nx]! > 0) free.push(nz * S + nx);
  }
  return free.length === 0 ? -1 : free[k % free.length]!;
}

const AROUND = [
  [0, 0],
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
] as const;

/** How far from what they asked for a seat may stand and still be where they sit of an evening, in tiles. */
function reachOf(a: FirstAsk): number {
  // At the end of a path one looks about for somewhere to sit down; a bench is the bench.
  return a.wish.startsWith('a-way-to-') ? 9 : 3;
}

/** The family's own place of an evening: the seats nearest to what they asked for. Undefined while there are none. */
export function ownPlace(state: WorldState, householdId: number): Place | undefined {
  for (const a of state.guide.asks) {
    if (a.lens !== 'hearth' || a.householdId !== householdId || a.at < 0) continue;
    let best: Place | undefined;
    let near = Infinity;
    for (const p of placesNear(state, a.at, reachOf(a))) {
      if (p.household !== undefined || p.source === 'host' || p.seats <= p.childSeats) continue;
      const d = manhattan(p.tile, a.at);
      if (d < near) {
        near = d;
        best = p;
      }
    }
    return best;
  }
  return undefined;
}

function manhattan(a: number, b: number): number {
  const ax = a % S;
  const bx = b % S;
  return Math.abs(ax - bx) + Math.abs((a - ax) / S - (b - bx) / S);
}

/**
 * The family has what it asked for and has not had an evening at it yet: tonight they put their tools down at five,
 * builders and porters or not, and whoever asked leaves the shopping to somebody else.
 */
export function firstEveningDue(state: WorldState, r: Resident): boolean {
  for (const a of state.guide.asks)
    if (a.lens === 'hearth' && a.householdId === r.householdId) return a.at >= 0 && a.evening < 0;
  return false;
}

/** Whether it was this one who asked, and not somebody else of the family. */
export const asked = (state: WorldState, r: Resident): boolean =>
  state.guide.asks.some((a) => a.residentId === r.id);

/** As far as one goes of an ordinary evening; past it, it is an outing. */
const A_STROLL = 30;

/** They go to their own place on the first evening, and on two in three after it; one in three where it is a long walk. */
export function goesThere(state: WorldState, r: Resident): boolean {
  const a = state.guide.asks.find((x) => x.lens === 'hearth' && x.householdId === r.householdId);
  if (!a || a.at < 0) return false;
  if (a.evening < 0) return true;
  const home = doorOf(state, findById(state.households, r.householdId)?.homeId ?? 0);
  const third = (r.id + dayIndex(state.tick)) % 3 === 0;
  return home >= 0 && manhattan(home, a.at) > A_STROLL ? third : !third;
}

/**
 * The schedule override (residents/overrides.ts). Whoever asked waits outside their door for the first hours, where
 * they can be seen to want something; whoever has just got it goes and uses it, whatever the hour says; and where
 * there is nothing to sit on, the family goes and stands there of an evening.
 */
export function firstAsker(state: WorldState, r: Resident, hour: number): Activity | null {
  for (const a of state.guide.asks) {
    if (a.residentId === r.id) {
      const now = waitsOrUses(state, r, a, hour);
      if (now) return now;
    }
    if (a.lens !== 'hearth' || a.householdId !== r.householdId || a.at < 0 || r.stage === 'child') continue;
    if (
      hour < P.eveningHour ||
      hour >= STANDS_UNTIL ||
      !goesThere(state, r) ||
      ownPlace(state, a.householdId)
    )
      continue;
    return leisureAt(standBy(state, a.at, memberIndex(state, r)));
  }
  return null;
}

function waitsOrUses(state: WorldState, r: Resident, a: FirstAsk, hour: number): Activity | null {
  if (hour < 6 || hour >= P.eveningHour) return null;
  if (a.wishId !== 0) {
    const w = findById(state.wishes, a.wishId);
    const home = findById(state.households, r.householdId)?.homeId ?? 0;
    if (!w || state.tick - w.createdTick >= WAITS) return null;
    return leisureAt(doorOf(state, home));
  }
  if (a.lens !== 'hearth' || a.had < 0 || state.tick - a.had >= USES) return null;
  return leisureAt(standBy(state, a.at, 0));
}

const leisureAt = (tile: number): Activity | null => (tile < 0 ? null : { kind: 'leisure', tile });

const memberIndex = (state: WorldState, r: Resident): number =>
  Math.max(0, findById(state.households, r.householdId)?.members.indexOf(r.id) ?? 0);

/**
 * The seat somebody is trying out by day, the minute they got it: an evening's sitters are the round's to place, and
 * there is no round in the morning. Read by the agent frame alone.
 */
export function seatTriedOut(state: WorldState, r: Resident): Decor | undefined {
  if (r.move || r.activity.kind !== 'leisure') return undefined;
  for (const a of state.guide.asks) {
    if (a.residentId !== r.id || a.lens !== 'hearth' || a.had < 0 || state.tick - a.had >= USES) continue;
    if (r.activity.tile !== r.tile || manhattan(r.tile, a.at) > 2) return undefined;
    return state.decor.find(
      (d) => decorTileZ(d) * S + decorTileX(d) === a.at && (content.decorById.get(d.def)?.seats ?? 0) > 0,
    );
  }
  return undefined;
}
