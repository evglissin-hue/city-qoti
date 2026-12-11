// P9J: things people do (docs/build/cycle-p9-people-and-plenty.md, P9J). A pure plan of the shared
// Mirror and the game's tick, as the doorstep doings are (`doingPoses.ts`): who goes out to do what,
// where, when and for how long. Each doing has its hours, its weather and its seasons, a cap on how
// many at once, and a slot of game time in which a place may have someone at it; a cap over all of
// them grows gently with the town. Folk come out of their own door and walk there by the roads and
// open ground (`findPath`), and walk home again when the doing is over; a few doings take folk the
// sim already has idle outdoors nearby instead (sheltering from rain, warming hands, the market).
// Nobody is chosen who is at work or asleep (the sim's day table, `homeFree`), a baby, or busy with
// a moment, the festival, a gathering, the bandstand, the town's music or another doing (`busy`).
// The hands of the farms and the outdoor trades are the other way round: at work by the sim's day,
// some step out of their own workplace's door to its field, yard, woodpile, bank or stall front.
//
// Both seats plan the same from the same reads: every choice is a seeded hash of ids, places and
// slots, never the local clock. One read is the picture's: where the dressing drew a woodpile
// (`woodpiles.ts`), which both seats draw alike from shared state. The pose provider
// (`leisurePoses.ts`) stages the figures, publishes the sounds and gives the card its words.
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
import { apiaryWorkSpots, farmWorkSpots, type WorkSpot } from '@qoti/art';
import { Matrix4, Vector3 } from 'three';
import type { Mirror } from '../state/mirror';
import { fpToWorld, hash2 } from './coords';
import { DOOR_SLOT, doorstepHouseholds, homeDoors, homeFree, hourOfTick, type HomeDoor } from './doingPoses';
import { fieldWork as fieldWorkKind, FIELD_ORDER } from './fieldWork';
import { SEAT_DROP } from './gait';
import { buildingKitOptions, buildingMatrix } from './kitGeometry';
import { findPath, walkable } from './moments';
import { treeDefAt } from './treeTable';
import { woodpileRevision, woodpilesOf, type Woodpile } from './woodpiles';

// ------------------------------------------------------------------------------------- the rules

export type LeisureKind =
  | 'fish'
  | 'ducks'
  | 'garden'
  | 'well'
  | 'chop'
  | 'market'
  | 'nap'
  | 'shelter'
  | 'warm'
  | 'rest'
  | 'field'
  | 'trade';

/** Every doing planned here, in the order the planner gives out places (first come, first served). */
export const LEISURE_KINDS: readonly LeisureKind[] = [
  'field',
  'trade',
  'shelter',
  'warm',
  'well',
  'fish',
  'ducks',
  'garden',
  'chop',
  'market',
  'nap',
  'rest',
];

/**
 * What a hand of an outdoor trade does outside the workplace in work hours (the 'trade' doing; a
 * plan's `variant` is the index here): sawing at the builders' yard or a building site, splitting
 * and stacking at the foresters' lodge's woodpile, a rod or the nets on the bank by the fishery,
 * keeping a market stall's front, picking in the orchard, seeing to the hives.
 */
export type TradeWork = 'saw' | 'chop' | 'stack' | 'fish' | 'nets' | 'keep' | 'pick' | 'hives';
export const TRADE_ORDER: readonly TradeWork[] = [
  'saw',
  'chop',
  'stack',
  'fish',
  'nets',
  'keep',
  'pick',
  'hives',
];

/** Each outdoor workplace (by its def, or a farmstead's trade): its works, seasons, weather and hands. */
export interface TradeRule {
  works: readonly TradeWork[];
  seasons: readonly number[];
  weather: readonly WeatherKind[];
  /** At most this many of its hands out at once. */
  hands: number;
}

const DRY_WORK: readonly WeatherKind[] = ['clear', 'cloudy', 'fog', 'heat'];
const MARKET_WEATHER: readonly WeatherKind[] = ['clear', 'cloudy', 'fog', 'heat', 'snow'];

export const TRADE_RULES: ReadonlyMap<string, TradeRule> = new Map<string, TradeRule>([
  ['apiary', { works: ['hives'], seasons: [0, 1, 2], weather: ['clear', 'heat'], hands: 1 }],
  ['builders-yard', { works: ['saw'], seasons: [0, 1, 2], weather: DRY_WORK, hands: 2 }],
  ['fishery', { works: ['fish', 'nets'], seasons: [0, 1, 2], weather: DRY_WORK, hands: 2 }],
  [
    'foresters-lodge',
    {
      works: ['chop', 'stack'],
      seasons: [0, 1, 2, 3],
      weather: ['clear', 'cloudy', 'fog', 'snow'],
      hands: 2,
    },
  ],
  ['hives', { works: ['hives'], seasons: [0, 1, 2], weather: ['clear', 'heat'], hands: 1 }],
  ['market-square', { works: ['keep'], seasons: [0, 1, 2, 3], weather: MARKET_WEATHER, hands: 2 }],
  ['market-stall', { works: ['keep'], seasons: [0, 1, 2, 3], weather: MARKET_WEATHER, hands: 1 }],
  ['orchard', { works: ['pick'], seasons: [1, 2], weather: DRY_WORK, hands: 2 }],
]);

/** The trade rule for a building: its farmstead trade's (the orchard, the hives), else its def's. */
export function tradeRuleOf(b: BuildingView): TradeRule | undefined {
  return (b.trade ? TRADE_RULES.get(b.trade) : undefined) ?? TRADE_RULES.get(b.def);
}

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
    chance: 0.4,
    reach: 14,
    near: 0,
    // A child out of school with a rod too (the sim says when they are free).
    who: anyone,
    salt: 401,
  },
  // An elder, a grown-up with the time or a child, with a crust for the ducks on a pond.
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
    who: (r) => r.stage === 'elder' || r.stage === 'adult' || r.stage === 'child',
    salt: 409,
  },
  // Watering and snipping at the beds and planters, mornings and early evenings.
  garden: {
    kind: 'garden',
    hours: [
      [7, 11.5],
      [16.5, 20.5],
    ],
    seasons: [0, 1, 2],
    weather: DRY,
    cap: 6,
    slot: DOOR_SLOT,
    chance: 0.3,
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
  // Firewood split by the house in autumn and winter, before work or in the day.
  chop: {
    kind: 'chop',
    hours: [
      [6.5, 12],
      [14, 17],
    ],
    seasons: [2, 3],
    weather: ['clear', 'cloudy', 'fog', 'snow'],
    cap: 3,
    slot: DOOR_SLOT,
    chance: 0.3,
    reach: 6,
    near: 0,
    who: grown,
    salt: 431,
  },
  // A basket on the arm along the stalls.
  market: {
    kind: 'market',
    hours: [
      [9, 13],
      [15, 18.5],
    ],
    seasons: [0, 1, 2, 3],
    weather: ['clear', 'cloudy', 'fog', 'heat', 'snow'],
    cap: 4,
    slot: DOOR_SLOT,
    chance: 0.75,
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
      [9.5, 12.5],
      [14.5, 21],
    ],
    seasons: [0, 1, 2],
    weather: DRY,
    cap: 6,
    slot: DOOR_SLOT,
    chance: 0.3,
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
    hours: [[8, 17]],
    seasons: [0, 1, 2],
    weather: DRY,
    cap: 10,
    slot: TICKS_PER_HOUR,
    chance: 0.65,
    reach: 30,
    near: 0,
    who: (r) => (r.stage === 'adult' || r.stage === 'young') && r.jobId !== 0,
    salt: 811,
  },
  // The outdoor trades (TRADE_RULES): a hand at work out of their own workplace's door to its yard,
  // its woodpile, its bank or its stall front, and back; each trade's own seasons and weather, at
  // most its `hands` out at once.
  trade: {
    kind: 'trade',
    hours: [[8, 17]],
    seasons: [0, 1, 2, 3],
    weather: ['clear', 'cloudy', 'fog', 'heat', 'snow'],
    cap: 12,
    slot: TICKS_PER_HOUR,
    chance: 0.7,
    reach: 30,
    near: 0,
    who: (r) => r.stage !== 'child' && r.jobId !== 0,
    salt: 823,
  },
};

/** Elders and children come out a little more readily than the rest (their pick's hash shrinks by this). */
export const YOUNG_AND_OLD = 0.75;

/** At most this many hands from one farm in its field at once. */
export const FIELD_HANDS = 3;
/** At most this many places along one farm's field edge. */
const FIELD_SPOTS = 5;
/** A builders' yard's hands saw at a building site this near (tiles, across and along). */
export const SITE_REACH = 14;

/** The cap over every doing at once, growing gently with the town (a hamlet of 20 has 7, a village of 150 has 29). */
export function leisureCap(residents: number): number {
  return Math.max(4, Math.min(32, 4 + Math.floor(residents / 6)));
}

let forced: LeisureKind | null = null;
/** Debug only: the work a forced doing takes where its place offers it (a trade's work, the garden's 'water' or 'snip'). */
let forcedWork: string | null = null;

/**
 * Debug only (`__qoti.forceLeisure`, the shots): this doing at any hour, season and weather, every
 * place of it taken up (the doing's and the town's caps lifted; a workplace's hands still hold),
 * and no other; null plans as usual.
 */
export function setLeisureForce(kind: LeisureKind | null, work: string | null = null): void {
  forced = kind;
  forcedWork = work;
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
  // Forced (debug): any hour from 6 to 22, as `ruleOpen` has it.
  if (forced) return 22;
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
  /**
   * The market: a second stall to move on to halfway through, and the way there along the stalls'
   * fronts (world tiles, from this place to that one).
   */
  next?: { x: number; z: number; heading: number; path: [number, number][] };
  /** The field: the farm (building id) whose field it is; its hands come out of its door. */
  farm?: number;
  /** An outdoor trade's place: the workplace (building id) whose hands work here. */
  work?: number;
  /** An outdoor trade's place: the works done here (a plan's variant picks one). */
  works?: readonly TradeWork[];
  /**
   * The nap: the heading to lie flat along the trunk, where the whole body has room (no wall, water,
   * decor or other trunk at the head or the feet); absent, the sleeper only sits against the trunk.
   */
  flat?: number;
  /** The orchard's tree trunk or the hive a hand works at (world tiles), as the lot draws it. */
  face?: [number, number];
}

/** A sleeper lying flat reaches this far (tiles) from where they lie, to the head and to the feet. */
export const FLAT_REACH = 0.42;

/** The nap's flat heading (across the trunk's way, either side), or nothing when neither has room. */
function flatRoom(m: Mirror, x: number, z: number, heading: number): { flat?: number } {
  for (const side of [Math.PI / 2, -Math.PI / 2]) {
    const h = heading + side;
    const ux = Math.sin(h) * FLAT_REACH;
    const uz = Math.cos(h) * FLAT_REACH;
    let room = true;
    for (const k of [-1, -0.5, 0.5, 1]) {
      const px = x + ux * k;
      const pz = z + uz * k;
      if (!canStand(m, px, pz) || decorAt(m, px, pz, 0.15) || nearTrunk(m, px, pz, 0.15)) room = false;
    }
    if (room) return { flat: h };
  }
  return {};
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

/** A work spot inside a lot is walked to from an open tile beside it at most this far off (tiles). */
export const SPOT_HOP = 1.6;

/** The trees or hives a lot draws, where its hands work (kit space): the art's own work spots. */
export function workSpotsOf(b: BuildingView): readonly WorkSpot[] {
  const opts = buildingKitOptions(b);
  if (b.def === 'apiary') return apiaryWorkSpots(opts);
  const look = opts.params?.look;
  return typeof look === 'string' ? farmWorkSpots(look, opts) : [];
}

const spotAt = new Vector3();
const spotMatrix = new Matrix4();

/** A point of a building's kit (kit space) in world tiles, as the buildings layer places the kit. */
export function kitToWorld(b: BuildingView, [x, z]: readonly [number, number]): [number, number] {
  buildingMatrix(b.def, b.x, b.z, b.rot as Rot4, 0, spotMatrix);
  spotAt.set(x, 0, z).applyMatrix4(spotMatrix);
  return [spotAt.x, spotAt.z];
}

/** A figure keeps this far (tiles) from a tree's trunk (the nap and a tree's shelter excepted). */
export const TRUNK_CLEAR = 0.3;

/** Whether a tree's trunk on this tile or one beside it stands within `r` of (x, z). */
export function nearTrunk(m: Mirror, x: number, z: number, r: number): boolean {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const ax = tx + dx;
      const az = tz + dz;
      if (ax < 0 || az < 0 || ax >= MAP_SIZE || az >= MAP_SIZE || !m.tree(ax, az)) continue;
      const [cx, cz] = trunkAt(m, ax, az);
      if ((cx - x) ** 2 + (cz - z) ** 2 < r * r) return true;
    }
  return false;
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

/** A figure keeps this far (tiles) from any woodpile's middle: clear of its 0.2 by 0.18 stack. */
export const PILE_CLEAR = 0.25;

function nearPile(piles: readonly Woodpile[], x: number, z: number, r: number): boolean {
  return piles.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r);
}

/**
 * Where a chopper stands by a woodpile (render/woodpiles.ts): a little out from its face and to one
 * side, facing along the wall and a touch out, so the axe comes down clear of the logs; null when
 * the ground there is not open.
 */
export function besidePile(
  m: Mirror,
  p: Woodpile,
  side: 1 | -1,
  piles: readonly Woodpile[] = [p],
): { x: number; z: number; heading: number; tx: number; tz: number } | null {
  const ax = -p.fz * side;
  const az = p.fx * side;
  for (const out of [0.4, 0.55, 0.7]) {
    const x = p.x + p.fx * out + ax * 0.32;
    const z = p.z + p.fz * out + az * 0.32;
    if (!canStand(m, x, z) || decorAt(m, x, z, 0.2) || nearPile(piles, x, z, PILE_CLEAR)) continue;
    return {
      x,
      z,
      heading: Math.atan2(ax + p.fx * 0.45, az + p.fz * 0.45),
      tx: Math.floor(x),
      tz: Math.floor(z),
    };
  }
  return null;
}

/** Where a stacker stands at a woodpile: square in front of its face, facing it. */
export function beforePile(
  m: Mirror,
  p: Woodpile,
  piles: readonly Woodpile[] = [p],
): { x: number; z: number; heading: number; tx: number; tz: number } | null {
  for (const out of [0.3, 0.45, 0.6]) {
    const x = p.x + p.fx * out;
    const z = p.z + p.fz * out;
    if (!canStand(m, x, z) || decorAt(m, x, z, 0.15) || nearPile(piles, x, z, PILE_CLEAR)) continue;
    return { x, z, heading: Math.atan2(-p.fx, -p.fz), tx: Math.floor(x), tz: Math.floor(z) };
  }
  return null;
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
  const key = `${m.revision.value}|${m.roadVersion}|${m.hamletRevision.value}|${m.placesRevision.value}|${m.buildings.size}|${m.decor.size}|${woodpileRevision()}`;
  const hit = sitesCache.get(m);
  if (hit?.key === key) return hit;
  const byKind = new Map<LeisureKind, Site[]>();
  const add = (s: Site): void => {
    // Nobody stands in a tree's trunk, but the nap and the shelter under a tree, which lean on it.
    if (!s.what.startsWith('tree:') && nearTrunk(m, s.x, s.z, TRUNK_CLEAR)) return;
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
  const yards = buildings.filter((b) => b.def === 'builders-yard' && b.stage === 'built');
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
    const piles = woodpilesOf(b.id);
    /** The first clear stance beside any of the building's piles (either side), from `first` on. */
    const choppers = (first: 1 | -1): ReturnType<typeof besidePile>[] => {
      const out: ReturnType<typeof besidePile>[] = [];
      for (const p of piles)
        for (const side of [first, -first as 1 | -1]) {
          const at = besidePile(m, p, side, piles);
          if (at && !out.some((o) => o && Math.hypot(o.x - at.x, o.z - at.z) < CROWD)) out.push(at);
        }
      return out;
    };
    if (built && home && piles.length > 0) {
      // Firewood split by the home's own woodpile, where the dressing drew it.
      const at = choppers(hash2(b.id, 5, 613) < 0.5 ? 1 : -1)[0];
      if (at)
        add({
          kind: 'chop',
          key: b.id * 8 + 6,
          ...at,
          what: 'home',
          name: null,
          lift: 0,
          household: home.household,
        });
    }
    const trade = built ? tradeRuleOf(b) : undefined;
    if (trade) {
      const base = { kind: 'trade' as const, name: null, lift: 0, household: 0, work: b.id };
      if (b.def === 'foresters-lodge') {
        // Splitting beside the woodpiles and stacking at them, as drawn.
        choppers(1)
          .slice(0, 2)
          .forEach((at, i) => {
            if (at) add({ ...base, key: b.id * 8 + 3 + i * 1024, ...at, what: 'lodge', works: ['chop'] });
          });
        piles.slice(0, 2).forEach((p, i) => {
          const at = beforePile(m, p, piles);
          if (at) add({ ...base, key: b.id * 8 + 4 + i * 1024, ...at, what: 'lodge', works: ['stack'] });
        });
      } else if (b.def === 'builders-yard') {
        // Sawing beside the yard, side on to the wall.
        besideTiles(m, b, false)
          .slice(0, 2)
          .forEach((side, i) =>
            add({
              ...base,
              key: b.id * 8 + 3 + i * 1024,
              x: side.x + 0.5,
              z: side.z + 0.5,
              heading: Math.atan2(-side.dx, -side.dz) + Math.PI / 2,
              tx: side.x,
              tz: side.z,
              what: 'yard',
              works: ['saw'],
            }),
          );
      } else if (b.def === 'fishery') {
        // The bank by the fishery: a rod out, or the nets mended sat on the grass, facing the water.
        const [x0, z0, x1, z1] = r;
        const banks: { x: number; z: number; wx: number; wz: number; k: number }[] = [];
        for (let z = z0 - 3; z <= z1 + 3; z++)
          for (let x = x0 - 3; x <= x1 + 3; x++) {
            if (x < 1 || z < 1 || x >= S - 1 || z >= S - 1) continue;
            if (m.water(x, z) || m.occupant(x, z) || m.road(x, z)) continue;
            const w = STEPS.find(([dx, dz]) => FISHING_WATER.has(m.water(x + dx, z + dz)));
            if (!w) continue;
            banks.push({ x, z, wx: w[0], wz: w[1], k: Math.abs(x + 0.5 - mx) + Math.abs(z + 0.5 - mz) });
          }
        banks.sort((a, c) => a.k - c.k || a.x - c.x || a.z - c.z);
        let n = 0;
        for (const e of banks) {
          if (n >= 2) break;
          const sx = e.x + 0.5 + e.wx * 0.3;
          const sz = e.z + 0.5 + e.wz * 0.3;
          if (decorAt(m, sx, sz, 0.25)) continue;
          add({
            ...base,
            key: b.id * 8 + 3 + n * 1024,
            x: sx,
            z: sz,
            heading: Math.atan2(e.wx, e.wz),
            tx: e.x,
            tz: e.z,
            what: 'fishery',
            works: ['fish', 'nets'],
          });
          n++;
        }
      } else if (b.def === 'market-stall' || b.def === 'market-square') {
        // The keeper at the stall's front, by the counter, facing the street.
        const [fx, fz] = front;
        if (canStand(m, fx + 0.5, fz + 0.5)) {
          const dx = mx - (fx + 0.5);
          const dz = mz - (fz + 0.5);
          const len = Math.hypot(dx, dz) || 1;
          add({
            ...base,
            key: b.id * 8 + 3,
            x: fx + 0.5 + (dx / len) * 0.24,
            z: fz + 0.5 + (dz / len) * 0.24,
            heading: Math.atan2(-dx, -dz),
            tx: fx,
            tz: fz,
            what: 'stall',
            works: ['keep'],
          });
        }
      } else {
        // The orchard and the hives: where the lot really draws its trees and hives (the art's own
        // work spots), a picker under a tree's crown facing the trunk, a keeper beside a hive
        // facing it, walked to from the nearest open tile beside the lot.
        const beside = besideTiles(m, b, false);
        let n = 0;
        for (const spot of workSpotsOf(b)) {
          if (n >= 2) break;
          const [ax, az] = kitToWorld(b, spot.at);
          const [fx, fz] = kitToWorld(b, spot.face);
          if (m.water(Math.floor(ax), Math.floor(az))) continue;
          let way: (typeof beside)[number] | null = null;
          let wd = SPOT_HOP;
          for (const t of beside) {
            const d = Math.hypot(t.x + 0.5 - ax, t.z + 0.5 - az);
            if (d < wd) {
              wd = d;
              way = t;
            }
          }
          if (!way) continue;
          add({
            ...base,
            key: b.id * 8 + 3 + n * 1024,
            x: ax,
            z: az,
            heading: Math.atan2(fx - ax, fz - az),
            tx: way.x,
            tz: way.z,
            what: trade.works[0] === 'pick' ? 'orchard' : 'hives',
            works: trade.works,
            face: [fx, fz],
          });
          n++;
        }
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
    if (!built) {
      // A building site: the nearest builders' yard's hands saw planks beside it.
      let yard: BuildingView | null = null;
      let yd = SITE_REACH + 1;
      for (const y of yards) {
        const d = Math.abs(y.x - b.x) + Math.abs(y.z - b.z);
        if (d < yd) {
          yd = d;
          yard = y;
        }
      }
      const side = besideTiles(m, b, false)[0];
      if (side && yard)
        add({
          kind: 'trade',
          key: b.id * 8 + 0,
          x: side.x + 0.5,
          z: side.z + 0.5,
          heading: Math.atan2(-side.dx, -side.dz) + Math.PI / 2,
          tx: side.x,
          tz: side.z,
          what: 'site',
          name: content.buildingById.get(b.def)?.name ?? null,
          lift: 0,
          household: 0,
          work: yard.id,
          works: ['saw'],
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
  // The market moves on to the nearest other stall within six tiles, along the open ground in front
  // of the stalls (never through one).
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
    if (!best) continue;
    const way =
      s.tx === best.tx && s.tz === best.tz ? [] : findPath(m, [s.tx, s.tz], [best.tx, best.tz], 300);
    if (!way) continue;
    const path: [number, number][] = [[s.x, s.z], ...straighten(way).slice(1, -1), [best.x, best.z]];
    s.next = { x: best.x, z: best.z, heading: best.heading, path };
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
        const heading = Math.atan2(dx, dz);
        add({
          kind: 'nap',
          key: z * S + x,
          x: sx,
          z: sz,
          heading,
          tx: nx,
          tz: nz,
          what: `tree:${word}`,
          name,
          lift: GROUND_LIFT,
          household: 0,
          ...flatRoom(m, sx, sz, heading),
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
  if (fx === site.tx && fz === site.tz)
    return site.face
      ? [inside, [h.x, h.z], [fx + 0.5, fz + 0.5], [site.x, site.z]]
      : [inside, [h.x, h.z], [site.x, site.z]];
  const way = findPath(m, [fx, fz], [site.tx, site.tz], 1500);
  if (!way) return null;
  const tiles = straighten(way);
  // A place in its own lot (the orchard's trees, the hives) is a step in from the open tile beside it.
  if (site.face) tiles.push([site.x, site.z]);
  else tiles[tiles.length - 1] = [site.x, site.z];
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
  // Forced (debug): the whole slot, so a held tick always finds the place taken.
  const t0 = start + (forced ? 0 : Math.floor(hash2(site.key, slot, rule.salt + 1) * 0.6 * rule.slot));
  const h0 = hourOfTick(t0);
  const season = m.clock.value.season;
  const weather = (m.weather.value?.today ?? 'clear') as WeatherKind;
  if (!ruleOpen(rule, h0, season, weather)) return null;
  const end = hoursEnd(rule, h0);
  const len = forced ? rule.slot : Math.floor((0.5 + hash2(site.key, slot, rule.salt + 2) * 0.3) * rule.slot);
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
      if (r.stage === 'elder' || r.stage === 'child') k *= YOUNG_AND_OLD;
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
    const snip = forced && forcedWork ? forcedWork === 'snip' : hash2(c.r.id, slot, 467) >= 0.55;
    const variant = rule.kind === 'garden' ? (snip ? 1 : 0) : 0;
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
 * Which of a workplace's hands at work goes out to one of its places in a slot (a farm's field, an
 * outdoor trade's yard, woodpile, bank or stall front), what they do there and the way there; null
 * when nobody does. Pure and cached, as `pickFromHomes`.
 */
function pickWorkHand(m: Mirror, rule: LeisureRule, site: Site, slot: number): Pick | null {
  if (hash2(site.key, slot, rule.salt) >= (forced ? 1 : rule.chance)) return null;
  const place = site.farm ?? site.work;
  const farm = place ? m.buildings.get(place) : undefined;
  const door = farm ? buildingDoor(farm) : null;
  if (!farm || !door) return null;
  const start = slot * rule.slot;
  // Starting anywhere in the slot (the window may run into the next), so hands come and go at
  // their own times rather than all on the hour.
  const t0 = start + (forced ? 0 : Math.floor(hash2(site.key, slot, rule.salt + 1) * 0.9 * rule.slot));
  const h0 = hourOfTick(t0);
  const season = m.clock.value.season;
  const weather = (m.weather.value?.today ?? 'clear') as WeatherKind;
  if (!ruleOpen(rule, h0, season, weather)) return null;
  const roll = hash2(site.key, slot, rule.salt + 4);
  let variant: number;
  if (rule.kind === 'trade') {
    // The trade's own seasons and weather, then one of the place's works.
    const t = tradeRuleOf(farm);
    const works = site.works ?? t?.works ?? [];
    if (!t || works.length === 0) return null;
    if (!forced && (!t.seasons.includes(season) || !t.weather.includes(weather))) return null;
    const want = forced && works.includes(forcedWork as TradeWork) ? (forcedWork as TradeWork) : null;
    if (forced && forcedWork && !want) return null;
    variant = TRADE_ORDER.indexOf(want ?? works[Math.floor(roll * works.length)]!);
  } else {
    const work = fieldWorkKind(farm.def, season, roll);
    if (!work) return null;
    variant = FIELD_ORDER.indexOf(work);
  }
  const end = hoursEnd(rule, h0);
  const len = forced
    ? rule.slot
    : Math.floor((0.55 + hash2(site.key, slot, rule.salt + 2) * 0.25) * rule.slot);
  const t1 = Math.min(t0 + len, t0 + Math.round((end - h0) * TICKS_PER_HOUR));
  if (t1 - t0 < rule.slot * 0.25) return null;
  const h1 = hourOfTick(t1 - 1);
  // At work all through the window by the sim's day table (so indoors at the workplace).
  const cands: { r: ResidentView; k: number }[] = [];
  for (const r of m.residents.values()) {
    if (r.jobId !== farm.id || r.stage === 'child' || !rule.who(r, h0)) continue;
    if (homeFree(r, h0) || homeFree(r, h1) || h0 < 8 || h1 >= 17) continue;
    cands.push({ r, k: hash2(r.id, slot * 31 + (site.key % 100003), rule.salt + 3) });
  }
  cands.sort((a, b) => a.k - b.k || a.r.id - b.r.id);
  const c = cands[0];
  if (!c) return null;
  const path = walkFromDoor(m, door, site);
  if (!path || pathLength(path) > rule.reach * 1.5 + 1) return null;
  return { id: c.r.id, other: 0, path, t0, t1, variant, household: 0 };
}

/** At most this many of a workplace's hands at its places at once (a field's FIELD_HANDS, a trade's own). */
export function workHands(m: Mirror, site: Site): number {
  if (site.farm) return FIELD_HANDS;
  const b = site.work ? m.buildings.get(site.work) : undefined;
  return (b ? tradeRuleOf(b)?.hands : undefined) ?? 0;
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
  // Forced (debug, the shots): every place taken up, so only a workplace's hands hold it back.
  const cap = forced ? Infinity : leisureCap(m.residents.size);
  const taken = (id: number): boolean => busy.has(id) || out.has(id);
  // Two figures never stand on one spot (an awning and the eaves beside it, two doings by one door).
  const crowded = (x: number, z: number): boolean => {
    for (const p of out.values()) if ((p.site.x - x) ** 2 + (p.site.z - z) ** 2 < CROWD * CROWD) return true;
    return false;
  };
  // A workplace's hands out at once, over its field and its trade's places together.
  const hands = new Map<number, number>();
  for (const kind of LEISURE_KINDS) {
    const rule = LEISURE_RULES[kind];
    if (!ruleOpen(rule, hour, season, weather)) continue;
    const list = sites.byKind.get(kind) ?? [];
    let n = forced ? -Infinity : 0;
    const slot = Math.floor(tick / rule.slot);
    // From home (a hand at work: from the workplace): a pick a place and a slot, held through its window.
    if (rule.reach > 0)
      for (const site of list) {
        if (n >= rule.cap || out.size >= cap) break;
        const place = site.farm ?? site.work;
        // A farm's field takes FIELD_HANDS; a trade's places its own `hands`.
        if (place && (hands.get(place) ?? 0) >= workHands(m, site)) continue;
        // A window may run on past its slot's end, so the slot before is asked first.
        let p: Pick | null = null;
        for (const s of [slot - 1, slot]) {
          const pk = `${kind}:${site.key}:${s}`;
          let q = picks.get(pk);
          if (q === undefined)
            picks.set(pk, (q = place ? pickWorkHand(m, rule, site, s) : pickFromHomes(m, rule, site, s)));
          if (q && tick >= q.t0 && tick < q.t1) {
            p = q;
            break;
          }
        }
        if (!p) continue;
        if (taken(p.id) || rows.has(p.id) || crowded(site.x, site.z)) continue;
        if (place) hands.set(place, (hands.get(place) ?? 0) + 1);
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
export function pathWalkable(m: Mirror, path: readonly [number, number][], site?: Site): boolean {
  // The first point is just inside a door (the wall hides it) for a walk from home; a place in its
  // own lot (the orchard's trees, the hives) is the one step in from the open tile beside it.
  const end = site?.face ? path.length - 1 : path.length;
  return path.slice(2, end).every(([x, z]) => walkable(m, x, z));
}
