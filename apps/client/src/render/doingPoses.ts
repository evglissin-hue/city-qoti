// A living village (docs/spec/17-presentation.md, A living village): folk doing small things by
// the hour that you see rather than read. A pose provider (render/poses.ts, priority 20, below the
// festival and the moments):
//
// - On the doorstep, residents the sim has indoors whose day allows it step out of their own door
//   (`extras`) to sweep the step, peg out a sheet on a fine morning, water the pots, or smoke a pipe
//   at dusk; two neighbors now and then meet halfway between their doors for a chat. They walk out
//   and back in again, so nobody pops into place.
// - Outdoors already, children idle at play take up a game you can recognize: tag, a ball passed
//   round, a skipping rope (turned by two, or a solo skip), hopscotch on a chalked grid, and in winter
//   a snowball fight or a snowman built up over the half hour.
//
// Who does what comes from the shared Mirror alone (household and resident ids, the sim's tick, its
// season and weather) through seeded hashes, so both players see the same doings; the local clock
// only drives the motion (a step, a throw, the rope's turn). Free props (a ball in flight, the rope,
// the chalk, the snowman) come out of `doingFreeProps` for the agents layer to draw.
import { MOTION, type PropKind } from '@qoti/art';
import { content } from '@qoti/content';
import {
  AGENT_STRIDE,
  AgentAnim,
  AgentFlags,
  entranceTiles,
  facing,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type ResidentView,
  type Rot4,
  type WeatherKind,
} from '@qoti/sim';
import { spotRange, streetShare, wetDamp } from '../audio/street';
import type { Mirror } from '../state/mirror';
import { newSay, sayAt } from './chat';
import { hash2 } from './coords';
import { kiteFlyer, KITES_PER_GROUP, kiteWeather } from './kites';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from './soundSpots';
import type { ExtraFigure, PoseFrame, PoseProvider, StagedPose } from './poses';

/** Doings by the hour come after the festival (0) and the moments (10). */
export const DOINGS_PRIORITY = 20;
/** A doorstep doing's slot of sim time (45 minutes): who is out is decided once a slot. */
export const DOOR_SLOT = Math.round(TICKS_PER_HOUR * 0.75);
/** A children's game keeps its kind for half an hour of sim time. */
export const GAME_SLOT = Math.round(TICKS_PER_HOUR * 0.5);
/** Children younger than this many days are babies (as the agents layer's sling). */
const BABY_DAYS = 24;
/** Walking pace stepping out of a door and back in (tiles a second, local). */
const STEP_PACE = 0.55;
/** How far inside the door a figure starts and ends (tiles), hidden by the wall. */
const INSIDE = 0.22;
/** Children idle closer than this (tiles) play together. */
const GAME_NEAR = 1.8;
/** The figure's walk cycle (tiles, as the agents layer's STRIDE). */
const STRIDE = 0.36;
/** Neighbors' doors closer than this (tiles) may chat between them. */
const CHAT_REACH = 4.2;

export type DoorDoing = 'sweep' | 'laundry' | 'tend' | 'pipe' | 'chat';
export type GameKind = 'tag' | 'ball' | 'rope' | 'skip' | 'hopscotch' | 'snowballs' | 'snowman' | 'kite';

/** A home's door, in world tiles: where its folk step out, and the way it faces. */
export interface HomeDoor {
  household: number;
  building: number;
  /** The middle of the doorway on the house's front edge. */
  x: number;
  z: number;
  /** The way out (a unit vector along x and z). */
  fx: number;
  fz: number;
}

/** One resident out on their doorstep this slot. */
export interface DoorPlan {
  id: number;
  home: HomeDoor;
  doing: DoorDoing;
  /** Where they stand and which way they face. */
  x: number;
  z: number;
  heading: number;
  /** Their neighbor in a chat (0 otherwise). */
  other: number;
}

/** One child at play this frame. */
export interface GamePlan {
  id: number;
  game: GameKind;
  /** The group's middle, its axis (radians), its size, this child's place in it and the group's key. */
  cx: number;
  cz: number;
  axis: number;
  n: number;
  index: number;
  key: number;
  /** The snowman's growth, 0 to 1 over its half hour (shared time). */
  grow: number;
}

/** A free prop in the world: what, where (y above the ground at x, z), turned and scaled. */
export interface FreeProp {
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** A turn about the prop's own x axis (the rope's swing). */
  roll: number;
  sx: number;
  sy: number;
  sz: number;
}

// ------------------------------------------------------------------------- time from the Mirror

let debugHour: number | null = null;
let gameForce: (GameKind | 'none')[] | null = null;

/** Debug only (the doings showcase): the groups' games in turn instead of by their seeds (null: seeded). */
export function setGameForce(games: (GameKind | 'none')[] | null): void {
  gameForce = games;
}

/** Debug only (`__qoti.setHour`): the doings follow this hour instead of the sim's (null follows it). */
export function setDoingsHour(hour: number | null): void {
  debugHour = hour;
}

/** The sim's hour of the day (0 to 24, fractional) at a tick. */
export function hourOfTick(tick: number): number {
  const t = (((tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) + TICKS_PER_DAY) % TICKS_PER_DAY;
  return t / TICKS_PER_HOUR;
}

/** The tick the doings read: the sim's, or the debug hour's on the sim's day. */
export function doingsTick(mirror: Mirror): number {
  const tick = mirror.tick.value;
  if (debugHour === null) return tick;
  const day = Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  return day * TICKS_PER_DAY + Math.round((debugHour - START_HOUR) * TICKS_PER_HOUR);
}

function wet(w: WeatherKind | undefined): boolean {
  return w === 'rain' || w === 'storm';
}

// ------------------------------------------------------------------------------------- the homes

const homesCache = new WeakMap<Mirror, { rev: number; size: number; homes: HomeDoor[] }>();

/** Every household's home door (households in id order), cached until the hamlet or buildings change. */
export function homeDoors(mirror: Mirror): HomeDoor[] {
  const rev = mirror.hamletRevision.value;
  const hit = homesCache.get(mirror);
  if (hit && hit.rev === rev && hit.size === mirror.buildings.size) return hit.homes;
  const homes: HomeDoor[] = [];
  const ids = [...mirror.households.keys()].sort((a, b) => a - b);
  for (const hid of ids) {
    const h = mirror.households.get(hid)!;
    const b = mirror.buildings.get(h.homeId);
    if (!b || b.stage !== 'built') continue;
    const def = content.buildingById.get(b.def);
    if (!def) continue;
    const rot = b.rot as Rot4;
    const [ex, ez] = entranceTiles(def, b.x, b.z, rot).entrance;
    const [fx, fz] = facing(rot);
    homes.push({ household: hid, building: b.id, x: ex + 0.5 + fx * 0.5, z: ez + 0.5 + fz * 0.5, fx, fz });
  }
  homesCache.set(mirror, { rev, size: mirror.buildings.size, homes });
  return homes;
}

/** Whether a figure may stand at (x, z): open ground, not inside a building or in the water. */
export function standable(mirror: Mirror, x: number, z: number): boolean {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  return mirror.occupant(tx, tz) === 0 && mirror.water(tx, tz) === 0;
}

function isBaby(r: ResidentView, today: number): boolean {
  return r.stage === 'child' && r.bornDay !== undefined && today - r.bornDay < BABY_DAYS;
}

/** Whether a resident's day has them at home and free at this hour (the sim's day table, roughly). */
export function homeFree(r: ResidentView, hour: number): boolean {
  if (r.stage === 'child') return false;
  if (hour >= 6 && hour < 7.6) return true;
  if (hour >= 7.6 && hour < 17) return r.stage === 'elder' || r.jobId === 0;
  return hour >= 17 && hour < 22;
}

/** The chance a home has someone on the step in a slot, by the hour and the weather. */
export function doorChance(hour: number, weather: WeatherKind | undefined): number {
  let p =
    hour < 6
      ? 0
      : hour < 7.6
        ? 0.26
        : hour < 12
          ? 0.14
          : hour < 17
            ? 0.09
            : hour < 20
              ? 0.2
              : hour < 22
                ? 0.12
                : 0;
  if (wet(weather)) p = 0;
  else if (weather === 'snow') p *= 0.7;
  else if (weather === 'fog') p *= 0.6;
  else if ((weather === 'clear' || weather === 'heat') && hour >= 17 && hour < 21) p *= 1.3;
  return p;
}

/** The chance two neighbors meet for a chat in a slot. */
export function chatChance(hour: number, weather: WeatherKind | undefined): number {
  if (wet(weather) || hour < 7 || hour >= 21.5) return 0;
  const p = hour >= 17 ? 0.12 : 0.05;
  return weather === 'clear' || weather === 'heat' ? p * 1.5 : weather === 'snow' ? p * 0.5 : p;
}

/** A doing for one resident on the step, weighed by the hour, the season and the weather. */
export function pickDoing(
  r: ResidentView,
  hour: number,
  season: number,
  weather: WeatherKind | undefined,
  roll: number,
): DoorDoing {
  const winter = season === 3 || weather === 'snow';
  const fine = weather === 'clear' || weather === 'heat' || weather === 'cloudy';
  const w: [DoorDoing, number][] = [
    ['sweep', hour < 20 ? (winter ? 6 : 3) : 0],
    ['laundry', hour >= 6.5 && hour < 12 && fine && season !== 3 ? 5 : 0],
    ['tend', ((hour >= 6 && hour < 11) || (hour >= 16.5 && hour < 20)) && !winter ? 3 : 0],
    ['pipe', (hour >= 17 || hour < 7.6) && r.stage !== 'young' ? (hour >= 20 ? 8 : 3) : 0],
  ];
  let total = 0;
  for (const [, v] of w) total += v;
  if (total <= 0) return 'pipe';
  let k = roll * total;
  for (const [d, v] of w) {
    if (k < v) return d;
    k -= v;
  }
  return 'sweep';
}

/** Neighboring homes that may chat: each home in at most one pair, nearest first, in id order. */
export function chatPairs(homes: readonly HomeDoor[]): [number, number][] {
  const pairs: [number, number][] = [];
  const used = new Set<number>();
  for (let i = 0; i < homes.length; i++) {
    if (used.has(i)) continue;
    const a = homes[i]!;
    let best = -1;
    let bd = CHAT_REACH * CHAT_REACH;
    for (let j = i + 1; j < homes.length; j++) {
      if (used.has(j)) continue;
      const b = homes[j]!;
      const d = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
      if (d >= 1 && d < bd) {
        bd = d;
        best = j;
      }
    }
    if (best >= 0) {
      used.add(i);
      used.add(best);
      pairs.push([i, best]);
    }
  }
  return pairs;
}

const pairsCache = new WeakMap<HomeDoor[], [number, number][]>();

/** The window of a slot (as fractions of it) in which a household's doing runs. */
function window(key: number, slot: number): [number, number] {
  const start = hash2(key, slot, 73) * 0.25;
  return [start, start + 0.5 + hash2(key, slot, 79) * 0.25];
}

/** Who of a household steps out this slot (sorted ids, stable), or 0. */
function memberOut(mirror: Mirror, household: number, slot: number, hour: number, today: number): number {
  const members = mirror.households.get(household)?.members ?? [];
  const free: number[] = [];
  for (const id of members) {
    const r = mirror.residents.get(id);
    if (r && !isBaby(r, today) && homeFree(r, hour)) free.push(id);
  }
  if (free.length === 0) return 0;
  free.sort((a, b) => a - b);
  return free[Math.floor(hash2(household, slot, 83) * free.length)]!;
}

/**
 * The doorstep doings at a tick (the same Mirror and tick give the same plans): who of each home is
 * out on the step this slot, doing what, standing where. Residents in `outdoors` (out in the sim's
 * own frame) are left to the sim.
 */
export function planDoorsteps(
  mirror: Mirror,
  tick: number,
  outdoors: ReadonlySet<number>,
  out: Map<number, DoorPlan>,
): void {
  out.clear();
  const hour = hourOfTick(tick);
  const weather = mirror.weather.value?.today;
  const pBase = doorChance(hour, weather);
  if (pBase <= 0) return;
  const season = mirror.clock.value.season;
  const today = Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  const slot = Math.floor(tick / DOOR_SLOT);
  const u = (tick - slot * DOOR_SLOT) / DOOR_SLOT;
  const homes = homeDoors(mirror);
  let pairs = pairsCache.get(homes);
  if (!pairs) pairsCache.set(homes, (pairs = chatPairs(homes)));
  const busy = new Set<number>();
  // Chats first: two neighbors halfway between their doors, facing each other.
  const pc = chatChance(hour, weather);
  for (const [i, j] of pairs) {
    const a = homes[i]!;
    const b = homes[j]!;
    const key = a.household * 7919 + b.household;
    if (hash2(key, slot, 89) >= pc) continue;
    const [w0, w1] = window(key, slot);
    if (u < w0 || u >= w1) continue;
    const ia = memberOut(mirror, a.household, slot, hour, today);
    const ib = memberOut(mirror, b.household, slot, hour, today);
    if (!ia || !ib || outdoors.has(ia) || outdoors.has(ib)) continue;
    const ax = a.x + a.fx * 0.45;
    const az = a.z + a.fz * 0.45;
    const bx = b.x + b.fx * 0.45;
    const bz = b.z + b.fz * 0.45;
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const d = Math.hypot(bx - ax, bz - az) || 1;
    const dx = (bx - ax) / d;
    const dz = (bz - az) / d;
    const pa: [number, number] = [mx - dx * 0.2, mz - dz * 0.2];
    const pb: [number, number] = [mx + dx * 0.2, mz + dz * 0.2];
    if (!standable(mirror, pa[0], pa[1]) || !standable(mirror, pb[0], pb[1])) continue;
    out.set(ia, {
      id: ia,
      home: a,
      doing: 'chat',
      x: pa[0],
      z: pa[1],
      heading: Math.atan2(dx, dz),
      other: ib,
    });
    out.set(ib, {
      id: ib,
      home: b,
      doing: 'chat',
      x: pb[0],
      z: pb[1],
      heading: Math.atan2(-dx, -dz),
      other: ia,
    });
    busy.add(a.household).add(b.household);
  }
  for (const h of homes) {
    if (busy.has(h.household)) continue;
    if (hash2(h.household, slot, 71) >= pBase) continue;
    const [w0, w1] = window(h.household, slot);
    if (u < w0 || u >= w1) continue;
    const id = memberOut(mirror, h.household, slot, hour, today);
    if (!id || outdoors.has(id)) continue;
    const r = mirror.residents.get(id)!;
    const doing = pickDoing(r, hour, season, weather, hash2(h.household, slot, 97));
    // Along the front: lx, lz is the house's side; side picks left or right of the door.
    const lx = -h.fz;
    const lz = h.fx;
    const side = hash2(h.household, slot, 101) < 0.5 ? -1 : 1;
    const out0 = h.x + h.fx * 0.38;
    const out1 = h.z + h.fz * 0.38;
    let x = out0;
    let z = out1;
    let heading = Math.atan2(h.fx, h.fz);
    if (doing === 'sweep') {
      x += lx * side * 0.12;
      z += lz * side * 0.12;
      heading = Math.atan2(lx * side, lz * side) + 0.5 * side;
    } else if (doing === 'laundry') {
      x = h.x + h.fx * 0.62 + lx * side * 0.5;
      z = h.z + h.fz * 0.62 + lz * side * 0.5;
      heading = Math.atan2(lx * side, lz * side);
    } else if (doing === 'tend') {
      x = h.x + h.fx * 0.3 + lx * side * 0.42;
      z = h.z + h.fz * 0.3 + lz * side * 0.42;
      heading = Math.atan2(-h.fx, -h.fz);
    } else {
      x += lx * side * 0.2;
      z += lz * side * 0.2;
      heading += side * 0.35;
    }
    if (!standable(mirror, x, z)) {
      // Too tight beside the door: right in front of it instead.
      x = out0;
      z = out1;
      if (!standable(mirror, x, z)) continue;
    }
    out.set(id, { id, home: h, doing, x, z, heading, other: 0 });
  }
}

/**
 * The households that may send someone onto the step at some point in a door slot (the
 * slot's chance taken at its start and its end, chats included), so the things people do further
 * from home (render/leisure.ts) leave them be and nobody is wanted in two places.
 */
export function doorstepHouseholds(mirror: Mirror, slot: number): Set<number> {
  const out = new Set<number>();
  const weather = mirror.weather.value?.today;
  const h0 = hourOfTick(slot * DOOR_SLOT);
  const h1 = hourOfTick(slot * DOOR_SLOT + DOOR_SLOT - 1);
  const p = Math.max(doorChance(h0, weather), doorChance(h1, weather));
  const pc = Math.max(chatChance(h0, weather), chatChance(h1, weather));
  if (p <= 0 && pc <= 0) return out;
  const homes = homeDoors(mirror);
  for (const h of homes) if (hash2(h.household, slot, 71) < p) out.add(h.household);
  let pairs = pairsCache.get(homes);
  if (!pairs) pairsCache.set(homes, (pairs = chatPairs(homes)));
  for (const [i, j] of pairs) {
    const a = homes[i]!.household;
    const b = homes[j]!.household;
    if (hash2(a * 7919 + b, slot, 89) < pc) out.add(a).add(b);
  }
  return out;
}

// ------------------------------------------------------------------------------- children's games

interface ChildRow {
  id: number;
  x: number;
  z: number;
}

/**
 * The children's games this frame: children idle in the sim's frame (not babies) within GAME_NEAR
 * of each other play together, a game per group from its key (its smallest id) and the half hour.
 */
export function planGames(
  mirror: Mirror,
  frame: Float32Array,
  tick: number,
  out: Map<number, GamePlan>,
): void {
  out.clear();
  const today = Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  const kids: ChildRow[] = [];
  for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) {
    // (A child at a festival has the festival to play at: no chalk and no kites in the middle of the dance.)
    const flags = frame[o + 7] ?? 0;
    if (frame[o + 5] !== AgentAnim.idle || !(flags & AgentFlags.child) || flags & AgentFlags.festival)
      continue;
    const id = frame[o]!;
    const r = mirror.residents.get(id);
    if (!r || isBaby(r, today)) continue;
    kids.push({ id, x: frame[o + 1]!, z: frame[o + 2]! });
  }
  if (kids.length === 0) return;
  kids.sort((a, b) => a.id - b.id);
  const season = mirror.clock.value.season;
  const weather = mirror.weather.value?.today;
  const winter = season === 3 || weather === 'snow';
  const slot = Math.floor(tick / GAME_SLOT);
  const grow = (tick - slot * GAME_SLOT) / GAME_SLOT;
  const kites = kiteWeather(tick, weather);
  const taken = new Set<number>();
  let groupIndex = 0;
  for (let i = 0; i < kids.length; i++) {
    if (taken.has(i)) continue;
    const group = [kids[i]!];
    taken.add(i);
    for (let j = i + 1; j < kids.length && group.length < 6; j++) {
      if (taken.has(j)) continue;
      const k = kids[j]!;
      if (group.some((g) => (g.x - k.x) ** 2 + (g.z - k.z) ** 2 < GAME_NEAR * GAME_NEAR)) {
        group.push(k);
        taken.add(j);
      }
    }
    const key = group[0]!.id;
    const n = group.length;
    const roll = hash2(key, slot, 107);
    let game: GameKind;
    const forced = gameForce ? gameForce[groupIndex++ % gameForce.length] : undefined;
    if (forced === 'none') continue;
    if (forced) game = forced;
    else if (winter) game = n >= 2 && roll < 0.6 ? 'snowballs' : 'snowman';
    else if (kites && hash2(key, slot, 127) < 0.7)
      game = 'kite'; // P7E (render/kites.ts)
    else if (n === 1) {
      // A child on their own skips or plays hopscotch, or just stands about (half the time).
      if (roll < 0.5) continue;
      game = roll < 0.75 ? 'skip' : 'hopscotch';
    } else if (n === 2) game = roll < 0.45 ? 'ball' : roll < 0.75 ? 'tag' : 'hopscotch';
    else game = roll < 0.35 ? 'tag' : roll < 0.7 ? 'rope' : 'ball';
    let cx = 0;
    let cz = 0;
    for (const g of group) {
      cx += g.x;
      cz += g.z;
    }
    cx /= n;
    cz /= n;
    const axis = hash2(key, slot, 109) * Math.PI * 2;
    // The game needs open ground around its middle: a ring of points out to its reach.
    const reach = game === 'tag' ? 0.75 : game === 'hopscotch' ? 0.9 : 0.6;
    let open = standable(mirror, cx, cz);
    for (let a = 0; a < 8 && open; a++) {
      const t = (a / 8) * Math.PI * 2;
      open = standable(mirror, cx + Math.sin(t) * reach, cz + Math.cos(t) * reach);
    }
    if (!open) continue;
    group.forEach((g, index) => out.set(g.id, { id: g.id, game, cx, cz, axis, n, index, key, grow }));
  }
}

// ----------------------------------------------------------------------------------- the provider

/** Local state of a figure stepping out of a door and back in (the local clock, for motion only). */
interface Outing {
  plan: DoorPlan;
  /** When it came out (local seconds), and when it turned back in (or -1). */
  since: number;
  back: number;
}

const doors = new Map<number, DoorPlan>();
const games = new Map<number, GamePlan>();
const outings = new Map<number, Outing>();
const freeProps: FreeProp[] = [];
/** Snowmen built today, by their group's key, so one stays when the children go (local memory). */
const snowmen = new Map<number, { x: number; z: number; heading: number; k: number; day: number }>();
let planTick = -1;
let planSim: Float32Array | null = null;
let lastNow = 0;

// ------------------------------------------------------------------------- sound

/** Each game's sound (docs/build/cycle-p7a-world-sounds.md): one loop per group of children. */
export const GAME_SOUNDS: Record<GameKind, string> = {
  tag: 'children-tag',
  ball: 'children-ball',
  rope: 'children-rope',
  skip: 'children-rope',
  hopscotch: 'children-hopscotch',
  snowballs: 'children-snow',
  snowman: 'children-snow',
  // P7E's kites are a running game; they borrow tag's loop until they have their own.
  kite: 'children-tag',
};

/** Seconds a door's latch is heard about after someone steps out (or turns back in). */
export const LATCH_WINDOW = 2;

/**
 * The doings' sound spots: one loop per group of children at play, at the group's middle and
 * heard from about 15 tiles; a broom on the step (a loop), a rug beaten or washing wrung and a
 * watering can now and then while they are drawn; a quiet murmur between two neighbors chatting;
 * and, at street level only, a door's latch as someone steps out or goes back in. The pipe is silent.
 */
export function doingSoundSpots(
  doorPlans: Iterable<DoorPlan>,
  groups: Iterable<GamePlan>,
  outs: Iterable<{ plan: DoorPlan; since: number; back: number }>,
  now: number,
  damp: number,
  q: SpotQuery,
): SoundSpot[] {
  const out: SoundSpot[] = [];
  const seen = new Set<number>();
  for (const g of groups) {
    if (seen.has(g.key)) continue;
    seen.add(g.key);
    out.push({
      key: `doings:game:${g.key}`,
      sound: GAME_SOUNDS[g.game],
      x: g.cx,
      z: g.cz,
      play: 'loop',
      gain: (g.game === 'snowman' ? 0.3 : 0.45) * damp,
      range: spotRange(15, q.distance),
      priority: 2,
    });
  }
  const chats = new Set<number>();
  for (const d of doorPlans) {
    const at = { x: d.x, z: d.z };
    if (d.doing === 'sweep')
      out.push({
        key: `doings:sweep:${d.id}`,
        sound: 'broom-sweep',
        ...at,
        play: 'loop',
        gain: 0.3 * damp,
        range: spotRange(8, q.distance),
      });
    else if (d.doing === 'laundry') {
      const rug = hash2(d.id, 3, 41) < 0.5;
      out.push({
        key: `doings:laundry:${d.id}`,
        sound: rug ? 'rug-beat' : 'washing-wring',
        ...at,
        play: 'every',
        every: [8, 20],
        gain: (rug ? 0.4 : 0.35) * damp,
        range: spotRange(rug ? 12 : 8, q.distance),
      });
    } else if (d.doing === 'tend')
      out.push({
        key: `doings:tend:${d.id}`,
        sound: 'watering-can',
        ...at,
        play: 'every',
        every: [10, 25],
        gain: 0.3 * damp,
        range: spotRange(8, q.distance),
      });
    else if (d.doing === 'chat' && d.other) {
      const a = Math.min(d.id, d.other);
      if (chats.has(a)) continue;
      chats.add(a);
      out.push({
        key: `doings:chat:${a}`,
        sound: 'neighbors-chat',
        ...at,
        play: 'loop',
        gain: 0.35 * damp,
        range: spotRange(6, q.distance),
      });
    }
  }
  if (streetShare(q.distance) > 0) {
    const latched = new Set<number>();
    for (const o of outs) {
      const stepping = now - o.since < LATCH_WINDOW || (o.back >= 0 && now - o.back < LATCH_WINDOW);
      if (!stepping || latched.has(o.plan.home.building)) continue;
      latched.add(o.plan.home.building);
      out.push({
        key: `doings:door:${o.plan.home.building}`,
        sound: 'door-latch',
        x: o.plan.home.x,
        z: o.plan.home.z,
        play: 'once',
        every: [20, 40],
        gain: 0.4 * damp,
        range: spotRange(6, q.distance),
      });
    }
  }
  return out;
}

let offSpots: (() => void) | null = null;
let spotMirror: Mirror | null = null;

/** Publishes the doings' sound spots (once, on the first frame that has a mirror). */
function publishSpots(mirror: Mirror): void {
  spotMirror = mirror;
  if (offSpots) return;
  offSpots = registerSoundSpots('doings', (q) =>
    spotMirror
      ? doingSoundSpots(
          doors.values(),
          games.values(),
          outings.values(),
          lastNow,
          wetDamp(spotMirror.weather.value?.today),
          q,
        )
      : [],
  );
}

/** The free props this frame (a ball in flight, a rope, the chalk, a snowman), for the agents layer. */
export function doingFreeProps(): readonly FreeProp[] {
  return freeProps;
}

/** Forget every outing and plan (tests, and a new valley). */
export function resetDoings(): void {
  doors.clear();
  games.clear();
  outings.clear();
  freeProps.length = 0;
  snowmen.clear();
  planTick = -1;
  planSim = null;
  offSpots?.();
  offSpots = null;
  spotMirror = null;
}

function inside(h: HomeDoor): [number, number] {
  return [h.x - h.fx * INSIDE, h.z - h.fz * INSIDE];
}

/** Cumulative distance along sin(x) from 0 (always increasing): the legs' phase in a back-and-forth run. */
export function sinTravel(x: number): number {
  const k = Math.floor(x / (Math.PI * 2));
  const r = x - k * Math.PI * 2;
  const s = Math.sin(r);
  const v = r < Math.PI / 2 ? s : r < (Math.PI * 3) / 2 ? 2 - s : 4 + s;
  return 4 * k + v;
}

function pose(
  x: number,
  z: number,
  heading: number,
  motion: number,
  phase: number,
  extra?: Partial<StagedPose>,
): StagedPose {
  return { x, z, heading, motion, phase, ...extra };
}

/** The pose of a doorstep figure: walking out, at its doing, walking back in. */
function doorPose(o: Outing, now: number): StagedPose {
  const pl = o.plan;
  const [ix, iz] = inside(pl.home);
  const d = Math.hypot(pl.x - ix, pl.z - iz) || 0.001;
  const walkT = d / STEP_PACE;
  const out = Math.min(1, (now - o.since) / walkT);
  const back = o.back < 0 ? 0 : Math.min(1, (now - o.back) / walkT);
  if (out < 1 || back > 0) {
    // On the way: out from the door, or back to it.
    const u = back > 0 ? 1 - back : out;
    const toward = back > 0 ? Math.atan2(ix - pl.x, iz - pl.z) : Math.atan2(pl.x - ix, pl.z - iz);
    const walked = back > 0 ? d + back * d : out * d;
    return pose(
      ix + (pl.x - ix) * u,
      iz + (pl.z - iz) * u,
      toward,
      AgentAnim.walk,
      (walked / STRIDE) * Math.PI * 2,
    );
  }
  const t = now - o.since - walkT;
  switch (pl.doing) {
    case 'sweep':
      return pose(pl.x, pl.z, pl.heading + Math.sin(t * 0.4) * 0.5, AgentAnim.work, 0, {
        kind: 3,
        prop: 'broom',
      });
    case 'laundry':
      return pose(pl.x, pl.z, pl.heading, MOTION.reach, 0, { prop: 'laundry' });
    case 'tend':
      return pose(pl.x, pl.z, pl.heading + Math.sin(t * 0.3) * 0.3, AgentAnim.work, 0, {
        kind: 1,
        prop: 'can',
      });
    case 'pipe':
      return pose(pl.x, pl.z, pl.heading + Math.sin(t * 0.13) * 0.25, MOTION.puff, 0, { prop: 'pipe' });
    default: {
      // A chat: they take turns, one with the word and what goes with it in the hands, the other listening (chat.ts).
      sayAt(pl.id, pl.other, now, 0, SAY);
      return SAY.speaks
        ? pose(pl.x, pl.z, pl.heading, MOTION.talk, 0, { kind: SAY.gesture, through: SAY.u })
        : pose(pl.x, pl.z, pl.heading, AgentAnim.idle, 0, { through: SAY.heed });
    }
  }
}
const SAY = newSay();

/** The ring's places for a group game: around the middle, facing in. */
function ring(g: GamePlan, r: number, i = g.index, n = g.n): [number, number, number] {
  const a = g.axis + (i / n) * Math.PI * 2;
  const x = g.cx + Math.sin(a) * r;
  const z = g.cz + Math.cos(a) * r;
  return [x, z, Math.atan2(g.cx - x, g.cz - z)];
}

/** Where along a group's axis (tiles) a point is, as world x and z. */
function along(g: GamePlan, a: number, b = 0): [number, number] {
  const ux = Math.sin(g.axis);
  const uz = Math.cos(g.axis);
  return [g.cx + ux * a - uz * b, g.cz + uz * a + ux * b];
}

const HAND_UP = 0.36;
const CHEST = 0.24;

function pushFree(
  kind: PropKind,
  x: number,
  y: number,
  z: number,
  heading = 0,
  roll = 0,
  sx = 1,
  sy = sx,
  sz = sx,
): void {
  freeProps.push({ kind, x, y, z, heading, roll, sx, sy, sz });
}

/** The free props of each group's game this frame (once per group, by its first member). */
function gameProps(now: number, today: number, snowLies: boolean): void {
  const building = new Set<number>();
  for (const g of games.values()) if (g.game === 'snowman') building.add(g.key);
  for (const g of games.values()) {
    if (g.index !== 0) continue;
    const seedT = now + hash2(g.key, 3, 113) * 20;
    if (g.game === 'ball' && g.n >= 2) {
      const n = Math.min(g.n, 4);
      const pass = 1.8;
      const k = Math.floor(seedT / pass);
      const u = seedT / pass - k;
      const a = ring(g, n === 2 ? 0.48 : 0.5, k % n, n);
      const b = ring(g, n === 2 ? 0.48 : 0.5, (k + 1) % n, n);
      if (u < 0.6) {
        // In the thrower's hands, then up over the shoulder.
        const lift = u < 0.4 ? CHEST : CHEST + ((u - 0.4) / 0.2) * (HAND_UP - CHEST);
        pushFree('ball', a[0] + Math.sin(a[2]) * 0.06, lift, a[1] + Math.cos(a[2]) * 0.06, 0, 0, 0.055);
      } else {
        const v = (u - 0.6) / 0.4;
        const y = HAND_UP + (CHEST - HAND_UP) * v + Math.sin(v * Math.PI) * 0.3;
        pushFree('ball', a[0] + (b[0] - a[0]) * v, y, a[1] + (b[1] - a[1]) * v, 0, 0, 0.055);
      }
    } else if (g.game === 'rope' && g.n >= 3) {
      const phi = (seedT / 0.9) * Math.PI * 2;
      pushFree('rope', g.cx, 0.22, g.cz, g.axis, phi, 0.92, 0.2, 0.2);
    } else if (g.game === 'hopscotch') {
      const [x, z] = along(g, -0.45);
      pushFree('chalk', x, 0, z, g.axis);
    } else if (g.game === 'snowman') {
      const k = 0.45 + 0.55 * Math.min(1, g.grow * 1.6);
      pushFree('snowman', g.cx, 0, g.cz, g.axis, 0, k);
      snowmen.set(g.key, { x: g.cx, z: g.cz, heading: g.axis, k, day: today });
    }
  }
  // A snowman the children have left stands until the day is out (or the snow goes).
  for (const [key, sm] of snowmen) {
    if (sm.day !== today || !snowLies) snowmen.delete(key);
    else if (!building.has(key)) pushFree('snowman', sm.x, 0, sm.z, sm.heading, 0, sm.k);
  }
}

/** A child's pose in their group's game. */
function gamePose(g: GamePlan, now: number, x: number, z: number): StagedPose | null {
  const seedT = now + hash2(g.key, 3, 113) * 20;
  switch (g.game) {
    case 'kite': {
      // The flyers hold their lines, backs to the wind; the others watch the kites and cheer.
      if (g.index >= KITES_PER_GROUP) {
        const [rx, rz] = ring(g, 0.9, g.index, g.n);
        return pose(rx, rz, kiteFlyer(g).heading, MOTION.clap, seedT * Math.PI);
      }
      const f = kiteFlyer(g);
      return pose(f.x, f.z, f.heading, MOTION.hold, seedT * 1.3);
    }
    case 'tag': {
      // Two run back and forth round a ring, the gap between them closing and opening: whoever is
      // behind is "it", and when they turn about the other is. The rest cheer at the edge.
      if (g.index >= 2) {
        const [rx, rz, h] = ring(g, 1.0, g.index, g.n);
        return pose(rx, rz, h, MOTION.clap, seedT * Math.PI * 1.2);
      }
      const P = 4.2;
      const xx = (seedT / P) * Math.PI * 2;
      const gap = 0.55 + 0.35 * Math.cos(xx * 0.5);
      const theta = g.axis + 2.1 * Math.sin(xx) - (g.index === 1 ? gap : 0);
      const R = 0.62;
      const px = g.cx + Math.sin(theta) * R;
      const pz = g.cz + Math.cos(theta) * R;
      const dir = Math.cos(xx) >= 0 ? 1 : -1;
      const h = theta + (dir * Math.PI) / 2;
      const walked = sinTravel(xx) * 2.1 * R;
      return pose(px, pz, h, AgentAnim.walk, (walked / STRIDE) * Math.PI * 2, { lean: 0.22 });
    }
    case 'ball': {
      const n = Math.min(g.n, 4);
      if (g.index >= n) {
        const [rx, rz, h] = ring(g, 0.95, g.index, g.n);
        return pose(rx, rz, h, AgentAnim.idle, 0);
      }
      const [rx, rz, h] = ring(g, n === 2 ? 0.48 : 0.5, g.index, n);
      const pass = 1.8;
      const k = Math.floor(seedT / pass);
      const u = seedT / pass - k;
      if (k % n === g.index) return pose(rx, rz, h, MOTION.throw, Math.min(1, u / 0.75) * Math.PI * 2);
      if ((k + 1) % n === g.index && u > 0.35) return pose(rx, rz, h, MOTION.hold, 0);
      return pose(rx, rz, h, AgentAnim.idle, 0);
    }
    case 'rope': {
      const phi = (seedT / 0.9) * Math.PI * 2;
      if (g.index < 2) {
        const [px, pz] = along(g, 0, g.index === 0 ? -0.5 : 0.5);
        const ux = Math.sin(g.axis + Math.PI / 2);
        const uz = Math.cos(g.axis + Math.PI / 2);
        const h = g.index === 0 ? Math.atan2(ux, uz) : Math.atan2(-ux, -uz);
        return pose(px, pz, h, MOTION.turn, phi);
      }
      const [px, pz] = along(g, (g.index - 2) * 0.16 - ((g.n - 3) * 0.16) / 2, 0);
      const lift = 0.07 * Math.max(0, Math.cos(phi));
      return pose(px, pz, g.axis, AgentAnim.hop, phi, { lift });
    }
    case 'skip': {
      const phi = (seedT / 0.75) * Math.PI * 2;
      const lift = 0.07 * Math.max(0, Math.cos(phi));
      return pose(x, z, g.axis, MOTION.skip, phi, { lift, prop: 'rope' });
    }
    case 'hopscotch': {
      // Hop up the grid and back (thirteen hops), the children taking turns; the next waits at the foot.
      const hop = 0.45;
      const cycle = 13 * hop;
      const turn = Math.floor(seedT / cycle);
      const t = seedT - turn * cycle;
      if (turn % g.n !== g.index) {
        const [px, pz] = along(g, -0.68, 0.18 * (g.index % 2 ? 1 : -1));
        return pose(px, pz, g.axis, AgentAnim.idle, 0);
      }
      const k = Math.floor(t / hop);
      const u = t / hop - k;
      const sq = (i: number): number => (i <= 6 ? i : 12 - i);
      const a = sq(k);
      const b = sq(k + 1);
      const s = a + (b - a) * u;
      const [px, pz] = along(g, -0.45 - 0.075 + s * 0.15);
      const facingBack = k >= 6;
      return pose(px, pz, g.axis + (facingBack ? Math.PI : 0), AgentAnim.hop, 0, {
        lift: 0.06 * Math.sin(u * Math.PI),
      });
    }
    case 'snowballs': {
      // Two sides a little way apart: scoop, throw, duck, each on their own beat.
      const side = g.index % 2 === 0 ? -1 : 1;
      const rank = Math.floor(g.index / 2);
      const [px, pz] = along(g, side * 0.75, (rank - 0.5) * 0.35 * (g.n > 2 ? 1 : 0));
      const h = g.axis + (side < 0 ? 0 : Math.PI);
      const beat = 3.2;
      const t = seedT + hash2(g.id, 5, 127) * beat;
      const u = (t / beat) % 1;
      if (u < 0.42) return pose(px, pz, h, AgentAnim.work, 0, { kind: 1 });
      if (u < 0.78) {
        const v = (u - 0.42) / 0.36;
        return pose(px, pz, h, MOTION.throw, v * Math.PI * 2, v < 0.6 ? { prop: 'snowball' } : {});
      }
      return pose(px, pz, h, AgentAnim.idle, 0, { lean: 0.18 });
    }
    case 'snowman': {
      const [rx, rz, h] = ring(g, 0.3, g.index, g.n);
      return pose(rx, rz, h, AgentAnim.work, 0, { kind: g.index % 2 ? 2 : 1 });
    }
  }
  return null;
}

/** The snowballs in flight this frame. */
function snowballProps(now: number): void {
  for (const g of games.values()) {
    if (g.game !== 'snowballs') continue;
    const beat = 3.2;
    const t = now + hash2(g.key, 3, 113) * 20 + hash2(g.id, 5, 127) * beat;
    const u = (t / beat) % 1;
    const v = (u - 0.42) / 0.36;
    if (v < 0.6 || u >= 0.78 + 0.18) continue;
    const f = Math.min(1, (u - (0.42 + 0.36 * 0.6)) / 0.3);
    const side = g.index % 2 === 0 ? -1 : 1;
    const [ax, az] = along(g, side * 0.75);
    const [bx, bz] = along(g, -side * 0.75);
    const y = HAND_UP + (0.12 - HAND_UP) * f + Math.sin(f * Math.PI) * 0.35;
    pushFree('snowball', ax + (bx - ax) * f, y, az + (bz - az) * f, 0, 0, 0.045);
  }
}

export const doingPoses: PoseProvider = {
  id: 'doings',
  priority: DOINGS_PRIORITY,
  frame(f: PoseFrame): boolean {
    const mirror = f.mirror;
    const sim = mirror.agents.latest;
    const tick = doingsTick(mirror);
    lastNow = f.now;
    publishSpots(mirror);
    if (tick !== planTick || sim !== planSim) {
      planTick = tick;
      planSim = sim;
      // Doorstep plans use the sim's own outdoors (the frame), not last frame's figures.
      const simOut = new Set<number>();
      for (let o = 0; o + AGENT_STRIDE <= sim.length; o += AGENT_STRIDE) simOut.add(sim[o]!);
      planDoorsteps(mirror, tick, simOut, doors);
      planGames(mirror, sim, tick, games);
    }
    freeProps.length = 0;
    if (games.size > 0 || snowmen.size > 0) {
      const today = Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
      const season = mirror.clock.value.season;
      gameProps(f.now, today, season === 3 || mirror.weather.value?.today === 'snow');
      snowballProps(f.now);
    }
    return doors.size > 0 || games.size > 0 || outings.size > 0 || freeProps.length > 0;
  },
  extras(f: PoseFrame, out: ExtraFigure[]): void {
    const now = f.now;
    // New doorstep figures step out; those whose doing is over (or whom the sim has out) go back in.
    for (const [id, pl] of doors) {
      const o = outings.get(id);
      if (!o) outings.set(id, { plan: pl, since: now, back: -1 });
      else if (o.back < 0) o.plan = pl;
    }
    for (const [id, o] of outings) {
      if (f.outdoors.has(id)) {
        outings.delete(id);
        continue;
      }
      if (!doors.has(id) && o.back < 0) o.back = now;
      const [ix, iz] = inside(o.plan.home);
      const walkT = Math.hypot(o.plan.x - ix, o.plan.z - iz) / STEP_PACE;
      if (o.back >= 0 && now - o.back >= walkT) {
        outings.delete(id);
        continue;
      }
      out.push({ id, x: ix, z: iz, heading: Math.atan2(o.plan.home.fx, o.plan.home.fz) });
    }
  },
  pose(id: number, x: number, z: number, f: PoseFrame): StagedPose | null {
    const o = outings.get(id);
    if (o) return doorPose(o, f.now);
    const g = games.get(id);
    if (g) return gamePose(g, f.now, x, z);
    return null;
  },
};

/** Debug and tests: the doorstep plans, games and outings now. */
export function doingsState(): {
  doors: ReadonlyMap<number, DoorPlan>;
  games: ReadonlyMap<number, GamePlan>;
  outings: number;
  now: number;
} {
  return { doors, games, outings: outings.size, now: lastNow };
}
