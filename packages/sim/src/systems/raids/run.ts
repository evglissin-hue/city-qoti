// Raid resolution: docs/spec/14-challenge.md, Raid resolution, the seven steps.
// 1. Raiders spawn at the telegraphed edge at dusk, morale 10, carrying up to 8 units each.
// 2. They path to the most valuable stores; walls and shut gates are broken by hit points over time
//    (systems/defenses), open gates are walked through.
// 3. Towers lower the morale of raiders in range (systems/defenses).
// 4. The Watch posts at its guard points (or the richest store) and intercepts raiders within 8
//    tiles; in contact each side loses morale by the other's strength. A raider at 0 flees, or is
//    captured with 2 or more Watch members beside them; a member at 0 is shaken, goes home and
//    rests a day. Nobody is hurt.
// 5. A raider at a store takes up to 8 of its most valuable goods, lowers its condition by 20%,
//    and runs for the edge; goods carried by a captured raider are recovered. A store with the
//    Watch at its door holds: the raider waits beside them, losing heart, until one side breaks.
// 6. The bell sends everyone indoors (systems/watch/overrides); folk caught outside near raiders
//    get a fright (-10 mood).
// 7. The raid ends when no raiders are left on the map, or at dawn.
// Eyes on the street: as the raid starts, places with a crowd under a lantern hold (held.ts):
// their folk stay out and take no fright until HOLD_UNTIL_HOUR, raiders plan round their ground, a
// raider who has lost his nerve (HELD_NERVE) will not step onto it and breaks off, one on it loses
// heart by the crowd (systems/defenses), and a holding place is never a target.
// Morale moves in 1/1024 steps, so every sum is exact on every machine.
import { content } from '@qoti/content';
import {
  MAP_SIZE,
  RAID_HISTORY_MAX,
  RAIDER_CARRY,
  RAIDER_MORALE,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '../../constants';
import type {
  Building,
  EntityId,
  LiveRaid,
  RaidHeld,
  RaidResultView,
  RaidSide,
  Raider,
  Resident,
  TickCtx,
  WatchInRaid,
  WorldState,
} from '../../contracts';
import { findById } from '../../state/entities';
import { buildingView } from '../../view';
import { heldViews, raidView, threatView, watchView } from '../../view/seasons';
import { chronicle } from '../chronicle/api';
import { stowNearest } from '../logistics/stores';
import { findPath } from '../movement/astar';
import { walkPermille } from '../movement/factors';
import { moveResident } from '../movement/api';
import { advance, tileTicks } from '../movement';
import { addRenown } from '../renown/api';
import { addMoodModifier } from '../residents/api';
import { comingDoors } from '../projects/turnout';
import { frontOf, guardedDoor, richestStores, towers, valuables } from '../threats/api';
import { invalidateRaiderGrid, raiderGrid, wallAt } from './grid';
import { HELD_NERVE, heldBuilding, holding, holdingNow, judgeHeld, onHeldGround } from './held';
import { rememberRaid, rememberWatch } from '../keepsakes/happenings';
import { markRaid } from '../marks/write';

const S = MAP_SIZE;

/** Morale units: 1024 to a point. */
export const UNIT = 1024;
/** Raider morale lost per tick per Watch member in contact, x training x Watch morale / 10000. */
export const CONTACT = 48;
/** Watch morale lost per tick per raider in contact (x1.5 on Fierce). */
export const RAIDER_HIT = 20;
/** Raiders frighten folk outdoors within this many tiles; the Watch intercepts within 8. */
export const FRIGHT_RANGE = 5;
export const INTERCEPT_RANGE = 8;
export const FRIGHT_MOOD = -10;
/** The share of a store's condition a raider's visit takes, percent. */
export const LOOT_CONDITION = 20;
/** Renown for a raid repelled, and one held with nothing stolen. */
export const RENOWN_REPELLED = 2;
export const RENOWN_HELD = 3;
/** Watch morale after a raid: up for a win, down for a loss. */
export const MORALE_SWING = 5;
/** Raiders come out of the strip this deep along their side. */
export const SPAWN_DEPTH = 8;
/** Raiders run: percent of a walker's ticks per tile. */
export const RAIDER_PACE = 60;
/** A raid lasts until dawn: twelve hours from dusk. */
export const RAID_TICKS = 12 * TICKS_PER_HOUR;

/** Condition points lost this raid, for the result card (view only: never saved or hashed). */
const damage = new WeakMap<LiveRaid, number>();

export function drain(r: { morale: number }, units: number): void {
  if (units <= 0) return;
  r.morale = Math.max(0, r.morale - units / UNIT);
}

const SIDE_NAMES: [RaidSide, string][] = [
  ['n', 'north'],
  ['e', 'east'],
  ['s', 'south'],
  ['w', 'west'],
];

export function sideName(side: RaidSide): string {
  return SIDE_NAMES.find(([s]) => s === side)![1];
}

/** True when a tile lies in the strip along a side that raiders come from and run back to. */
export function onSide(side: RaidSide, tile: number): boolean {
  const x = tile % S;
  const z = Math.floor(tile / S);
  switch (side) {
    case 'n':
      return z < SPAWN_DEPTH;
    case 's':
      return z >= S - SPAWN_DEPTH;
    case 'w':
      return x < SPAWN_DEPTH;
    default:
      return x >= S - SPAWN_DEPTH;
  }
}

/** The tile on a raid's side a raider at `from` can reach in the fewest steps, or -1. */
export function exitFor(state: WorldState, side: RaidSide, from: number): number {
  const steps = stepsTo(state, from);
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < S * S; i++) {
    const d = steps[i]!;
    if (d < 0 || d >= bestD || !onSide(side, i)) continue;
    best = i;
    bestD = d;
  }
  return best;
}

/** Steps from `from` to every tile a raider could walk it from (-1 where it cannot): raiders' grid, cliffs block. */
function stepsTo(state: WorldState, from: number): Int32Array {
  const grid = raiderGrid(state);
  const h = state.map.height;
  const out = new Int32Array(S * S).fill(-1);
  out[from] = 0;
  const queue = [from];
  for (let q = 0; q < queue.length; q++) {
    const t = queue[q]!;
    const x = t % S;
    const z = (t - x) / S;
    for (let d = 0; d < 4; d++) {
      const nx = d === 0 ? x + 1 : d === 1 ? x - 1 : x;
      const nz = d === 2 ? z + 1 : d === 3 ? z - 1 : z;
      if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
      const n = nz * S + nx;
      if (out[n]! >= 0 || grid.cost[n] === 0) continue;
      const dh = h[n]! - h[t]!;
      if (dh >= 2 || dh <= -2) continue;
      out[n] = out[t]! + 1;
      queue.push(n);
    }
  }
  return out;
}

/**
 * Spawn tiles in the strip along a side (up to SPAWN_DEPTH in from the edge): the ones nearest the
 * first store by walking, two apart, so a raid comes out of the telegraphed woods and reaches the
 * town before dawn.
 */
function spawnTiles(state: WorldState, side: RaidSide, n: number, goal: number): number[] {
  const grid = raiderGrid(state);
  const steps = goal >= 0 ? stepsTo(state, goal) : null;
  const cand: [tile: number, d: number][] = [];
  for (let a = 0; a < S; a++) {
    for (let depth = 0; depth < SPAWN_DEPTH; depth++) {
      const i =
        side === 'n'
          ? depth * S + a
          : side === 's'
            ? (S - 1 - depth) * S + a
            : side === 'w'
              ? a * S + depth
              : a * S + (S - 1 - depth);
      if (grid.cost[i] === 0) continue;
      const d = steps ? steps[i]! : Math.abs(a - (S >> 1));
      if (d < 0) continue;
      cand.push([i, d]);
    }
  }
  cand.sort((x, y) => x[1] - y[1] || x[0] - y[0]);
  const out: number[] = [];
  for (const [i] of cand) {
    if (out.length >= n) break;
    if (out.some((o) => dist(o, i) < 2)) continue;
    out.push(i);
  }
  return out;
}

/**
 * Stores raiders head for: the richest three with anything in them (most valuable first). A
 * building a spot holds now (a host place, a kept door's store) is never one.
 */
export function raidTargets(state: WorldState, held: readonly RaidHeld[] = holdingNow(state)): Building[] {
  const spared = held.map(heldBuilding);
  return richestStores(state, 3, (b) => !spared.includes(b.id));
}

function plan(state: WorldState, r: Raider, to: number): void {
  if (r.tile === to) {
    r.move = null;
    return;
  }
  const path = findPath(raiderGrid(state), state.map.height, r.tile, to);
  r.move =
    path && path.length > 0
      ? { path, step: 0, progress: 0, target: to, reason: 'task', version: state.networkVersion }
      : null;
}

/** Step 1: the raid comes at dusk. */
export function startRaid(state: WorldState, ctx: TickCtx): void {
  const s = state.threats.scheduled!;
  // Who holds tonight, judged before anything moves; the raiders plan with it.
  const held = judgeHeld(state);
  const watch: WatchInRaid[] = state.watch.members
    .map((id) => findById(state.residents, id))
    .filter((r): r is Resident => !!r)
    .map((r) => ({
      resident: r.id,
      state: (r.watch?.shakenUntil ?? 0) > state.tick ? ('home' as const) : ('guard' as const),
      morale: RAIDER_MORALE,
    }));
  // A bell tower rings itself; without one, a seat rings the bell.
  const bellTower = state.buildings.some((b) => b.stage === 'built' && b.def === 'bell-tower');
  const raiders: Raider[] = [];
  // The raid is on the map before its raiders plan, so their plans see the held ground; its id comes
  // after theirs, as it always has.
  const raid: LiveRaid = {
    id: 0,
    startTick: state.tick,
    side: s.side,
    band: s.band,
    raiders,
    watch,
    bell: bellTower,
    lanterns: false,
    held,
  };
  state.raid = raid;
  invalidateRaiderGrid(state);
  const targets = raidTargets(state, held);
  const tiles = spawnTiles(state, s.side, s.strength, targets[0] ? frontOf(targets[0]) : -1);
  for (let i = 0; i < tiles.length; i++) {
    const r: Raider = {
      id: state.nextId++,
      tile: tiles[i]!,
      move: null,
      morale: RAIDER_MORALE,
      load: [],
      state: 'approach',
      target: targets.length > 0 ? targets[i % targets.length]!.id : 0,
    };
    if (r.target) plan(state, r, frontOf(findById(state.buildings, r.target)!));
    else {
      r.state = 'flee';
      plan(state, r, r.tile);
    }
    raiders.push(r);
  }
  raid.id = state.nextId++;
  state.threats.pressure = 0;
  damage.set(raid, 0);
  ctx.events.push({ e: 'raid.started', r: raidView(state)! });
}

function active(r: Raider): boolean {
  return r.state === 'approach' || r.state === 'loot' || r.state === 'flee';
}

function adjacent(a: number, b: number): boolean {
  const ax = a % S;
  const bx = b % S;
  return Math.abs(ax - bx) <= 1 && Math.abs((a - ax) / S - (b - bx) / S) <= 1;
}

function dist(a: number, b: number): number {
  const ax = a % S;
  const bx = b % S;
  return Math.max(Math.abs(ax - bx), Math.abs((a - ax) / S - (b - bx) / S));
}

/** The Watch on its feet, in roster order: the raid's, or before one comes every member not shaken. */
function onFeet(state: WorldState): EntityId[] {
  const raid = state.raid;
  if (raid)
    return raid.watch.filter((w) => w.state === 'guard' || w.state === 'intercept').map((w) => w.resident);
  return state.watch.members.filter(
    (id) => (findById(state.residents, id)?.watch?.shakenUntil ?? 0) <= state.tick,
  );
}

/**
 * Towers with crew, this raid's or those the Watch would crew for one: [tower, crew] (one each while
 * there are hands, two with plenty). The guard points come first: a crew is taken from the members
 * beyond POST_HOLDERS to a point, or the towers a careful town builds would empty its doors.
 */
export function towerCrews(state: WorldState): [tower: Building, crew: number[]][] {
  const hands = onFeet(state);
  if (hands.length === 0) return [];
  const tw = towers(state);
  const spare = hands.length - state.watch.posture.length * POST_HOLDERS;
  const posts = Math.max(0, Math.min(tw.length, Math.floor(hands.length / 2), spare));
  const two = posts > 0 && hands.length >= posts * 2 + 4 && spare >= posts * 2;
  const out: [Building, number[]][] = [];
  let k = 0;
  for (let i = 0; i < posts; i++) {
    const crew = [hands[k++]!];
    if (two) crew.push(hands[k++]!);
    out.push([tw[i]!, crew]);
  }
  return out;
}

/** Where a Watch member in the raid is headed: a tower, a raider to intercept, a guard point. */
export function watchGoal(state: WorldState, residentId: number): number | null {
  const raid = state.raid;
  if (!raid) return null;
  const w = raid.watch.find((x) => x.resident === residentId);
  if (!w || (w.state !== 'guard' && w.state !== 'intercept')) return null;
  const r = findById(state.residents, residentId);
  if (!r) return null;
  for (const [tower, crew] of towerCrews(state)) if (crew.includes(residentId)) return frontOf(tower);
  // A posted member holds the door: they meet the raider who comes to it and go no farther.
  const post = postOf(state, residentId);
  if (post !== null) {
    let comer: Raider | null = null;
    let comerD = Infinity;
    for (const x of raid.raiders) {
      if (!active(x) || dist(post, x.tile) > POST_REACH) continue;
      const d = dist(r.tile, x.tile);
      if (d < comerD) {
        comer = x;
        comerD = d;
      }
    }
    return comer ? comer.tile : post;
  }
  let best: Raider | null = null;
  let bestD = INTERCEPT_RANGE + 1;
  for (const x of raid.raiders) {
    if (!active(x)) continue;
    const d = dist(r.tile, x.tile);
    if (d < bestD) {
      best = x;
      bestD = d;
    }
  }
  if (best) return best.tile;
  return guardTile(state, raid.watch.indexOf(w));
}

/**
 * A guard point is the player's promise that a door is watched (docs/build/i4-wave-notes.md, Ruling
 * 49): POST_HOLDERS members to each guard point keep it through the raid (postOf). They meet a
 * raider who comes within POST_REACH tiles of the point and never walk farther from it, so a raider
 * who reaches the door finds it kept; the members beyond them are the ones who walk out to intercept.
 * (Before this a posted member walked out to meet the gang, was run past, and the door stood open.)
 * The reach is no more than a guard keeps a door from (`guarded`: on it or beside it). At two tiles the
 * pairs of two doors four apart met in the gap between them for the same raider, and five of a trial's
 * seven walked in at both.
 */
export const POST_HOLDERS = 2;
export const POST_REACH = 1;

/**
 * The guard point a member keeps tonight, or null for one who is free to intercept. The members
 * on their feet who crew no tower are counted off round the guard points, POST_HOLDERS to each, so
 * every point has its holders before anyone is spare, and a spare member steps up when a holder is
 * shaken.
 */
export function postOf(state: WorldState, residentId: number): number | null {
  const crews = towerCrews(state);
  let j = 0;
  for (const id of onFeet(state)) {
    if (crews.some(([, crew]) => crew.includes(id))) continue;
    if (id === residentId) {
      const points = Math.max(1, state.watch.posture.length);
      return j < points * POST_HOLDERS ? guardTile(state, j) : null;
    }
    j++;
  }
  return null;
}

/**
 * Where a member waits for the gang on the raid's evening: the tower or the door they keep once it
 * comes. The bell shuts the gates as the raid starts, so nobody may have the town still to cross.
 */
export function stationOf(state: WorldState, residentId: number): number {
  for (const [tower, crew] of towerCrews(state)) if (crew.includes(residentId)) return frontOf(tower);
  return postOf(state, residentId) ?? guardTile(state, state.watch.members.indexOf(residentId));
}

/** The k-th member's guard point: the posture, else the richest store's door. */
export function guardTile(state: WorldState, k: number): number {
  const p = state.watch.posture;
  if (p.length > 0) return guardedDoor(state, p[k % p.length]!);
  // Before the raid, the door it would come to with the turn-out's hands at theirs: gathered at that very
  // door, the Watch was sent across the town to another as the gates shut.
  const t = (state.raid ? raidTargets(state) : comingDoors(state))[0] ?? valuables(state)[0];
  if (t) return frontOf(t);
  const hall = state.buildings.find((b) => b.def === 'town-hall');
  return hall ? frontOf(hall) : (S >> 1) * S + (S >> 1);
}

/** True when a raider stands where it was going (its store's door, or the edge when running). */
function atGoal(state: WorldState, r: Raider): boolean {
  if (r.state === 'flee') return onSide(state.raid!.side, r.tile);
  const b = findById(state.buildings, r.target);
  return !!b && r.tile === frontOf(b);
}

/** True when a Watch member on their feet stands on or beside a tile. */
function guarded(state: WorldState, tile: number): boolean {
  for (const w of state.raid!.watch) {
    if (w.state !== 'guard' && w.state !== 'intercept') continue;
    const res = findById(state.residents, w.resident);
    if (res && !res.inside && adjacent(res.tile, tile)) return true;
  }
  return false;
}

/** True when a raider's next step takes him from ordinary ground onto holding ground. */
function nextOnHeld(state: WorldState, r: Raider): boolean {
  const m = r.move;
  if (!m || m.step >= m.path.length) return false;
  return onHeldGround(state, m.path[m.step]!) && !onHeldGround(state, r.tile);
}

/** Moves a raider a tick along its path; a wall ahead stops it (systems/defenses breaks it). */
function stepRaider(state: WorldState, r: Raider): boolean {
  const m = r.move;
  if (!m || m.step >= m.path.length) {
    r.move = null;
    return true;
  }
  const next = m.path[m.step]!;
  if (wallAt(state, next)) return false;
  const grid = raiderGrid(state);
  if (grid.cost[next] === 0) {
    plan(state, r, m.target);
    return false;
  }
  const p = walkPermille(state, { kind: 'raider', id: r.id }, next);
  const T = tileTicks(grid.ticks[next]!, (RAIDER_PACE * p) / 1000);
  m.progress = advance(m.progress, T);
  if (m.progress < 256) return false;
  r.tile = next;
  m.step += 1;
  m.progress = 0;
  if (m.step >= m.path.length) {
    r.move = null;
    return true;
  }
  return false;
}

/** Step 5: takes up to RAIDER_CARRY of the store's most valuable goods and dents it. */
function loot(state: WorldState, r: Raider, b: Building): void {
  const rt = b.rt;
  if (!rt) return;
  const order = content.goods.map((g, i) => ({ i, p: g.basePrice })).sort((a, c) => c.p - a.p || a.i - c.i);
  let room = RAIDER_CARRY;
  for (const { i } of order) {
    if (room === 0) break;
    for (const pile of [rt.store, rt.output]) {
      const free = pile === rt.store ? pile[i]! - rt.reservedOut[i]! : pile[i]!;
      const n = Math.min(room, Math.max(0, free));
      if (n <= 0) continue;
      pile[i]! -= n;
      room -= n;
      const have = r.load.find((l) => l[0] === i);
      if (have) have[1] += n;
      else r.load.push([i, n]);
    }
  }
  const lost = Math.floor((rt.condition * LOOT_CONDITION) / 100);
  rt.condition -= lost;
  if (state.raid) damage.set(state.raid, (damage.get(state.raid) ?? 0) + lost);
}

/** Recovers a captured raider's load into the nearest storehouses. */
function recover(state: WorldState, r: Raider): void {
  for (const [g, n] of r.load) stowNearest(state, r.tile, g, n, 0);
  r.load = [];
}

export function capture(state: WorldState, ctx: TickCtx, r: Raider): void {
  r.state = 'captured';
  r.move = null;
  recover(state, r);
  if (!state.threats.captives.includes(r.id)) {
    state.threats.captives.push(r.id);
    state.threats.captives.sort((a, b) => a - b);
  }
  ctx.events.push({ e: 'bandit.captured', id: r.id, at: [r.tile % S, Math.floor(r.tile / S)] });
}

function flee(state: WorldState, r: Raider): void {
  r.state = 'flee';
  if (onSide(state.raid!.side, r.tile)) {
    r.move = null;
    return;
  }
  const exit = exitFor(state, state.raid!.side, r.tile);
  if (exit >= 0) plan(state, r, exit);
  else r.move = null;
}

/** One tick of the raid (systems/raids). Returns true when it ended. */
export function raidTick(state: WorldState, ctx: TickCtx): boolean {
  const raid = state.raid!;
  // Raiders walk, loot and run.
  for (const r of raid.raiders) {
    if (!active(r)) continue;
    if (!r.move && !atGoal(state, r) && r.state !== 'flee') {
      // Not yet on its way (a raider placed by hand, or after a store emptied): plan the walk.
      const b = findById(state.buildings, r.target);
      if (b) plan(state, r, frontOf(b));
    }
    if (!r.move && !atGoal(state, r)) {
      // No way there: an approach turns back, a runaway slips off the map where they stand.
      const running = r.state === 'flee';
      if (!running) flee(state, r);
      if (running || !r.move) r.state = 'gone';
      continue;
    }
    // A raider who has lost his nerve will not step onto holding ground; he breaks off.
    if (r.state !== 'flee' && r.morale < HELD_NERVE && nextOnHeld(state, r)) {
      flee(state, r);
      continue;
    }
    const arrived = stepRaider(state, r);
    if (!arrived) continue;
    if (r.state === 'flee') {
      if (onSide(raid.side, r.tile)) {
        r.state = 'gone';
        r.move = null;
      } else flee(state, r);
      continue;
    }
    const b = findById(state.buildings, r.target);
    if (b && r.tile === frontOf(b)) {
      r.state = 'loot';
      // A store with the Watch at its door holds: the raider waits there, losing heart, until the
      // guard is broken or it is.
      if (guarded(state, r.tile)) continue;
      loot(state, r, b);
      if (r.load.length === 0) {
        // Nothing left here: try the next richest store once, else go home empty-handed.
        const next = raidTargets(state).find((x) => x.id !== b.id);
        if (next && r.target !== next.id) {
          r.target = next.id;
          r.state = 'approach';
          plan(state, r, frontOf(next));
          continue;
        }
      }
      flee(state, r);
    } else flee(state, r);
  }

  // The Watch: move to their goals every few ticks.
  if (state.tick % 10 === 0) {
    for (const w of raid.watch) {
      const res = findById(state.residents, w.resident);
      if (!res) continue;
      if (w.state === 'shaken' || w.state === 'home') continue;
      const goal = watchGoal(state, w.resident);
      if (goal === null) continue;
      w.state = raid.raiders.some((x) => active(x) && x.tile === goal) ? 'intercept' : 'guard';
      res.activity = { kind: 'leisure', tile: goal };
      // A walk begun for an earlier goal is turned round, or it would carry a guard off the door.
      const bound = res.move ? res.move.target : res.tile;
      if (bound !== goal) moveResident(state, res, goal, 'watch');
    }
  }

  // Contact: each side loses morale by the other's strength.
  const fierce = state.settings.threat === 'fierce';
  const hit = fierce ? (RAIDER_HIT * 3) / 2 : RAIDER_HIT;
  const training = state.watch.training;
  const moraleW = state.watch.morale;
  for (const w of raid.watch) {
    if (w.state !== 'guard' && w.state !== 'intercept') continue;
    const res = findById(state.residents, w.resident);
    if (!res || res.inside) continue;
    let foes = 0;
    for (const r of raid.raiders) {
      if (!active(r) || !adjacent(res.tile, r.tile)) continue;
      foes++;
      drain(r, Math.floor((training * moraleW * CONTACT) / 10000));
    }
    drain(w, foes * hit);
    if (w.morale <= 0) {
      w.state = 'shaken';
      if (res.watch) res.watch.shakenUntil = state.tick + TICKS_PER_DAY;
      res.activity = { kind: 'home' };
    }
  }
  // Raiders at 0 flee, or are captured with two of the Watch beside them.
  for (const r of raid.raiders) {
    if (!active(r) || r.morale > 0) continue;
    const beside: EntityId[] = [];
    for (const w of raid.watch) {
      if (w.state !== 'guard' && w.state !== 'intercept') continue;
      const res = findById(state.residents, w.resident);
      if (res && !res.inside && adjacent(res.tile, r.tile)) beside.push(res.id);
    }
    if (beside.length >= 2) capture(state, ctx, r);
    else if (r.state !== 'flee') flee(state, r);
    else continue;
    rememberWatch(state, ctx, raid, r, beside);
  }

  // Folk caught outside near a raider get a fright (not those holding a spot).
  if (state.tick % 20 === 0) {
    for (const res of state.residents) {
      if (res.inside || raid.watch.some((w) => w.resident === res.id)) continue;
      if (holding(state, res.id)) continue;
      if (raid.raiders.some((r) => active(r) && dist(r.tile, res.tile) <= FRIGHT_RANGE))
        addMoodModifier(state, res.id, { kind: 'fright', value: FRIGHT_MOOD, ticks: TICKS_PER_DAY });
    }
  }

  // On the hour (HOLD_UNTIL_HOUR among them, when the places let go and their folk walk home).
  if (state.tick % TICKS_PER_HOUR === 0) ctx.events.push({ e: 'raid.updated', r: raidView(state)! });
  if (!raid.raiders.some(active) || state.tick >= raid.startTick + RAID_TICKS) {
    endRaid(state, ctx);
    return true;
  }
  return false;
}

function stolenText(load: number[]): string {
  const parts: string[] = [];
  load.forEach((n, g) => {
    if (n > 0) parts.push(`${n} ${content.goods[g]!.name.toLowerCase()}`);
  });
  if (parts.length === 0) return 'nothing';
  if (parts.length === 1) return parts[0]!;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** Step 7 and after: the result card, renown, morale, the Chronicle and The Gate Held. */
export function endRaid(state: WorldState, ctx: TickCtx): void {
  const raid = state.raid!;
  const stolenBy = new Array<number>(content.goods.length).fill(0);
  let escaped = 0;
  let turned = 0;
  let captured = 0;
  for (const r of raid.raiders) {
    if (active(r)) r.state = 'gone';
    if (r.state === 'captured') {
      captured++;
      turned++;
    } else if (r.load.length > 0) {
      escaped++;
      for (const [g, n] of r.load) stolenBy[g]! += n;
    } else turned++;
    r.move = null;
  }
  let stolen = 0;
  for (const n of stolenBy) stolen += n;
  const repelled = stolen === 0 || turned > escaped;
  const held = repelled && stolen === 0;
  const t = state.threats;
  t.history.push({ tick: raid.startTick, band: raid.band, side: raid.side, stolen, captured, repelled });
  if (t.history.length > RAID_HISTORY_MAX) t.history.splice(0, t.history.length - RAID_HISTORY_MAX);
  if (held) state.seasons.raidsHeld += 1;
  const renown = repelled ? (held ? RENOWN_HELD : RENOWN_REPELLED) : 0;
  if (renown > 0) addRenown(state, ctx, renown, 'raid');
  const before = state.watch.morale;
  state.watch.morale = Math.max(0, Math.min(100, before + (repelled ? MORALE_SWING : -MORALE_SWING)));
  // Gates the bell shut open again.
  if (raid.bell) {
    for (const b of state.buildings) {
      if (b.rt && b.rt.open === false && content.buildingById.get(b.def)?.defense?.passable === 'gate') {
        b.rt.open = true;
        ctx.events.push({ e: 'building.updated', b: buildingView(b) });
      }
    }
    state.networkVersion += 1;
  }
  const focusB = findById(state.buildings, raid.raiders.find((r) => r.target)?.target ?? 0);
  const focus = focusB ? frontOf(focusB) : (raid.raiders[0]?.tile ?? 0);
  const kind = held ? 'raid-held' : repelled ? 'raid-repelled' : 'raid-lost';
  chronicle(state, ctx, kind, {
    text: [
      ['side', sideName(raid.side)],
      ['stolen', stolenText(stolenBy)],
    ],
    snapshot: { focus: [focus % S, Math.floor(focus / S)], radius: 12 },
    // The variant from the raid, not the shared misc stream (C5D draws only from its own).
    variant: raid.id,
  });
  const card: RaidResultView = {
    tick: state.tick,
    band: raid.band,
    side: raid.side,
    stolen: stolenBy.flatMap((n, g) => (n > 0 ? [[content.goods[g]!.id, n] as [string, number]] : [])),
    damage: damage.get(raid) ?? 0,
    captured,
    repelled,
    renown,
    morale: state.watch.morale - before,
    // The night's record, from saved state: a seat that joined at midnight reads the same card.
    held: heldViews(state, raid.held ?? []),
  };
  markRaid(state, ctx, raid, card.damage);
  rememberRaid(state, ctx, raid, repelled);
  t.scheduled = null;
  for (const w of raid.watch) {
    const res = findById(state.residents, w.resident);
    if (res && res.activity.kind === 'leisure') res.activity = { kind: 'home' };
  }
  state.raid = null;
  invalidateRaiderGrid(state);
  ctx.events.push({ e: 'raid.ended', r: card });
  ctx.events.push({ e: 'threat.updated', t: threatView(state) });
  ctx.events.push({ e: 'watch.updated', w: watchView(state) });
}

/**
 * The way the band's first raider would walk tonight from `side` to the richest store's door,
 * planned on the state as it stands exactly as `startRaid` plans it: the spawn tile, then each tile
 * to the door. Empty with no store worth robbing, or no way there.
 */
export function firstRaiderPath(state: WorldState, side: RaidSide): number[] {
  const target = raidTargets(state)[0];
  if (!target) return [];
  const goal = frontOf(target);
  const from = spawnTiles(state, side, 1, goal)[0];
  if (from === undefined || from === goal) return [];
  const path = findPath(raiderGrid(state), state.map.height, from, goal);
  return path && path.length > 0 ? [from, ...path] : [];
}
