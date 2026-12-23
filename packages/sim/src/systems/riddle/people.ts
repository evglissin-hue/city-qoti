// The town as a riddle's clues see it: everybody grown who sleeps here, with what could be noticed about
// them, and how far each door is from the spot. Read when a riddle is picked and on the mornings its
// clues are dealt; nothing here is saved.
import { MAP_SIZE, PENNIES_PER_COIN, ResidentFlags } from '../../constants';
import type { Building, Household, Resident, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { readTown, type Home, type Town } from '../meeting/town';
import { walkGrid } from '../movement/grid';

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
  t: Town;
  /** Everybody it could be, by id. */
  souls: Soul[];
  byId: ReadonlyMap<number, Soul>;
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

/** Everybody a riddle at `spot` could be about. `field` is `stepsFrom(state, spot)`. */
export function readFolk(state: WorldState, field: Int16Array | null, t: Town = readTown(state)): Folk {
  const streetsOf = new Map<number, string[]>();
  for (const s of t.streets)
    for (const home of s.homes) {
      const list = streetsOf.get(home.building.id) ?? [];
      if (!list.includes(s.name)) list.push(s.name);
      streetsOf.set(home.building.id, list);
    }
  const souls: Soul[] = [];
  for (const home of t.homes) {
    const kids = home.people.some((r) => r.stage === 'child');
    for (const r of home.people) {
      const h = findById(state.households, r.householdId);
      if (!h || !sleepsHere(r)) continue;
      souls.push({
        r,
        h,
        home: home.building,
        door: home.door,
        steps: field ? field[home.door]! : -1,
        streets: streetsOf.get(home.building.id) ?? [],
        size: h.members.length,
        kids,
      });
    }
  }
  souls.sort((a, b) => a.r.id - b.r.id);
  return { t, souls, byId: new Map(souls.map((s) => [s.r.id, s])) };
}

/** Coins a home has put by. */
export function coinsAt(s: Pick<Soul, 'h'>): number {
  return Math.floor(s.h.savings / PENNIES_PER_COIN);
}

/** Homes nobody lives in: built, with room in them, and no household. */
export function emptyHomes(t: Town): Home[] {
  const taken = new Set(t.state.households.map((h) => h.homeId));
  return t.homes.filter((h) => h.people.length === 0 && h.room > 0 && !taken.has(h.building.id));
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
