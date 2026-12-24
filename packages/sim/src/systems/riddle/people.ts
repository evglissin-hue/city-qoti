// The town as a riddle's clues see it: everybody grown who sleeps here, with what could be noticed about
// them, and how far each door is from the spot. Read when a riddle is picked and on the mornings its
// clues are dealt; nothing here is saved. A city of two thousand is read in a tick, so it is read once
// through, and nothing is looked up twice.
import { content } from '@qoti/content';
import { MAP_SIZE, PENNIES_PER_COIN, ResidentFlags } from '../../constants';
import type { Building, EntityId, Household, Resident, WorldState } from '../../contracts';
import { isHomeDef } from '../../conditions/geo';
import { shownName } from '../../state/evenings';
import { walkGrid } from '../movement/grid';
import { streetTiles } from '../places/streets';
import { doorOf } from '../residents/places';
import { townHallOf } from '../supplies/crate';

const S = MAP_SIZE;

/** Somebody who could have done it, and what might be noticed about them. */
export interface Soul {
  r: Resident;
  h: Household;
  home: Building;
  /** Their door (a tile), and the steps to the spot from it (-1 with no way there). */
  door: number;
  steps: number;
  /** The names of the streets their door is on. */
  streets: readonly string[];
  /** People in the house, and whether one of them is a child. */
  size: number;
  kids: boolean;
}

export interface Folk {
  /** Everybody who lives here and is not on their way in or out, children too, by id. */
  people: Resident[];
  /** Everybody it could be, by id. */
  souls: Soul[];
  byId: ReadonlyMap<EntityId, Soul>;
  /** Where each of them goes home to: a door (a tile). */
  doorOf: ReadonlyMap<EntityId, number>;
  streets: readonly { name: string; tiles: readonly number[] }[];
  hall: Building | undefined;
}

/** Whether somebody could be up and about at night: grown, housed, and not on their way out of town. */
export function sleepsHere(r: Resident): boolean {
  return (
    r.stage !== 'child' &&
    (r.flags & ResidentFlags.leaving) === 0 &&
    r.activity.kind !== 'arrive' &&
    r.activity.kind !== 'leave' &&
    r.activity.kind !== 'task'
  );
}

const isHere = (r: Resident): boolean => r.activity.kind !== 'arrive' && r.activity.kind !== 'leave';

/** A door is on a street when it stands on its tiles or a step off them. */
const DOORSTEPS: readonly number[] = [0, 1, -1, S, -S];

/** The names of the streets under each tile. */
function streetIndex(streets: Folk['streets']): Map<number, string[]> {
  const at = new Map<number, string[]>();
  for (const { name, tiles } of streets)
    for (const t of tiles) {
      const list = at.get(t);
      if (!list) at.set(t, [name]);
      else if (!list.includes(name)) list.push(name);
    }
  return at;
}

function streetsAt(index: ReadonlyMap<number, readonly string[]>, door: number): string[] {
  const out: string[] = [];
  for (const step of DOORSTEPS)
    for (const name of index.get(door + step) ?? []) if (!out.includes(name)) out.push(name);
  return out;
}

/** Everybody a riddle at the spot could be about. `field` is `stepsFrom(state, spot)`. */
export function readFolk(state: WorldState, field: Int16Array | null): Folk {
  const households = new Map(state.households.map((h) => [h.id, h]));
  const homes = new Map<EntityId, Building>();
  for (const b of state.buildings)
    if (b.stage === 'built' && isHomeDef(content.buildingById.get(b.def))) homes.set(b.id, b);
  const kids = new Set<EntityId>();
  const people = state.residents.filter(isHere);
  for (const r of people) if (r.stage === 'child') kids.add(r.householdId);
  const streets = state.streets.map((street) => ({
    name: shownName(street),
    tiles: streetTiles(state, street),
  }));
  const index = streetIndex(streets);
  const near = new Map<EntityId, string[]>();
  const souls: Soul[] = [];
  const doors = new Map<EntityId, number>();
  for (const r of people) {
    const h = households.get(r.householdId);
    const home = h && homes.get(h.homeId);
    if (!h || !home) continue;
    const door = doorOf(state, home.id);
    if (door < 0) continue;
    doors.set(r.id, door);
    if (!sleepsHere(r)) continue;
    let names = near.get(home.id);
    if (!names) near.set(home.id, (names = streetsAt(index, door)));
    souls.push({
      r,
      h,
      home,
      door,
      steps: field ? field[door]! : -1,
      streets: names,
      size: h.members.length,
      kids: kids.has(h.id),
    });
  }
  return {
    people,
    souls,
    byId: new Map(souls.map((s) => [s.r.id, s])),
    doorOf: doors,
    streets,
    hall: townHallOf(state),
  };
}

/** Coins a home has put by. */
export function coinsAt(s: Pick<Soul, 'h'>): number {
  return Math.floor(s.h.savings / PENNIES_PER_COIN);
}

/** Homes nobody lives in: built, with room in them, and no household. */
export function emptyHomes(state: WorldState): { building: Building; door: number }[] {
  const taken = new Set(state.households.map((h) => h.homeId));
  const out: { building: Building; door: number }[] = [];
  for (const b of state.buildings) {
    const def = content.buildingById.get(b.def);
    if (b.stage !== 'built' || taken.has(b.id) || !isHomeDef(def) || (def?.housing?.residents ?? 0) === 0)
      continue;
    out.push({ building: b, door: doorOf(state, b.id) });
  }
  return out;
}

/** Whether a home stands empty. */
export function isEmpty(state: WorldState, id: EntityId): boolean {
  return !state.households.some((h) => h.homeId === id);
}

// --- Steps ------------------------------------------------------------------------------------------

/** Most a step costs (rock, and a level up). */
const DEAREST = 5;

/**
 * Steps along the way folk would take to `spot` from every tile within `reach` of it, -1 where there is no
 * way: one flood from the spot (Dijkstra in buckets: costs are small whole numbers), in place of a path for
 * everybody in town.
 */
export function stepsFrom(state: WorldState, spot: number, reach: number): Int16Array {
  const { cost } = walkGrid(state);
  const height = state.map.height;
  const steps = new Int16Array(S * S).fill(-1);
  const best = new Int32Array(S * S).fill(-1);
  const sx = spot % S;
  const sz = (spot - sx) / S;
  const buckets: number[][] = Array.from({ length: DEAREST + 1 }, () => []);
  best[spot] = 0;
  steps[spot] = 0;
  buckets[0]!.push(spot);
  const most = (reach + 6) * DEAREST;
  for (let c = 0; c <= most; c++) {
    const list = buckets[c % buckets.length]!;
    for (let i = 0; i < list.length; i++) {
      const at = list[i]!;
      if (best[at] !== c) continue;
      const x = at % S;
      const z = (at - x) / S;
      for (const [dx, dz] of AROUND) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
        if (Math.abs(nx - sx) > reach || Math.abs(nz - sz) > reach) continue;
        const to = nz * S + nx;
        const rise = height[at]! - height[to]!;
        // Walked from the door to the spot, so it is the step off `to` onto `at` that is paid for.
        if (cost[to] === 0 || rise > 1 || rise < -1) continue;
        const next = c + (cost[at]! || 1) + (rise > 0 ? 1 : 0);
        if (best[to]! >= 0 && best[to]! <= next) continue;
        best[to] = next;
        steps[to] = steps[at]! + 1;
        buckets[next % buckets.length]!.push(to);
      }
    }
    list.length = 0;
  }
  return steps;
}

const AROUND: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
