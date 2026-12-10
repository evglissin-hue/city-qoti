// P9J: things people do (docs/build/cycle-p9-people-and-plenty.md, P9J). A pure plan of the shared
// Mirror and the game's tick, as the doorstep doings are (`doingPoses.ts`): who goes out to do what,
// where, when and for how long. Each doing has its hours, its weather and its seasons, a cap on how
// many at once, and a slot of game time in which a place may have someone at it; a cap over all of
// them grows gently with the town. Folk come out of their own door and walk there by the roads and
// open ground (`findPath`), and walk home again when the doing is over; a few doings take folk the
// sim already has idle outdoors nearby instead (sheltering from rain, warming hands, the market).
// Nobody is chosen who is at work or asleep (the sim's day table, `homeFree`), a baby, or busy with
// a moment, the festival, a gathering, the bandstand, the town's music or another doing (`busy`).
//
// Both seats plan the same from the same reads: every choice is a seeded hash of ids, places and
// slots, never the local clock. The pose provider (`leisurePoses.ts`) stages the figures, publishes
// the sounds and gives the card its words.
import { content } from '@qoti/content';
import {
  AGENT_STRIDE,
  AgentAnim,
  AgentFlags,
  DECOR_ROTATIONS,
  entranceTiles,
  facing,
  footprintSize,
  MAP_SIZE,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  TILE_FP,
  type BuildingView,
  type ResidentView,
  type Rot4,
  type WeatherKind,
} from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { fpToWorld, hash2 } from './coords';
import { DOOR_SLOT, doorstepHouseholds, homeDoors, homeFree, hourOfTick, type HomeDoor } from './doingPoses';
import { fieldWork as fieldWorkKind, FIELD_ORDER } from './fieldWork';
import { SEAT_DROP } from './gait';
import { findPath, walkable } from './moments';
import { treeDefAt } from './treeTable';

// ------------------------------------------------------------------------------------- the rules

export type LeisureKind =
  | 'fish'
  | 'ducks'
  | 'garden'
  | 'well'
  | 'chop'
  | 'saw'
  | 'market'
  | 'nap'
  | 'shelter'
  | 'warm'
  | 'rest'
  | 'field';

/** Every doing planned here, in the order the planner gives out places (first come, first served). */
export const LEISURE_KINDS: readonly LeisureKind[] = [
  'field',
  'shelter',
  'warm',
  'well',
  'fish',
  'ducks',
  'garden',
  'chop',
  'saw',
  'market',
  'nap',
  'rest',
];

const DRY: readonly WeatherKind[] = ['clear', 'cloudy', 'fog', 'heat'];
const FINE: readonly WeatherKind[] = ['clear', 'cloudy', 'heat'];

export interface LeisureRule {
  kind: LeisureKind;
  /** Hours of the day it is done, [from, to) each. */
  hours: readonly (readonly [number, number])[];
  /** Seasons (0 spring to 3 winter) and weather it suits. */
  seasons: readonly number[];
  weather: readonly WeatherKind[];
  /** At most this many at once. */
  cap: number;
  /** Its slot of game time (ticks): a place may have someone at it once a slot. */
  slot: number;
  /** The chance a place has someone at it in a slot. */
  chance: number;
  /** How far from their door (tiles, along the way) folk come for it; 0 takes nobody from home. */
  reach: number;
  /** How far (tiles) folk idle outdoors come over for it; 0 takes nobody already out. */
  near: number;
  /** Who does it. */
  who: (r: ResidentView, hour: number) => boolean;
  /** A salt of its own for the hashes. */
  salt: number;
}

const grown = (r: ResidentView): boolean => r.stage !== 'child';
const anyone = (): boolean => true;

export const LEISURE_RULES: Readonly<Record<LeisureKind, LeisureRule>> = {
  // A rod on the bank in the cool of the morning and the evening; the Riverfolk most of all.
  fish: {
    kind: 'fish',
    hours: [
      [6, 10],
      [16, 20.5],
    ],
    seasons: [0, 1, 2],
    weather: ['clear', 'cloudy', 'fog', 'heat'],
    cap: 3,
    slot: Math.round(TICKS_PER_HOUR * 1.5),
    chance: 0.3,
    reach: 14,
    near: 0,
    who: grown,
    salt: 401,
  },
  // An elder, or a grown-up with the time, with a crust for the ducks on a pond.
  ducks: {
    kind: 'ducks',
    hours: [
      [9, 12],
      [14, 17.5],
    ],
    seasons: [0, 1, 2],
    weather: FINE,
    cap: 2,
    slot: DOOR_SLOT,
    chance: 0.45,
    reach: 14,
    near: 0,
    who: (r) => r.stage === 'elder' || r.stage === 'adult',
    salt: 409,
  },
  // Watering and snipping at the beds and planters, mornings and early evenings.
  garden: {
    kind: 'garden',
    hours: [
      [7, 11],
      [16.5, 19.5],
    ],
    seasons: [0, 1, 2],
    weather: DRY,
    cap: 4,
    slot: DOOR_SLOT,
    chance: 0.22,
    reach: 9,
    near: 0,
    who: grown,
    salt: 419,
  },
  // A bucket drawn at the well first thing.
  well: {
    kind: 'well',
    hours: [[6, 9]],
    seasons: [0, 1, 2, 3],
    weather: ['clear', 'cloudy', 'fog', 'heat', 'rain', 'snow'],
    cap: 3,
    slot: Math.round(TICKS_PER_HOUR * 0.5),
    chance: 0.55,
    reach: 12,
    near: 0,
    who: grown,
    salt: 421,
  },
  // Firewood split by the house in autumn and winter.
  chop: {
    kind: 'chop',
    hours: [
      [8, 12],
      [14, 17],
    ],
    seasons: [2, 3],
    weather: ['clear', 'cloudy', 'fog', 'snow'],
    cap: 2,
    slot: DOOR_SLOT,
    chance: 0.18,
    reach: 6,
    near: 0,
    who: grown,
    salt: 431,
  },
  // A plank sawn at a building site or the builders' yard.
  saw: {
    kind: 'saw',
    hours: [[9, 16]],
    seasons: [0, 1, 2],
    weather: DRY,
    cap: 2,
    slot: DOOR_SLOT,
    chance: 0.4,
    reach: 12,
    near: 0,
    who: (r) => r.stage === 'adult' || r.stage === 'young' || r.stage === 'elder',
    salt: 433,
  },
  // A basket on the arm along the stalls.
  market: {
    kind: 'market',
    hours: [
      [9, 13],
      [15, 17.5],
    ],
    seasons: [0, 1, 2, 3],
    weather: ['clear', 'cloudy', 'fog', 'heat', 'snow'],
    cap: 4,
    slot: DOOR_SLOT,
    chance: 0.5,
    reach: 14,
    near: 3,
    who: grown,
    salt: 439,
  },
  // Forty winks under a big tree on a warm afternoon.
  nap: {
    kind: 'nap',
    hours: [[12.5, 16]],
    seasons: [0, 1, 2],
    weather: ['clear', 'heat'],
    cap: 2,
    slot: Math.round(TICKS_PER_HOUR * 1.25),
    chance: 0.22,
    reach: 12,
    near: 0,
    who: (r) => r.stage === 'elder' || r.stage === 'adult',
    salt: 443,
  },
  // Out of the rain under the eaves, an awning or a big tree (those with no umbrella).
  shelter: {
    kind: 'shelter',
    hours: [[0, 24]],
    seasons: [0, 1, 2, 3],
    weather: ['rain', 'storm'],
    cap: 6,
    slot: DOOR_SLOT,
    chance: 1,
    reach: 0,
    near: 3,
    who: anyone,
    salt: 449,
  },
  // Hands held out to a brazier or the festival's fire on a winter evening.
  warm: {
    kind: 'warm',
    hours: [
      [7, 10],
      [16, 22],
    ],
    seasons: [3],
    weather: ['clear', 'cloudy', 'fog', 'snow'],
    cap: 6,
    slot: DOOR_SLOT,
    chance: 0.6,
    reach: 9,
    near: 4,
    who: anyone,
    salt: 457,
  },
  // A sit on the doorstep or a low wall: elders any time of the day, the rest of an evening.
  rest: {
    kind: 'rest',
    hours: [
      [10, 12],
      [15, 20.5],
    ],
    seasons: [0, 1, 2],
    weather: DRY,
    cap: 5,
    slot: DOOR_SLOT,
    chance: 0.12,
    reach: 6,
    near: 0,
    who: (r, hour) => r.stage === 'elder' || (r.stage !== 'child' && hour >= 17),
    salt: 461,
  },
  // Field work by the season: a farm hand at work out of the farm's door to the edge of its field
  // (the sim keeps them indoors at work), what the season asks of it, and back. Not in winter, and
  // not in the wet; at most FIELD_HANDS from a farm at once.
  field: {
    kind: 'field',
    hours: [[8, 16.5]],
    seasons: [0, 1, 2],
    weather: DRY,
    cap: 8,
    slot: TICKS_PER_HOUR,
    chance: 0.45,
    reach: 30,
    near: 0,
    who: (r) => (r.stage === 'adult' || r.stage === 'young') && r.jobId !== 0,
    salt: 811,
  },
};

/** At most this many hands from one farm in its field at once. */
export const FIELD_HANDS = 2;
/** At most this many places along one farm's field edge. */
const FIELD_SPOTS = 5;

/** The cap over every doing at once, growing gently with the town (a hamlet of 20 has 5, a village of 150 about 21). */
export function leisureCap(residents: number): number {
  return Math.max(3, Math.min(28, 3 + Math.floor(residents / 8)));
}

let forced: LeisureKind | null = null;

/**
 * Debug only (`__qoti.forceLeisure`, the shots): this doing at any hour, season and weather, every
 * place of it taken up (the caps still hold), and no other; null plans as usual.
 */
export function setLeisureForce(kind: LeisureKind | null): void {
  forced = kind;
  resetLeisurePlans();
}

/** Whether a doing is done at this hour, season and weather. */
export function ruleOpen(rule: LeisureRule, hour: number, season: number, weather: WeatherKind): boolean {
  if (forced) return forced === rule.kind && hour >= 6 && hour < 22;
  if (!rule.seasons.includes(season) && !(rule.kind === 'warm' && weather === 'snow')) return false;
  if (!rule.weather.includes(weather)) return false;
  // A nap wants a warm afternoon: summer, or a hot day in spring or autumn.
  if (rule.kind === 'nap' && season !== 1 && weather !== 'heat') return false;
  return rule.hours.some(([a, b]) => hour >= a && hour < b);
}

/** The end of the hours range holding `hour` (or `hour` itself when none does). */
function hoursEnd(rule: LeisureRule, hour: number): number {
  for (const [a, b] of rule.hours) if (hour >= a && hour < b) return b;
  return hour;
}

// ------------------------------------------------------------------------------------- the places

/** A place where a doing is done: where the figure stands (or sits) and which way it faces. */
export interface Site {
  kind: LeisureKind;
  /** Stable across plans (tile index, piece or building id with a salt): the hashes' key. */
  key: number;
  x: number;
  z: number;
  heading: number;
  /** The tile the walk ends on. */
  tx: number;
  tz: number;
  /** What it is, for the pose, the sound and the card ('pond', 'river', 'flower-bed', 'well', 'home', ...). */
  what: string;
  /** A name the card can use ("the mill pond", a place's name), or null. */
  name: string | null;
  /** Seated: how high the figure's origin rides (0 standing). */
  lift: number;
  /** Only this household's folk do it here (their woodpile, their step), or 0. */
  household: number;
  /** The market: a second stall to move on to halfway through. */
  next?: { x: number; z: number; heading: number };
  /** The field: the farm (building id) whose field it is; its hands come out of its door. */
  farm?: number;
}

/** Two staged figures never stand closer than this (tiles). */
export const CROWD = 0.3;
/**
 * A seated figure's origin rides the seat's top less the rig's drop (P9D's `SEAT_DROP`, times the
 * folk's scale, as the agents layer seats a bench sitter).
 */
export const seatLift = (top: number): number => top - SEAT_DROP * 1.7;
/** Seated on the ground (P9I's blanket lift, as `gatherings.ts` has it). */
export const GROUND_LIFT = 0.01 - (SEAT_DROP - 0.008) * 1.7;
/** The low wall's coping (kits/decor.ts `low-wall`) and a doorstep's height (tiles). */
export const WALL_TOP = 0.19;
export const STEP_TOP = 0.06;

/** The flower beds and planters folk water and snip. */
export const GARDEN_DEFS: ReadonlySet<string> = new Set([
  'flower-bed',
  'flower-trellis',
  'herb-planter',
  'planter',
  'planter-wall',
]);
/** The water a rod is cast into: the river (shallow and deep), a pond and a canal. */
const FISHING_WATER: ReadonlySet<number> = new Set([1, 2, 3, 4]);
const POND = 3;
const STEPS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Whether a figure may stand at (x, z): open ground or a road, never water or a building's footprint. */
export function canStand(m: Mirror, x: number, z: number): boolean {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) return false;
  return m.occupant(tx, tz) === 0 && m.water(tx, tz) === 0;
}

/** Whether a decor piece other than `except` stands within `r` tiles of (x, z) (a figure inside a bed). */
function decorAt(m: Mirror, x: number, z: number, r: number, except = 0): boolean {
  return m.decorNear(x * TILE_FP, z * TILE_FP, r * TILE_FP).some((d) => d.id !== except);
}

/** A decor piece's middle (tiles) and the turn of its kit (radians, as the agents layer's seats). */
function pieceAt(fx: number, fz: number, rot: number): { x: number; z: number; sn: number; c: number } {
  const a = (-rot * 2 * Math.PI) / DECOR_ROTATIONS;
  return { x: fpToWorld(fx), z: fpToWorld(fz), sn: Math.sin(a), c: Math.cos(a) };
}

/** A building's footprint as [x0, z0, x1, z1] (inclusive tiles). */
function rectOf(b: BuildingView): [number, number, number, number] | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const [w, d] = footprintSize(def, b.rot as Rot4);
  return [b.x, b.z, b.x + w - 1, b.z + d - 1];
}

/** The open tiles along a building's sides (not its door side when `noDoor`), nearest the middle of each side first. */
function besideTiles(
  m: Mirror,
  b: BuildingView,
  noDoor: boolean,
): { x: number; z: number; dx: number; dz: number }[] {
  const r = rectOf(b);
  const def = content.buildingById.get(b.def);
  if (!r || !def) return [];
  const front = entranceTiles(def, b.x, b.z, b.rot as Rot4).front;
  const out: { x: number; z: number; dx: number; dz: number; k: number }[] = [];
  const [x0, z0, x1, z1] = r;
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  const push = (x: number, z: number, dx: number, dz: number): void => {
    if (noDoor && x === front[0] && z === front[1]) return;
    if (noDoor && (front[0] < x0 || front[0] > x1) && dx !== 0 && Math.sign(front[0] - mx) === dx) return;
    if (noDoor && (front[1] < z0 || front[1] > z1) && dz !== 0 && Math.sign(front[1] - mz) === dz) return;
    if (!canStand(m, x + 0.5, z + 0.5)) return;
    out.push({ x, z, dx, dz, k: Math.abs(x - mx) + Math.abs(z - mz) });
  };
  for (let x = x0; x <= x1; x++) {
    push(x, z0 - 1, 0, -1);
    push(x, z1 + 1, 0, 1);
  }
  for (let z = z0; z <= z1; z++) {
    push(x0 - 1, z, -1, 0);
    push(x1 + 1, z, 1, 0);
  }
  return out.sort((a, b2) => a.k - b2.k || a.x - b2.x || a.z - b2.z);
}

/** Where the trunk of the tree on a tile stands (as `layers/trees.ts` places it). */
export function trunkAt(m: Mirror, x: number, z: number): [number, number] {
  let n = 0;
  let ox = 0;
  let oz = 0;
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++)
      if (
        (dx || dz) &&
        x + dx >= 0 &&
        z + dz >= 0 &&
        x + dx < MAP_SIZE &&
        z + dz < MAP_SIZE &&
        m.tree(x + dx, z + dz)
      ) {
        n++;
        ox += dx;
        oz += dz;
      }
  const jx = (hash2(x, z, 1) - 0.5) * 0.5 + (n ? (ox / n) * 0.14 : 0);
  const jz = (hash2(x, z, 2) - 0.5) * 0.5 + (n ? (oz / n) * 0.14 : 0);
  return [x + 0.5 + jx, z + 0.5 + jz];
}

function waterWord(w: number): string {
  return w === POND ? 'the pond' : w === 4 ? 'the canal' : 'the river';
}

function placeName(m: Mirror, x: number, z: number): string | null {
  return m.placeAt(Math.floor(z) * MAP_SIZE + Math.floor(x))?.name ?? null;
}

export interface Sites {
  key: string;
  byKind: Map<LeisureKind, Site[]>;
}

const sitesCache = new WeakMap<Mirror, Sites>();

/** Every place a doing may be done in this valley now, by kind (cached until the map, buildings, decor or folk change). */
export function sitesOf(m: Mirror): Sites {
  const key = `${m.revision.value}|${m.roadVersion}|${m.hamletRevision.value}|${m.placesRevision.value}|${m.buildings.size}|${m.decor.size}`;
  const hit = sitesCache.get(m);
  if (hit?.key === key) return hit;
  const byKind = new Map<LeisureKind, Site[]>();
  const add = (s: Site): void => {
    let list = byKind.get(s.kind);
    if (!list) byKind.set(s.kind, (list = []));
    list.push(s);
  };
  const doors = homeDoors(m);
  // Only places a home is near enough to send someone to are worth listing.
  const nearHome = (x: number, z: number, reach: number): boolean =>
    doors.some((d) => Math.abs(d.x - x) + Math.abs(d.z - z) <= reach);

  // The banks: an open tile beside water, one in a few along a shore, facing the water.
  const S = MAP_SIZE;
  for (let z = 1; z < S - 1; z++)
    for (let x = 1; x < S - 1; x++) {
      if (m.water(x, z) || m.occupant(x, z) || m.road(x, z)) continue;
      let wx = 0;
      let wz = 0;
      let w = 0;
      for (const [dx, dz] of STEPS) {
        const v = m.water(x + dx, z + dz);
        if (FISHING_WATER.has(v)) {
          wx = dx;
          wz = dz;
          w = v;
          break;
        }
      }
      if (!w || hash2(x, z, 601) > 0.22 || !nearHome(x + 0.5, z + 0.5, 16)) continue;
      const sx = x + 0.5 + wx * 0.3;
      const sz = z + 0.5 + wz * 0.3;
      if (decorAt(m, sx, sz, 0.25)) continue;
      const near = placeName(m, x, z);
      const base = {
        key: z * S + x,
        x: sx,
        z: sz,
        heading: Math.atan2(wx, wz),
        tx: x,
        tz: z,
        what: w === POND ? 'pond' : w === 4 ? 'canal' : 'river',
        name: near ? `${waterWord(w)} at ${near}` : waterWord(w),
        lift: 0,
        household: 0,
      };
      add({ ...base, kind: 'fish' });
      if (w === POND) add({ ...base, kind: 'ducks', key: base.key + 1 });
    }

  // Decor: beds and planters, the duck pond, braziers and bonfires, low walls.
  const decor = [...m.decor.values()].sort((a, b) => a.id - b.id);
  for (const d of decor) {
    const def = content.decorById.get(d.def);
    const p = pieceAt(d.fx, d.fz, d.rot);
    if (GARDEN_DEFS.has(d.def)) {
      for (const [dx, dz] of STEPS) {
        const sx = p.x + dx * 0.36;
        const sz = p.z + dz * 0.36;
        if (!canStand(m, sx, sz) || decorAt(m, sx, sz, 0.2, d.id) || !nearHome(sx, sz, 10)) continue;
        add({
          kind: 'garden',
          key: d.id * 8 + 1,
          x: sx,
          z: sz,
          heading: Math.atan2(-dx, -dz),
          tx: Math.floor(sx),
          tz: Math.floor(sz),
          what: d.def,
          name: placeName(m, p.x, p.z),
          lift: 0,
          household: 0,
        });
        break;
      }
    } else if (d.def === 'duck-pond') {
      for (const [dx, dz] of STEPS) {
        const sx = p.x + dx * 0.62;
        const sz = p.z + dz * 0.62;
        if (!canStand(m, sx, sz) || decorAt(m, sx, sz, 0.15, d.id)) continue;
        add({
          kind: 'ducks',
          key: d.id * 8 + 2,
          x: sx,
          z: sz,
          heading: Math.atan2(-dx, -dz),
          tx: Math.floor(sx),
          tz: Math.floor(sz),
          what: 'duck-pond',
          name: 'the duck pond',
          lift: 0,
          household: 0,
        });
        break;
      }
    } else if (def?.warm) {
      // A ring round the fire, facing in.
      for (let k = 0; k < 4; k++) {
        const a = hash2(d.id, 3, 607) * Math.PI * 2 + (k * Math.PI) / 2;
        const sx = p.x + Math.sin(a) * 0.46;
        const sz = p.z + Math.cos(a) * 0.46;
        if (!canStand(m, sx, sz) || decorAt(m, sx, sz, 0.12, d.id)) continue;
        add({
          kind: 'warm',
          key: d.id * 8 + 3 + k * 1024,
          x: sx,
          z: sz,
          heading: Math.atan2(p.x - sx, p.z - sz),
          tx: Math.floor(sx),
          tz: Math.floor(sz),
          what: d.def,
          name: null,
          lift: 0,
          household: 0,
        });
      }
    } else if (d.def === 'low-wall') {
      // On the coping, facing whichever side is open (kit +z first).
      for (const sgn of [1, -1]) {
        const fx = p.sn * sgn;
        const fz = p.c * sgn;
        if (!canStand(m, p.x + fx * 0.6, p.z + fz * 0.6) || !canStand(m, p.x, p.z)) continue;
        if (!nearHome(p.x, p.z, 8)) break;
        add({
          kind: 'rest',
          key: d.id * 8 + 4,
          x: p.x + fx * 0.03,
          z: p.z + fz * 0.03,
          heading: Math.atan2(fx, fz),
          tx: Math.floor(p.x + fx * 0.6),
          tz: Math.floor(p.z + fz * 0.6),
          what: 'wall',
          name: placeName(m, p.x, p.z),
          lift: seatLift(WALL_TOP),
          household: 0,
        });
        break;
      }
    }
  }

  // Buildings: wells, woodpiles by homes and the foresters' lodge, sites and the builders' yard,
  // market stalls, and eaves to shelter under.
  const buildings = [...m.buildings.values()].sort((a, b) => a.id - b.id);
  const homeOf = new Map<number, HomeDoor>();
  for (const d of doors) homeOf.set(d.building, d);
  for (const b of buildings) {
    const def = content.buildingById.get(b.def);
    if (!def) continue;
    const built = b.stage === 'built';
    const front = entranceTiles(def, b.x, b.z, b.rot as Rot4).front;
    const r = rectOf(b)!;
    const mx = (r[0] + r[2] + 1) / 2;
    const mz = (r[1] + r[3] + 1) / 2;
    if (built && b.def === 'well') {
      const [fx, fz] = front;
      if (canStand(m, fx + 0.5, fz + 0.5)) {
        const dx = mx - (fx + 0.5);
        const dz = mz - (fz + 0.5);
        const len = Math.hypot(dx, dz) || 1;
        add({
          kind: 'well',
          key: b.id * 8 + 5,
          // At the rim: the far edge of the front tile, the well's own tile being its footprint.
          x: fx + 0.5 + (dx / len) * 0.4,
          z: fz + 0.5 + (dz / len) * 0.4,
          heading: Math.atan2(dx, dz),
          tx: fx,
          tz: fz,
          what: 'well',
          name: placeName(m, fx, fz),
          lift: 0,
          household: 0,
        });
      }
    }
    const home = homeOf.get(b.id);
    if (built && (home || b.def === 'foresters-lodge')) {
      const side = besideTiles(m, b, true)[0];
      if (side) {
        add({
          kind: 'chop',
          key: b.id * 8 + 6,
          x: side.x + 0.5 + side.dx * 0.1,
          z: side.z + 0.5 + side.dz * 0.1,
          // Facing the woodpile along the wall.
          heading: Math.atan2(-side.dx, -side.dz) + 0.6,
          tx: side.x,
          tz: side.z,
          what: home ? 'home' : 'lodge',
          name: null,
          lift: 0,
          household: home ? home.household : 0,
        });
      }
    }
    if (home && built) {
      // The doorstep: sat on it, facing the street.
      const sx = home.x + home.fx * 0.16;
      const sz = home.z + home.fz * 0.16;
      if (canStand(m, sx + home.fx * 0.3, sz + home.fz * 0.3))
        add({
          kind: 'rest',
          key: b.id * 8 + 7,
          x: sx,
          z: sz,
          heading: Math.atan2(home.fx, home.fz),
          tx: Math.floor(sx + home.fx * 0.3),
          tz: Math.floor(sz + home.fz * 0.3),
          what: 'step',
          name: null,
          lift: seatLift(STEP_TOP),
          household: home.household,
        });
    }
    if (!built || b.def === 'builders-yard') {
      const side = besideTiles(m, b, false)[0];
      if (side && nearHome(side.x, side.z, 14))
        add({
          kind: 'saw',
          key: b.id * 8 + 0,
          x: side.x + 0.5,
          z: side.z + 0.5,
          heading: Math.atan2(-side.dx, -side.dz) + Math.PI / 2,
          tx: side.x,
          tz: side.z,
          what: built ? 'yard' : 'site',
          name: built ? null : (content.buildingById.get(b.def)?.name ?? null),
          lift: 0,
          household: 0,
        });
    }
    if (built && (b.def === 'market-stall' || b.def === 'market-square')) {
      const [fx, fz] = front;
      if (canStand(m, fx + 0.5, fz + 0.5)) {
        const dx = mx - (fx + 0.5);
        const dz = mz - (fz + 0.5);
        const len = Math.hypot(dx, dz) || 1;
        const at = { x: fx + 0.5 - (dx / len) * 0.12, z: fz + 0.5 - (dz / len) * 0.12 };
        add({
          kind: 'market',
          key: b.id * 8 + 1,
          ...at,
          heading: Math.atan2(dx, dz),
          tx: fx,
          tz: fz,
          what: b.def,
          name: placeName(m, fx, fz),
          lift: 0,
          household: 0,
        });
        // Under the stall's awning, looking out at the rain.
        add({
          kind: 'shelter',
          key: b.id * 8 + 2,
          x: fx + 0.5 + (dx / len) * 0.28,
          z: fz + 0.5 + (dz / len) * 0.28,
          heading: Math.atan2(-dx, -dz),
          tx: fx,
          tz: fz,
          what: 'awning',
          name: null,
          lift: 0,
          household: 0,
        });
      }
    }
    if (built && def.size[0] * def.size[1] >= 2) {
      // The eaves: tight to a wall, looking out. Two a building at most.
      for (const side of besideTiles(m, b, false).slice(0, 2))
        add({
          kind: 'shelter',
          key: b.id * 8 + 3 + side.x * 7 + side.z * 13,
          x: side.x + 0.5 - side.dx * 0.3,
          z: side.z + 0.5 - side.dz * 0.3,
          heading: Math.atan2(side.dx, side.dz),
          tx: side.x,
          tz: side.z,
          what: 'eaves',
          name: null,
          lift: 0,
          household: 0,
        });
    }
  }
  // The market moves on to the nearest other stall within six tiles.
  const stalls = byKind.get('market') ?? [];
  for (const s of stalls) {
    let best: Site | null = null;
    let bd = 36;
    for (const o of stalls) {
      const d = (o.x - s.x) ** 2 + (o.z - s.z) ** 2;
      if (o !== s && d < bd) {
        bd = d;
        best = o;
      }
    }
    if (best) s.next = { x: best.x, z: best.z, heading: best.heading };
  }

  // Big trees standing a little apart: their shade for a nap, their crown for shelter.
  for (let z = 1; z < S - 1; z++)
    for (let x = 1; x < S - 1; x++) {
      if (!m.tree(x, z) || m.treeStage(x, z) < 3 || m.occupant(x, z) || m.water(x, z)) continue;
      if (hash2(x, z, 611) > 0.35) continue;
      let crowd = 0;
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && m.tree(x + dx, z + dz)) crowd++;
      if (crowd > 3) continue;
      const [cx, cz] = trunkAt(m, x, z);
      for (const [dx, dz] of STEPS) {
        const nx = x + dx;
        const nz = z + dz;
        if (m.tree(nx, nz) || m.road(nx, nz) || !canStand(m, nx + 0.5, nz + 0.5)) continue;
        const sx = cx + dx * 0.2;
        const sz = cz + dz * 0.2;
        if (!canStand(m, sx, sz) || decorAt(m, sx, sz, 0.25) || !nearHome(sx, sz, 14)) continue;
        const word = treeDefAt(m.tree(x, z))?.name.toLowerCase() ?? 'tree';
        const name = `the old ${word}`;
        add({
          kind: 'nap',
          key: z * S + x,
          x: sx,
          z: sz,
          heading: Math.atan2(dx, dz),
          tx: nx,
          tz: nz,
          what: `tree:${word}`,
          name,
          lift: GROUND_LIFT,
          household: 0,
        });
        add({
          kind: 'shelter',
          key: z * S + x + S * S,
          x: cx + dx * 0.26,
          z: cz + dz * 0.26,
          heading: Math.atan2(dx, dz),
          tx: nx,
          tz: nz,
          what: `tree:${word}`,
          name,
          lift: 0,
          household: 0,
        });
        break;
      }
    }

  // The fields: a few places along each digging farm's field edge, a step into the crop from open
  // ground, facing along into the field.
  const owner = m.layers.fieldOwner;
  if (owner) {
    const edges = new Map<number, { x: number; z: number; dx: number; dz: number; k: number }[]>();
    for (let z = 1; z < S - 1; z++)
      for (let x = 1; x < S - 1; x++) {
        const f = owner[z * S + x] ?? 0;
        if (!f || !canStand(m, x + 0.5, z + 0.5)) continue;
        for (const [dx, dz] of STEPS) {
          const wx = x + dx;
          const wz = z + dz;
          if ((owner[wz * S + wx] ?? 0) !== 0 || !walkable(m, wx + 0.5, wz + 0.5)) continue;
          let list = edges.get(f);
          if (!list) edges.set(f, (list = []));
          list.push({ x, z, dx, dz, k: hash2(x, z, 813) });
          break;
        }
      }
    for (const [farm, list] of edges) {
      const b = m.buildings.get(farm);
      if (!b || b.stage !== 'built' || fieldWorkKind(b.def, 0, 0) === null) continue;
      list.sort((a, c) => a.k - c.k || a.x - c.x || a.z - c.z);
      for (const e of list.slice(0, FIELD_SPOTS))
        add({
          kind: 'field',
          key: e.z * S + e.x + 2 * S * S,
          x: e.x + 0.5 + e.dx * 0.2,
          z: e.z + 0.5 + e.dz * 0.2,
          heading: Math.atan2(-e.dx, -e.dz),
          tx: e.x + e.dx,
          tz: e.z + e.dz,
          what: b.def,
          name: null,
          lift: 0,
          household: 0,
          farm,
        });
    }
  }
  for (const list of byKind.values()) list.sort((a, b) => a.key - b.key);
  const out = { key, byKind };
  sitesCache.set(m, out);
  return out;
}

// ------------------------------------------------------------------------------------- the plans

/** One resident at a doing this tick. */
export interface LeisurePlan {
  id: number;
  kind: LeisureKind;
  site: Site;
  /** From their own door ('home': the sim has them indoors) or from where the sim has them idle ('out'). */
  from: 'home' | 'out';
  /** The way there, world tiles: from just inside the door (or where they stand) to the site. */
  path: [number, number][];
  /** The doing's game time, [t0, t1) ticks. */
  t0: number;
  t1: number;
  /** A doing's variant: the garden's 0 watering, 1 snipping; the field's work; 0 otherwise. */
  variant: number;
  /** A child alongside (the ducks), or 0. */
  other: number;
  /** This figure is the `other` of someone else's plan (the child at the ducks). */
  second?: boolean;
}

/** A cached pick for a place and a slot: who, the way there and the window. */
interface Pick {
  id: number;
  other: number;
  path: [number, number][];
  t0: number;
  t1: number;
  variant: number;
  household: number;
}

const picks = new Map<string, Pick | null>();
let picksKey = '';

/** Tests and a new valley: forget the cached picks. */
export function resetLeisurePlans(): void {
  picks.clear();
  picksKey = '';
}

const dayOfTick = (tick: number): number => Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

function isBaby(r: ResidentView, today: number): boolean {
  return r.stage === 'child' && r.bornDay !== undefined && today - r.bornDay < 24;
}

/** Drops the middle points of straight runs (a path of tile middles). */
function straighten(path: [number, number][]): [number, number][] {
  if (path.length < 3) return path;
  const out: [number, number][] = [path[0]!];
  for (let i = 1; i < path.length - 1; i++) {
    const a = out[out.length - 1]!;
    const b = path[i]!;
    const c = path[i + 1]!;
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push(b);
  }
  out.push(path[path.length - 1]!);
  return out;
}

/** The walk from inside a home's door to a site: through the doorway, along the way, onto the spot. */
export function walkFromDoor(m: Mirror, h: HomeDoor, site: Site): [number, number][] | null {
  const fx = Math.floor(h.x + h.fx * 0.5);
  const fz = Math.floor(h.z + h.fz * 0.5);
  const inside: [number, number] = [h.x - h.fx * 0.22, h.z - h.fz * 0.22];
  if (fx === site.tx && fz === site.tz) return [inside, [h.x, h.z], [site.x, site.z]];
  const way = findPath(m, [fx, fz], [site.tx, site.tz], 1500);
  if (!way) return null;
  const tiles = straighten(way);
  tiles[tiles.length - 1] = [site.x, site.z];
  return [inside, [h.x, h.z], ...tiles];
}

/** The length of a path (tiles). */
export function pathLength(path: readonly [number, number][]): number {
  let d = 0;
  for (let i = 1; i < path.length; i++)
    d += Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]);
  return d;
}

/** The households a doing between t0 and t1 must leave alone (their doorstep slots). */
function stepBusy(m: Mirror, t0: number, t1: number): Set<number> {
  const out = new Set<number>();
  for (let s = Math.floor(t0 / DOOR_SLOT); s <= Math.floor((t1 - 1) / DOOR_SLOT); s++)
    for (const h of doorstepHouseholds(m, s)) out.add(h);
  return out;
}

/**
 * Who of the homes within reach comes to a site in a slot, and the way there; null when nobody
 * does. A pure function of the Mirror and the slot (cached), so it holds still through the slot.
 */
function pickFromHomes(m: Mirror, rule: LeisureRule, site: Site, slot: number): Pick | null {
  if (hash2(site.key, slot, rule.salt) >= (forced ? 1 : rule.chance)) return null;
  const start = slot * rule.slot;
  const t0 = start + Math.floor(hash2(site.key, slot, rule.salt + 1) * 0.25 * rule.slot);
  const h0 = hourOfTick(t0);
  const season = m.clock.value.season;
  const weather = (m.weather.value?.today ?? 'clear') as WeatherKind;
  if (!ruleOpen(rule, h0, season, weather)) return null;
  const end = hoursEnd(rule, h0);
  const len = Math.floor((0.5 + hash2(site.key, slot, rule.salt + 2) * 0.3) * rule.slot);
  const t1 = Math.min(t0 + len, t0 + Math.round((end - h0) * TICKS_PER_HOUR));
  if (t1 - t0 < rule.slot * 0.25) return null;
  const h1 = hourOfTick(t1 - 1);
  const today = dayOfTick(t0);
  const away = stepBusy(m, t0, t1);
  const cands: { r: ResidentView; h: HomeDoor; k: number }[] = [];
  for (const h of homeDoors(m)) {
    if (site.household && h.household !== site.household) continue;
    if (Math.abs(h.x - site.x) + Math.abs(h.z - site.z) > rule.reach || away.has(h.household)) continue;
    for (const id of m.households.get(h.household)?.members ?? []) {
      const r = m.residents.get(id);
      if (!r || isBaby(r, today) || !rule.who(r, h0) || !homeFree(r, h0) || !homeFree(r, h1)) continue;
      // The Riverfolk fish more than most.
      let k = hash2(id, slot * 31 + (site.key % 100003), rule.salt + 3);
      if (rule.kind === 'fish' && r.species === 'otter') k *= 0.4;
      cands.push({ r, h, k });
    }
  }
  cands.sort((a, b) => a.k - b.k || a.r.id - b.r.id);
  for (const c of cands.slice(0, 3)) {
    const path = walkFromDoor(m, c.h, site);
    if (!path || pathLength(path) > rule.reach * 1.5 + 1) continue;
    let other = 0;
    if (rule.kind === 'ducks' && h0 >= 15) {
      // A child of the house comes too, after school.
      const kids = (m.households.get(c.h.household)?.members ?? [])
        .map((id) => m.residents.get(id))
        .filter((r): r is ResidentView => !!r && r.stage === 'child' && !isBaby(r, today))
        .sort((a, b) => a.id - b.id);
      if (kids.length > 0) other = kids[Math.floor(hash2(c.r.id, slot, 463) * kids.length)]!.id;
    }
    const variant = rule.kind === 'garden' ? (hash2(c.r.id, slot, 467) < 0.55 ? 0 : 1) : 0;
    return { id: c.r.id, other, path, t0, t1, variant, household: c.h.household };
  }
  return null;
}

/** A building's door as a walk's start (as `homeDoors` finds a home's). */
function buildingDoor(b: BuildingView): HomeDoor | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const rot = b.rot as Rot4;
  const [ex, ez] = entranceTiles(def, b.x, b.z, rot).entrance;
  const [fx, fz] = facing(rot);
  return { household: 0, building: b.id, x: ex + 0.5 + fx * 0.5, z: ez + 0.5 + fz * 0.5, fx, fz };
}

/**
 * Which of a farm's hands at work goes out to a place on its field in a slot, the season's work and
 * the way there; null when nobody does. Pure and cached, as `pickFromHomes`.
 */
function pickFieldHand(m: Mirror, rule: LeisureRule, site: Site, slot: number): Pick | null {
  if (hash2(site.key, slot, rule.salt) >= (forced ? 1 : rule.chance)) return null;
  const farm = site.farm ? m.buildings.get(site.farm) : undefined;
  const door = farm ? buildingDoor(farm) : null;
  if (!farm || !door) return null;
  const start = slot * rule.slot;
  const t0 = start + Math.floor(hash2(site.key, slot, rule.salt + 1) * 0.2 * rule.slot);
  const h0 = hourOfTick(t0);
  const season = m.clock.value.season;
  const weather = (m.weather.value?.today ?? 'clear') as WeatherKind;
  if (!ruleOpen(rule, h0, season, weather)) return null;
  const work = fieldWorkKind(farm.def, season, hash2(site.key, slot, rule.salt + 4));
  if (!work) return null;
  const end = hoursEnd(rule, h0);
  const len = Math.floor((0.55 + hash2(site.key, slot, rule.salt + 2) * 0.25) * rule.slot);
  const t1 = Math.min(t0 + len, t0 + Math.round((end - h0) * TICKS_PER_HOUR));
  if (t1 - t0 < rule.slot * 0.25) return null;
  const h1 = hourOfTick(t1 - 1);
  const today = dayOfTick(t0);
  // At work all through the window by the sim's day table (so indoors at the farm).
  const cands: { r: ResidentView; k: number }[] = [];
  for (const r of m.residents.values()) {
    if (r.jobId !== farm.id || isBaby(r, today) || !rule.who(r, h0)) continue;
    if (homeFree(r, h0) || homeFree(r, h1) || h0 < 8 || h1 >= 17) continue;
    cands.push({ r, k: hash2(r.id, slot * 31 + (site.key % 100003), rule.salt + 3) });
  }
  cands.sort((a, b) => a.k - b.k || a.r.id - b.r.id);
  const c = cands[0];
  if (!c) return null;
  const path = walkFromDoor(m, door, site);
  if (!path || pathLength(path) > rule.reach * 1.5 + 1) return null;
  return { id: c.r.id, other: 0, path, t0, t1, variant: FIELD_ORDER.indexOf(work), household: 0 };
}

/** A row of the sim's frame: who is out, where, doing what. */
export interface FrameRow {
  id: number;
  x: number;
  z: number;
  heading: number;
  anim: number;
  flags: number;
}

/** The sim's frame as rows by id (residents only). */
export function frameRows(frame: Float32Array): Map<number, FrameRow> {
  const out = new Map<number, FrameRow>();
  for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) {
    const anim = frame[o + 5]!;
    if (anim === AgentAnim.cart) continue;
    out.set(frame[o]!, {
      id: frame[o]!,
      x: frame[o + 1]!,
      z: frame[o + 2]!,
      heading: frame[o + 4]!,
      anim,
      flags: frame[o + 7]!,
    });
  }
  return out;
}

/** Whether a resident out in the rain carries an umbrella (as the agents layer decides it). */
export function hasUmbrella(id: number): boolean {
  return hash2(id, 29, 11) < 0.6;
}

/**
 * Everyone at a doing at `tick`, by id (into `out`, cleared first). `frame` is the sim's own agent
 * frame (who it has out of doors), `busy` the residents another scene has (a moment, the festival,
 * a gathering, the band, the town's musicians, a doorstep doing, a game, a project's crew).
 */
export function planLeisure(
  m: Mirror,
  tick: number,
  frame: Float32Array,
  busy: { has(id: number): boolean },
  out: Map<number, LeisurePlan>,
): void {
  out.clear();
  const key = `${sitesOf(m).key}|${m.weather.value?.today}|${m.clock.value.season}|${forced ?? ''}`;
  if (key !== picksKey || picks.size > 4000) {
    picks.clear();
    picksKey = key;
  }
  const fest = m.festival.value;
  if (fest?.live) return;
  const hour = hourOfTick(tick);
  const season = m.clock.value.season;
  const weather = (m.weather.value?.today ?? 'clear') as WeatherKind;
  const today = dayOfTick(tick);
  const sites = sitesOf(m);
  const rows = frameRows(frame);
  const cap = leisureCap(m.residents.size);
  const taken = (id: number): boolean => busy.has(id) || out.has(id);
  // Two figures never stand on one spot (an awning and the eaves beside it, two doings by one door).
  const crowded = (x: number, z: number): boolean => {
    for (const p of out.values()) if ((p.site.x - x) ** 2 + (p.site.z - z) ** 2 < CROWD * CROWD) return true;
    return false;
  };
  for (const kind of LEISURE_KINDS) {
    const rule = LEISURE_RULES[kind];
    if (!ruleOpen(rule, hour, season, weather)) continue;
    const list = sites.byKind.get(kind) ?? [];
    let n = 0;
    const slot = Math.floor(tick / rule.slot);
    // From home (a field hand: from the farm): a pick a place and a slot, held through its window.
    const hands = new Map<number, number>();
    if (rule.reach > 0)
      for (const site of list) {
        if (n >= rule.cap || out.size >= cap) break;
        if (site.farm && (hands.get(site.farm) ?? 0) >= FIELD_HANDS) continue;
        const pk = `${kind}:${site.key}:${slot}`;
        let p = picks.get(pk);
        if (p === undefined)
          picks.set(
            pk,
            (p = kind === 'field' ? pickFieldHand(m, rule, site, slot) : pickFromHomes(m, rule, site, slot)),
          );
        if (!p || tick < p.t0 || tick >= p.t1) continue;
        if (taken(p.id) || rows.has(p.id) || crowded(site.x, site.z)) continue;
        if (site.farm) hands.set(site.farm, (hands.get(site.farm) ?? 0) + 1);
        const plan: LeisurePlan = {
          id: p.id,
          kind,
          site,
          from: 'home',
          path: p.path,
          t0: p.t0,
          t1: p.t1,
          variant: p.variant,
          other: 0,
        };
        out.set(p.id, plan);
        n++;
        const kid = p.other ? m.residents.get(p.other) : undefined;
        if (kid && out.size < cap && !taken(kid.id) && !rows.has(kid.id) && !isBaby(kid, today)) {
          plan.other = kid.id;
          const lx = -Math.cos(site.heading) * 0.3;
          const lz = Math.sin(site.heading) * 0.3;
          const ks: Site = { ...site, x: site.x + lx, z: site.z + lz };
          const kp = p.path.slice(0, -1);
          kp.push([ks.x, ks.z]);
          out.set(kid.id, { ...plan, id: kid.id, site: ks, path: kp, other: p.id, second: true });
        }
      }
    // Already out: idle folk near a place come over to it.
    if (rule.near > 0 && n < rule.cap) {
      const idle = [...rows.values()]
        .filter((r) => r.anim === AgentAnim.idle && !taken(r.id) && m.residents.has(r.id))
        .sort((a, b) => a.id - b.id);
      const used = new Set([...out.values()].map((p) => p.site.key));
      for (const r of idle) {
        if (n >= rule.cap || out.size >= cap) break;
        const res = m.residents.get(r.id)!;
        if (isBaby(res, today) || !rule.who(res, hour)) continue;
        if (kind === 'shelter' && (hasUmbrella(r.id) || (r.flags & AgentFlags.watch) !== 0)) continue;
        if (kind !== 'shelter' && hash2(r.id, slot, rule.salt + 5) >= (forced ? 1 : rule.chance)) continue;
        let best: Site | null = null;
        let bd = rule.near * rule.near;
        for (const s of list) {
          if (used.has(s.key) || crowded(s.x, s.z)) continue;
          const d = (s.x - r.x) ** 2 + (s.z - r.z) ** 2;
          if (d < bd) {
            bd = d;
            best = s;
          }
        }
        if (!best) continue;
        const way = findPath(m, [Math.floor(r.x), Math.floor(r.z)], [best.tx, best.tz], 300);
        if (!way) continue;
        const path = straighten(way);
        path[0] = [r.x, r.z];
        path[path.length - 1] = [best.x, best.z];
        if (path.length === 1) path.push([best.x, best.z]);
        used.add(best.key);
        out.set(r.id, {
          id: r.id,
          kind,
          site: best,
          from: 'out',
          path,
          t0: slot * rule.slot,
          t1: (slot + 1) * rule.slot,
          variant: 0,
          other: 0,
        });
        n++;
      }
    }
  }
}

/** Whether a resident walking at a pace of `pace` tiles a second needs `seconds` to walk a plan's way. */
export function walkSeconds(plan: LeisurePlan, pace: number): number {
  return pathLength(plan.path) / pace;
}

/** Where a tile index is, for tests: whether (x, z) is inside a building's footprint. */
export function inFootprint(m: Mirror, x: number, z: number): boolean {
  return m.occupant(Math.floor(x), Math.floor(z)) !== 0;
}

/** Whether every point of a path stands on walkable ground (roads, bridges, open ground). */
export function pathWalkable(m: Mirror, path: readonly [number, number][]): boolean {
  // The first point is just inside a door (the wall hides it) for a walk from home.
  return path.slice(2).every(([x, z]) => walkable(m, x, z));
}
