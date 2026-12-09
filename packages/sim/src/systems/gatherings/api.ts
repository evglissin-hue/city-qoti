// Gatherings (P9I; docs/build/cycle-p9-people-and-plenty.md, P9I): the rules the command, the pass
// and the schedule override share. A gathering is three by three tiles of open ground round its
// middle tile; its goods come out of town stock when it is set (the festival's `takeFromTown`, food
// never below the festival's floor of a day's eating for the town), most plentiful good first, and go
// back the same way if it is called off. Guests are chosen at its hour by a hash roll (no RNG draw):
// folk of the right stages whose home door is within reach, nearest first, up to the cap.
import { content, GATHERING, gatheringById, type GatheringDef, type GoodFamily } from '@qoti/content';
import { DAYS_PER_SEASON, MAP_SIZE, SEASONS_PER_YEAR, TILE_FP } from '../../constants';
import type { EntityId, Gathering, Rect, RejectReason, Resident, WorldState } from '../../contracts';
import { inBounds } from '../../map/layers';
import { dayIndex, hourOf } from '../economy/time';
import { availableInTown, FESTIVAL_FOOD_FLOOR, homeDistance, takeFromTown } from '../festivals/api';
import { openGround, standTile } from '../festivals/site';

export function gatheringDef(kind: string): GatheringDef | undefined {
  return gatheringById.get(kind);
}

/** The three by three tiles round a middle tile. */
export function gatheringRect(x: number, z: number): Rect {
  return [x - 1, z - 1, x + 1, z + 1];
}

/** True when the whole site is on the map. */
export function rectOnMap(r: Rect): boolean {
  return inBounds(r[0], r[1], MAP_SIZE) && inBounds(r[2], r[3], MAP_SIZE);
}

/**
 * Why the site round a gathering is not open ground, or null: water, a building or a tree (the
 * festival's rule), then a road (no picnic on the cobbles), then a piece of decor (a blanket over a
 * bench or a lamp post is nobody's idea of a nice afternoon).
 */
export function siteBlocked(state: WorldState, r: Rect): RejectReason | null {
  const ground = openGround(state, r);
  if (ground) return ground;
  const m = state.map;
  for (let z = r[1]; z <= r[3]; z++)
    for (let x = r[0]; x <= r[2]; x++) if (m.road[z * MAP_SIZE + x]) return 'OCCUPIED';
  for (const d of state.decor) {
    const x = Math.floor(d.fx / TILE_FP);
    const z = Math.floor(d.fz / TILE_FP);
    if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return 'OCCUPIED';
  }
  return null;
}

/** The day a gathering set now is held: today before its hour, else tomorrow. */
export function hostDay(state: WorldState, def: GatheringDef): number {
  const today = dayIndex(state.tick);
  return hourOf(state.tick) < def.from ? today : today + 1;
}

/** Season index (0 spring to 3 winter) of a day. */
export function seasonOfDay(day: number): number {
  return Math.floor(day / DAYS_PER_SEASON) % SEASONS_PER_YEAR;
}

/** The last day a kind was held, or -1. */
export function lastHeld(state: WorldState, kind: string): number {
  for (const [k, d] of state.gatherings.last) if (k === kind) return d;
  return -1;
}

export function setLastHeld(state: WorldState, kind: string, day: number): void {
  const last = state.gatherings.last;
  const row = last.find(([k]) => k === kind);
  if (row) row[1] = day;
  else {
    last.push([kind, day]);
    last.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  }
}

function familyGoods(family: GoodFamily): number[] {
  const out: number[] = [];
  for (let g = 0; g < content.goods.length; g++) if (content.goods[g]!.family === family) out.push(g);
  return out;
}

/**
 * What the stores can spare of a family now: every unit of it in town stock, less, for food, the
 * festival's floor of a day's eating for the town.
 */
export function spareOf(state: WorldState, family: GoodFamily): number {
  let n = 0;
  for (const g of familyGoods(family)) n += availableInTown(state, g);
  if (family !== 'food') return n;
  return Math.max(0, n - FESTIVAL_FOOD_FLOOR * state.residents.length);
}

/** True when the stores can spare what a gathering takes. */
export function canSpare(state: WorldState, def: GatheringDef): boolean {
  return spareOf(state, def.family) >= def.portions;
}

/**
 * Takes a gathering's goods from town stock, the most plentiful good of its family first (ties to
 * the lower good index), and returns them as [good index, units] by good index. Call after canSpare.
 */
export function takeGoods(state: WorldState, def: GatheringDef): [number, number][] {
  const goods = familyGoods(def.family);
  let need = Math.min(def.portions, spareOf(state, def.family));
  const taken = new Map<number, number>();
  while (need > 0) {
    let best = -1;
    let most = 0;
    for (const g of goods) {
      const have = availableInTown(state, g);
      if (have > most) {
        best = g;
        most = have;
      }
    }
    if (best < 0) break;
    const got = takeFromTown(state, best, Math.min(need, most));
    if (got <= 0) break;
    taken.set(best, (taken.get(best) ?? 0) + got);
    need -= got;
  }
  return [...taken.entries()].sort((a, b) => a[0] - b[0]);
}

/** The gathering of a kind that is set out or under way, if any. */
export function pendingOf(state: WorldState, kind: string): Gathering | undefined {
  return state.gatherings.list.find((g) => g.kind === kind && g.stage !== 'over');
}

/** True when two sites share a tile. */
export function rectsMeet(a: Rect, b: Rect): boolean {
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
}

/** A resident's draw for a gathering, 0 to 999: a hash of id, day and kind (no RNG stream). */
export function gatheringRoll(id: EntityId, day: number, kind: string): number {
  let salt = 0;
  for (let i = 0; i < kind.length; i++) salt = Math.imul(salt ^ kind.charCodeAt(i), 0x01000193);
  let h = Math.imul(id ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(day + 11, 0x85ebca6b) ^ salt;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) % 1000;
}

/** A resident's chance to come, permille: from the floor at mood 0 to certain at mood 100. */
export function gatheringChance(r: Resident): number {
  const mood = Math.max(0, Math.min(100, r.mood));
  return GATHERING.chanceFloor + Math.trunc(((1000 - GATHERING.chanceFloor) * mood) / 100);
}

/** True for a child too young to be asked (the client carries babies). */
function isBaby(r: Resident, day: number): boolean {
  return r.stage === 'child' && day - r.bornDay < GATHERING.babyDays;
}

/**
 * The guests at a gathering's hour: residents of its stages whose home door is within reach of the
 * site, nearest first (then by household, then by id), each coming when their roll falls under their
 * chance, up to the cap. Sorted by id.
 */
export function chooseGatheringGuests(state: WorldState, g: Gathering, def: GatheringDef): EntityId[] {
  const rect = gatheringRect(g.x, g.z);
  const asked: [dist: number, r: Resident][] = [];
  for (const r of state.residents) {
    if (!def.stages.includes(r.stage) || isBaby(r, g.day)) continue;
    if (r.activity.kind === 'leave' || r.activity.kind === 'arrive') continue;
    const d = homeDistance(state, r, rect);
    if (d <= GATHERING.reach) asked.push([d, r]);
  }
  asked.sort((a, b) => a[0] - b[0] || a[1].householdId - b[1].householdId || a[1].id - b[1].id);
  const out: EntityId[] = [];
  for (const [, r] of asked) {
    if (out.length >= def.cap) break;
    if (gatheringRoll(r.id, g.day, g.kind) < gatheringChance(r)) out.push(r.id);
  }
  return out.sort((a, b) => a - b);
}

/** Index of an id in a sorted list, or -1. */
export function indexOfId(list: readonly number[], id: number): number {
  let lo = 0;
  let hi = list.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = list[mid]!;
    if (v === id) return mid;
    if (v < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

/**
 * The tile a guest walks to: the one under their seat (their index in the guest list), or, when
 * something stands on it now, another free tile of the site. -1 when the site has none.
 */
export function seatTile(state: WorldState, g: Gathering, def: GatheringDef, index: number): number {
  const seat = def.seats[index % Math.max(1, def.seats.length)];
  if (seat) {
    const x = Math.floor(g.x + 0.5 + seat[0]);
    const z = Math.floor(g.z + 0.5 + seat[1]);
    if (inBounds(x, z, MAP_SIZE)) {
      const i = z * MAP_SIZE + x;
      const m = state.map;
      if (!m.occupant[i] && !m.water[i] && !m.tree[i]) return i;
    }
  }
  return standTile(state, gatheringRect(g.x, g.z), (g.guests[index] ?? index) + index);
}

/** The running gathering a resident is a guest at, and their seat index, if any. */
export function guestAt(state: WorldState, id: EntityId): { g: Gathering; seat: number } | null {
  for (const g of state.gatherings.list) {
    if (g.stage !== 'on') continue;
    const seat = indexOfId(g.guests, id);
    if (seat >= 0) return { g, seat };
  }
  return null;
}
