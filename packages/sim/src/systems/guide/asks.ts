// The first asks (docs/spec/12-hearth.md): the two founding families are in at the gate, and each of them wants
// one thing before the bags are down. One asks the Hearth, for a seat, a tree or a way to what the valley is known
// for; the other asks the Ledger, for work that is neither ladders nor carrying. What they ask for is a wish like
// any other, in the book and under the same rules, with three differences that last as long as the guide does: it is
// granted in the very turn it comes true and not at the next stroke, the thanks are said and not posted, and
// whoever asked goes and uses it then and there (./asking.ts).
//
// Nothing here draws from a stream: who asks is a roll of the valley's own (rng/roll.ts), and the words are content.
import { content, type FirstAskDef, type Target } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Building, EntityId, FirstAsk, Household, Resident, TickCtx, WorldState } from '../../contracts';
import { evaluate } from '../../conditions';
import { buildingRect, decorTileX, decorTileZ } from '../../conditions/geo';
import { roll } from '../../rng/roll';
import { findById } from '../../state/entities';
import { landmarkPiece } from '../../state/lean';
import { guideView } from '../../view/seasons';
import { hourOf } from '../economy/time';
import { bindFor, grantWish, liveBinding, makeWish } from '../hearth/wishes';
import { achievable } from '../hearth/wishes/achievable';
import { rememberWish } from '../keepsakes/happenings';
import { pathBetween } from '../movement/paths';
import { hire, isStuck, openJobs, release } from '../residents/jobs';
import { doorOf, isWorkingAge, manhattan } from '../residents/places';
import { ownPlace, shownRound } from './asking';
import { isOwnWorkplace, pathEnd, type GuidePlace } from './goals';
import { guideKind } from './tasks';

const S = MAP_SIZE;
/** Within this many tiles of a spot one is there, whoever is sitting on it. */
const THERE = 2;

// --- Asking -----------------------------------------------------------------------------------------

/** The founding families have just set foot in the valley: each of them asks, if anybody is being shown round. */
export function askFirst(state: WorldState, ctx: TickCtx): void {
  if (!shownRound(state) || state.guide.asks.length > 0) return;
  const rows = content.guide.asks?.[guideKind(state.settings.lean)];
  const [first, second] = state.households;
  if (!rows || !first) return;
  const asker = askerOf(state, first, 0);
  ask(state, ctx, 'hearth', asker, rows.hearth);
  ask(state, ctx, 'ledger', askerOf(state, second ?? first, 1, asker?.id), rows.ledger);
  ctx.events.push({ e: 'guide.step', g: guideView(state) });
}

/** One of the grown-ups of a family, whoever it is in this valley; not somebody who has asked already. */
function askerOf(state: WorldState, h: Household, salt: number, not?: EntityId): Resident | undefined {
  const grown = h.members
    .map((id) => findById(state.residents, id))
    .filter((r): r is Resident => !!r && r.stage === 'adult' && r.id !== not);
  return grown[roll(state, 'first-ask', grown.length, salt)];
}

/** The first of the things on the list that can be done here is the one they ask for. */
function ask(
  state: WorldState,
  ctx: TickCtx,
  lens: FirstAsk['lens'],
  r: Resident | undefined,
  rows: readonly FirstAskDef[],
): void {
  if (!r) return;
  const bind = bindFor(state, r);
  for (const d of rows) {
    const t = content.wishById.get(d.wish);
    if (!t || !evaluate(state, t.when, bind) || evaluate(state, t.target, bind)) continue;
    if (!achievable(state, t.target) || (d.most !== undefined && walkTo(state, bind.home ?? 0) > d.most))
      continue;
    const w = makeWish(state, ctx, r, t, bind, d.variant);
    state.guide.asks.push({
      lens,
      wish: t.id,
      wishId: w.id,
      residentId: r.id,
      householdId: r.householdId,
      had: -1,
      at: -1,
      evening: -1,
    });
    return;
  }
}

/** The walk from a door to what the valley was founded with, in tiles; endless where there is none to be had. */
function walkTo(state: WorldState, home: EntityId): number {
  const mark = landmarkPiece(state);
  const door = doorOf(state, home);
  if (!mark || door < 0) return Infinity;
  const x = decorTileX(mark);
  const z = decorTileZ(mark);
  let least = Infinity;
  for (const [dx, dz] of [
    [0, 2],
    [2, 0],
    [0, -2],
    [-2, 0],
  ] as const) {
    if (x + dx < 0 || z + dz < 0 || x + dx >= S || z + dz >= S) continue;
    const way = pathBetween(state, door, (z + dz) * S + x + dx);
    if (way) least = Math.min(least, way.length);
  }
  return least;
}

// --- Getting it -------------------------------------------------------------------------------------

/**
 * After a turn in which somebody did something, and every couple of seconds besides: whoever has what they asked for
 * is given it there and then, and the family's first evening out at it is written down. Whether anything moved.
 */
export function readAsks(state: WorldState, ctx: TickCtx): boolean {
  let moved = false;
  for (const a of state.guide.asks) {
    if (a.wishId !== 0 && readAsk(state, ctx, a)) moved = true;
    if (a.lens === 'hearth' && a.at >= 0 && a.evening < 0 && isOut(state, a)) {
      a.evening = state.tick;
      rememberFirst(state, ctx, a);
      moved = true;
    }
  }
  return moved;
}

function readAsk(state: WorldState, ctx: TickCtx, a: FirstAsk): boolean {
  const w = findById(state.wishes, a.wishId);
  const r = findById(state.residents, a.residentId);
  const t = content.wishById.get(a.wish);
  if (!w || !r || !t) {
    // They have let it go, or gone themselves: the surveyor's own task is back on the list.
    a.wishId = 0;
    return true;
  }
  if (a.lens === 'ledger') giveWork(state, ctx, r);
  const bind = liveBinding(state, w, t);
  if (!evaluate(state, t.target, bind)) return false;
  a.wishId = 0;
  a.had = state.tick;
  a.at = placeOf(state, a, r, bind.home ?? 0);
  grantWish(state, ctx, w, r, t, true);
  return true;
}

/** Whoever asked for work is first through the door of the first place the players open, whoever else would be. */
function giveWork(state: WorldState, ctx: TickCtx, r: Resident): void {
  const k = r.activity.kind;
  if (!isWorkingAge(r) || r.carry || k === 'arrive' || k === 'leave' || k === 'task') return;
  const now = r.jobId ? findById(state.buildings, r.jobId) : undefined;
  if (now && isOwnWorkplace(now)) return;
  let best: Building | undefined;
  let near = Infinity;
  for (const b of state.buildings) {
    if (!isOwnWorkplace(b) || openJobs(b) <= 0 || isStuck(b)) continue;
    const d = manhattan(r.tile, doorOf(state, b.id));
    if (d < near) {
      near = d;
      best = b;
    }
  }
  if (!best) return;
  if (r.jobId) release(state, r, false, ctx);
  hire(state, r, best, ctx);
}

/** The tile of what they got: the piece or the tree by their door, the far end of the path, the door of the work. */
function placeOf(state: WorldState, a: FirstAsk, r: Resident, home: EntityId): number {
  const target = content.wishById.get(a.wish)!.target;
  if (a.lens === 'ledger') return doorOf(state, r.jobId);
  if ('code' in target) return pathEnd(state, target.params ?? [], (target.ref ?? 'bank') as GuidePlace);
  const b = findById(state.buildings, home);
  if (!('near' in target) || !b) return doorOf(state, home);
  const [x0, z0, x1, z1] = buildingRect(b);
  const gap = (x: number, z: number): number => Math.max(x0 - x, x - x1, 0) + Math.max(z0 - z, z - z1, 0);
  let best = -1;
  let near = Infinity;
  const consider = (x: number, z: number): void => {
    const d = gap(x, z);
    if (d >= near) return;
    near = d;
    best = z * S + x;
  };
  const of: Target = target.near;
  if ('tag' in of) {
    for (const d of state.decor)
      if (content.decorById.get(d.def)?.tags.includes(of.tag)) consider(decorTileX(d), decorTileZ(d));
  } else if ('tree' in of) {
    const by = target.near.within + 1;
    for (let z = Math.max(0, z0 - by); z <= Math.min(S - 1, z1 + by); z++)
      for (let x = Math.max(0, x0 - by); x <= Math.min(S - 1, x1 + by); x++)
        if (state.map.tree[z * S + x]) consider(x, z);
  }
  return best >= 0 ? best : doorOf(state, home);
}

/** The first evening anybody spends at it is when there is something to remember it by. */
function rememberFirst(state: WorldState, ctx: TickCtx, a: FirstAsk): void {
  const r = findById(state.residents, a.residentId);
  const home = findById(state.buildings, findById(state.households, a.householdId)?.homeId ?? 0);
  if (r) rememberWish(state, ctx, { template: a.wish, createdTick: a.had }, r, home);
}

/** It is evening, and one of the family is there. */
function isOut(state: WorldState, a: FirstAsk): boolean {
  const hour = hourOf(state.tick);
  if (hour < content.places.eveningHour || hour >= content.places.homeHour) return false;
  const spot = ownPlace(state, a.householdId)?.tile ?? a.at;
  const h = findById(state.households, a.householdId);
  return !!h?.members.some((id) => {
    const r = findById(state.residents, id);
    return !!r && !r.inside && !r.move && manhattan(r.tile, spot) <= THERE;
  });
}
