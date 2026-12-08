// P7C: the town's musicians and the winter carolers you can see (docs/build/cycle-p7c-musicians.md).
// A pure plan of the shared Mirror and the game's tick: who is out today with which instrument,
// where they stand, for which hours, and each place's turn (which of its tunes it plays today); and
// on winter evenings the carolers' round, door to door. Both seats plan the same from the same
// reads through seeded hashes; nothing here writes sim state. The pose provider (`musicianPoses.ts`)
// stages the residents and the musicians layer (`layers/musicians.ts`) publishes their sound.
import { content } from '@qoti/content';
import {
  entranceTiles,
  footprintSize,
  MAP_SIZE,
  ResidentFlags,
  TICKS_PER_HOUR,
  TILE_FP,
  type BuildingView,
  type ResidentView,
  type Rot4,
} from '@qoti/sim';
import type { PropKind } from '@qoti/art';
import type { LoopPlace } from '../audio/tracks';
import { LOOP_PLACES, turnOf, type OutdoorPlace } from '../audio/tunes';
import { hash2 } from './coords';
import { openTile } from './festivalGround';
import {
  along,
  dayOf,
  findPath,
  isBaby,
  seasonOf,
  tickAt,
  walkable,
  type MomentReads,
  type Spot,
} from './moments';

/** The Mirror's reads the plan needs (a structural slice, so tests can fake it). */
export interface MusicReads extends MomentReads {
  readonly festival: { readonly value: { live?: boolean } | null };
}

/** The hours each outdoor musician is out, [from, to): the hours of M1's loops (a test holds them equal). */
export const MUSIC_HOURS: Readonly<Record<OutdoorPlace, readonly [number, number]>> = {
  fields: [6, 11],
  green: [10, 17],
  market: [9, 16],
  windmill: [8, 17],
};
/** The buildings a musician plays by (audio/scene.ts, MUSIC_PLACES, without the tavern). */
const PLACE_DEFS: Readonly<Record<OutdoorPlace, readonly string[]>> = {
  fields: ['farmstead'],
  green: ['well'],
  market: ['market-square', 'market-stall', 'trading-post'],
  windmill: ['windmill'],
};
/** The rig's play kinds (art/materials.ts) and what is held. */
export const INSTRUMENTS: Readonly<Record<OutdoorPlace, { kind: number; prop: PropKind | null }>> = {
  fields: { kind: 4, prop: 'reedpipe' },
  green: { kind: 4, prop: 'recorder' },
  market: { kind: 3, prop: 'lute' },
  windmill: { kind: 5, prop: null },
};
/** Weather a musician plays out of doors in. The miller keeps to his door in anything but a storm. */
const FINE: ReadonlySet<string> = new Set(['clear', 'cloudy', 'fog', 'heat']);

/** The carolers: winter evenings from 18:00 to 21:00, never in a storm. */
export const CAROL_HOURS: readonly [number, number] = [18, 21];
export const CAROL_TICKS = (CAROL_HOURS[1] - CAROL_HOURS[0]) * TICKS_PER_HOUR;
/** Their pace between doors, tiles a tick (an easy walk, lanterns up). */
export const CAROL_PACE = 0.07;
/** A door is sung at for at least this long (0.3 h); with room to spare, about half an hour. */
export const MIN_STOP = Math.round(0.3 * TICKS_PER_HOUR);
export const MAX_HOMES = 10;
/** No next door farther than this from the last (tiles, door to door). */
const NEXT_DOOR = 16;

/** One outdoor musician for the day. */
export interface Busker extends Spot {
  place: OutdoorPlace;
  /** The resident who plays. */
  who: number;
  /** The building (or the green's site) they play by. */
  anchor: number;
  /** Out from `from` until `to` (ticks). */
  from: number;
  to: number;
  kind: number;
  prop: PropKind | null;
}

export interface CarolStop {
  home: number;
  /** The carolers stand here from `from` until `to`. */
  from: number;
  to: number;
  /** The middle of the group, for the sound and the lantern light. */
  x: number;
  z: number;
  /** Where each singer stands, facing the door. */
  singers: Spot[];
  /** The household at its door, facing them. */
  listeners: (Spot & { id: number })[];
}

export interface CarolPlan {
  from: number;
  to: number;
  singers: number[];
  stops: CarolStop[];
  /** The way from stop i to stop i + 1 (tile middles) with its lengths so far; walked from `stops[i].to`. */
  legs: { path: [number, number][]; cum: number[] }[];
  /** Which take of the hum tonight. */
  turn: number;
}

export interface MusicPlan {
  key: string;
  day: number;
  /** Each place's turn today (which of its tunes), indoor places too. */
  turns: Record<LoopPlace, number>;
  buskers: Busker[];
  carol: CarolPlan | null;
}

// --- Who ----------------------------------------------------------------------------------------

const grown = (r: ResidentView): boolean => r.stage !== 'child';

/** The grown resident with the least hash for `salt` among those `ok` and not `used` (stable as folk come and go). */
function pick(
  m: MusicReads,
  salt: number,
  used: ReadonlySet<number>,
  ok: (r: ResidentView) => boolean = () => true,
): ResidentView | null {
  let best: ResidentView | null = null;
  let bh = 2;
  for (const r of m.residents.values()) {
    if (!grown(r) || used.has(r.id) || !ok(r)) continue;
    const h = hash2(r.id, salt, 71);
    if (h < bh || (h === bh && best && r.id < best.id)) {
      bh = h;
      best = r;
    }
  }
  return best;
}

/** Juniper Reed, the story's musician (a rabbit with a lute on her back): the green is hers when she is in town. */
const storyMusician = (r: ResidentView): boolean =>
  (r.flags & ResidentFlags.story) !== 0 && r.species === 'rabbit';
/** The order the parts are cast in (nobody plays two): the green first, so the story's musician gets it. */
const CAST_ORDER: readonly OutdoorPlace[] = ['green', 'market', 'fields', 'windmill'];

// --- Where --------------------------------------------------------------------------------------

interface Door {
  x: number;
  z: number;
  dx: number;
  dz: number;
  fx: number;
  fz: number;
}

function doorOf(b: BuildingView): Door | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const { entrance, front } = entranceTiles(def, b.x, b.z, b.rot as Rot4);
  return {
    x: entrance[0] + 0.5,
    z: entrance[1] + 0.5,
    dx: front[0] - entrance[0],
    dz: front[1] - entrance[1],
    fx: front[0],
    fz: front[1],
  };
}

/** Whether a musician may stand on the tile: open ground off the roads, the fields, the trees and the decor. */
export function standTile(m: MusicReads, tx: number, tz: number, roads = false): boolean {
  if (!openTile(m, tx + 0.5, tz + 0.5, roads)) return false;
  const i = tz * MAP_SIZE + tx;
  if ((m.layers.fieldOwner?.[i] ?? 0) !== 0 || (m.layers.tree?.[i] ?? 0) !== 0) return false;
  // Clear of bushes, benches and planters too.
  return !m.decorNear || m.decorNear((tx + 0.5) * TILE_FP, (tz + 0.5) * TILE_FP, 0.6 * TILE_FP).length === 0;
}

/**
 * A place to stand by a building: a tile `least` to `most` tiles out from its footprint, open and off
 * the roads (on a road's edge only when nothing else is free), nearest the door's side when `door`
 * (ties by a hash of the building and `salt`), facing away from the building.
 */
export function standBy(
  m: MusicReads,
  b: BuildingView,
  salt: number,
  least = 1,
  most = 2,
  door = true,
): Spot | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const [w, d] = footprintSize(def, b.rot as Rot4);
  const at = doorOf(b);
  const cx = b.x + w / 2;
  const cz = b.z + d / 2;
  for (const roads of [false, true]) {
    let best: Spot | null = null;
    let bs = Infinity;
    for (let z = b.z - most; z < b.z + d + most; z++)
      for (let x = b.x - most; x < b.x + w + most; x++) {
        const out = Math.max(b.x - x, x - (b.x + w - 1), b.z - z, z - (b.z + d - 1));
        if (out < least || out > most || !standTile(m, x, z, roads)) continue;
        // Never on the door's own front tile: folk come and go through it.
        if (at && x === at.fx && z === at.fz) continue;
        const near = at && door ? Math.abs(x - at.fx) + Math.abs(z - at.fz) : 0;
        // Close by their place and out where they can be seen: other buildings' walls nearby count against a tile.
        let crowd = 0;
        for (let dz = -2; dz <= 2; dz++)
          for (let dx = -2; dx <= 2; dx++) {
            const o = m.occupant(x + dx, z + dz);
            if (o !== 0 && o !== b.id) crowd += Math.max(Math.abs(dx), Math.abs(dz)) === 1 ? 1 : 0.4;
          }
        const score = near + out * 1.5 + crowd * 0.8 + hash2(x + b.id, z + salt, 73) * 0.9;
        if (score >= bs) continue;
        bs = score;
        best = { x: x + 0.5, z: z + 0.5, heading: Math.atan2(x + 0.5 - cx, z + 0.5 - cz) };
      }
    if (best) return best;
  }
  return null;
}

/** How open a building's surroundings are: the tiles within two of its footprint a musician could stand on, less the neighbors' walls. */
function roomBy(m: MusicReads, b: BuildingView): number {
  const def = content.buildingById.get(b.def);
  if (!def) return 0;
  const [w, d] = footprintSize(def, b.rot as Rot4);
  let n = 0;
  for (let z = b.z - 2; z < b.z + d + 2; z++)
    for (let x = b.x - 2; x < b.x + w + 2; x++) {
      const o = m.occupant(x, z);
      // Free ground counts for it, a neighbor's wall against.
      if (o !== 0 && o !== b.id) n--;
      else if (standTile(m, x, z)) n++;
    }
  return n;
}

const built = (m: MusicReads, defs: readonly string[]): BuildingView[] =>
  [...m.buildings.values()]
    .filter((b) => b.stage === 'built' && defs.includes(b.def))
    .sort((a, b) => a.id - b.id);

/** Where today's musician of a place plays, and by what: one place a day, round the town in turn. */
function anchorOf(
  m: MusicReads,
  place: OutdoorPlace,
  day: number,
): { spot: Spot; id: number; building: BuildingView | null } | null {
  if (place === 'green') {
    // The village green's lawn first (a pattern site), a well when the town has none.
    const sites = [...(m.patterns.get('village-green')?.sites ?? [])].sort((a, b) => a.x - b.x || a.z - b.z);
    for (let k = 0; k < sites.length; k++) {
      const s = sites[(day + k) % sites.length]!;
      const tiles = s.tiles.length ? s.tiles : [s.z * MAP_SIZE + s.x];
      let best: Spot | null = null;
      let bh = 2;
      for (const t of tiles) {
        const x = t % MAP_SIZE;
        const z = (t - x) / MAP_SIZE;
        const h = hash2(x, z, 79);
        if (h < bh && standTile(m, x, z)) {
          bh = h;
          best = { x: x + 0.5, z: z + 0.5, heading: hash2(x, z, 83) * Math.PI * 2 };
        }
      }
      if (best) return { spot: best, id: s.z * MAP_SIZE + s.x, building: null };
    }
  }
  // Of the place's buildings, the three with the most open ground about them take the days in turn.
  const list = built(m, PLACE_DEFS[place])
    .map((b) => ({ b, room: roomBy(m, b) }))
    .sort((a, c) => c.room - a.room || a.b.id - c.b.id)
    .slice(0, 3)
    .map((o) => o.b);
  for (let k = 0; k < list.length; k++) {
    const b = list[(day + k) % list.length]!;
    const spot =
      place === 'fields' ? (standBy(m, b, day, 2, 3, false) ?? standBy(m, b, day)) : standBy(m, b, day);
    // The market's player faces the stalls and their customers; the others have their backs to their place.
    if (spot && place === 'market') spot.heading += Math.PI;
    if (spot) return { spot, id: b.id, building: b };
  }
  return null;
}

// --- The carolers -------------------------------------------------------------------------------

const lengths = (path: readonly [number, number][]): number[] => {
  const cum = [0];
  for (let i = 1; i < path.length; i++)
    cum.push(cum[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]));
  return cum;
};

function carolPlan(m: MusicReads, day: number): CarolPlan | null {
  // Four or five grown villagers, a different band each evening.
  const count = hash2(day, 5, 89) < 0.5 ? 4 : 5;
  const singers: number[] = [];
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    const r = pick(m, day * 13 + 7, used);
    if (!r) break;
    used.add(r.id);
    singers.push(r.id);
  }
  if (singers.length < 4) return null;
  // Homes with someone in to listen and a door on walkable ground.
  const atHome = new Map<number, ResidentView[]>();
  for (const r of [...m.residents.values()].sort((a, b) => a.id - b.id)) {
    if (used.has(r.id) || isBaby(r, day)) continue;
    const list = atHome.get(r.homeId);
    if (list) list.push(r);
    else atHome.set(r.homeId, [r]);
  }
  const homes: { b: BuildingView; d: Door }[] = [];
  for (const b of [...m.buildings.values()].sort((a, c) => a.id - c.id)) {
    if (b.stage !== 'built' || !atHome.has(b.id)) continue;
    const d = doorOf(b);
    if (d && walkable(m, d.fx + 0.5, d.fz + 0.5)) homes.push({ b, d });
  }
  if (!homes.length) return null;
  // The round: from a home of the evening's choosing, on to the nearest door not yet sung at.
  let cur = homes[0]!;
  for (const h of homes) if (hash2(h.b.id, day, 97) < hash2(cur.b.id, day, 97)) cur = h;
  const round = [cur];
  const legs: CarolPlan['legs'] = [];
  const left = new Set(homes.filter((h) => h !== cur));
  while (round.length < MAX_HOMES && left.size) {
    const near = [...left]
      .map((h) => ({ h, d: Math.abs(h.d.fx - cur.d.fx) + Math.abs(h.d.fz - cur.d.fz) }))
      .filter((o) => o.d <= NEXT_DOOR)
      .sort((a, c) => a.d - c.d || a.h.b.id - c.h.b.id)
      .slice(0, 3);
    let next: (typeof near)[number] | null = null;
    let path: [number, number][] | null = null;
    for (const o of near) {
      path = findPath(m, [cur.d.fx, cur.d.fz], [o.h.d.fx, o.h.d.fz], 1200);
      if (path) {
        next = o;
        break;
      }
      left.delete(o.h);
    }
    if (!next || !path) {
      if (!near.length) break;
      continue;
    }
    legs.push({ path, cum: lengths(path) });
    left.delete(next.h);
    round.push(next.h);
    cur = next.h;
  }
  // Fit the evening: fewer doors until each is sung at for long enough.
  const walk = (n: number): number => {
    let t = 0;
    for (let i = 0; i < n - 1; i++) t += Math.ceil(legs[i]!.cum[legs[i]!.cum.length - 1]! / CAROL_PACE);
    return t;
  };
  let n = round.length;
  while (n > 1 && (CAROL_TICKS - walk(n)) / n < MIN_STOP) n--;
  const stay = Math.floor((CAROL_TICKS - walk(n)) / n);
  const from = tickAt(day, CAROL_HOURS[0]);
  const stops: CarolStop[] = [];
  let t = from;
  for (let i = 0; i < n; i++) {
    const { b, d } = round[i]!;
    // The singers in a shallow arc across the door's front, a step back from it, on ground they can stand on.
    const px = -d.dz;
    const pz = d.dx;
    const mx = d.fx + 0.5 + d.dx * 0.45;
    const mz = d.fz + 0.5 + d.dz * 0.45;
    const spots: Spot[] = singers.map((_, k) => {
      const u = k - (singers.length - 1) / 2;
      const back = 0.14 * Math.abs(u) * (k % 2 ? 1 : 0.6);
      let x = mx + px * u * 0.3 + d.dx * back;
      let z = mz + pz * u * 0.3 + d.dz * back;
      if (!walkable(m, x, z)) {
        // No room that side: close up on the front tile.
        x = d.fx + 0.5 + px * u * 0.12;
        z = d.fz + 0.5 + pz * u * 0.12;
      }
      return { x, z, heading: Math.atan2(d.x - x, d.z - z) };
    });
    // The household on its step: up to three, side by side in the doorway.
    const folk = (atHome.get(b.id) ?? []).slice(0, 3);
    const listeners = folk.map((r, k) => {
      const u = k - (folk.length - 1) / 2;
      const x = d.fx + 0.5 - d.dx * 0.34 + px * u * 0.24;
      const z = d.fz + 0.5 - d.dz * 0.34 + pz * u * 0.24;
      return { id: r.id, x, z, heading: Math.atan2(d.dx, d.dz) };
    });
    stops.push({ home: b.id, from: t, to: t + stay, x: mx, z: mz, singers: spots, listeners });
    t += stay;
    if (i < n - 1) t += Math.ceil(legs[i]!.cum[legs[i]!.cum.length - 1]! / CAROL_PACE);
  }
  return { from, to: from + CAROL_TICKS, singers, stops, legs: legs.slice(0, n - 1), turn: day };
}

/** Where the carolers are at `tick`: at a door (`stop`), or on the way to the next (`leg`, `d` tiles along). */
export function carolAt(
  p: CarolPlan,
  tick: number,
): { stop: number; leg: number; d: number; x: number; z: number } | null {
  if (tick < p.from || tick >= p.to) return null;
  for (let i = 0; i < p.stops.length; i++) {
    const s = p.stops[i]!;
    if (tick < s.to || i === p.stops.length - 1) return { stop: i, leg: -1, d: 0, x: s.x, z: s.z };
    const next = p.stops[i + 1]!;
    if (tick < next.from) {
      const leg = p.legs[i]!;
      const d = Math.min(leg.cum[leg.cum.length - 1]!, (tick - s.to) * CAROL_PACE);
      const at = along(leg.path, leg.cum, d);
      return { stop: -1, leg: i, d, x: at.x, z: at.z };
    }
  }
  return null;
}

// --- The plan -----------------------------------------------------------------------------------

let hourOverride: number | null = null;

/** Shots and tests: plans as if the day were at this hour (null follows the clock again). Looks only. */
export function setMusiciansHour(hour: number | null): void {
  hourOverride = hour;
}

let seasonOverride: number | null = null;

/** Shots (`?debug&season=winter`): plans as in that season, 0 spring to 3 winter (null follows the calendar). */
export function setMusiciansSeason(season: number | null): void {
  seasonOverride = season;
}

/** The tick the plan is read at: the game's, or the pinned hour of the same day. */
export function musicTick(tick: number): number {
  return hourOverride === null ? tick : tickAt(dayOf(tick), hourOverride);
}

let cached: MusicPlan | null = null;

/** Today's music: every place's turn, the outdoor musicians of the day and tonight's carolers. */
export function planMusicians(m: MusicReads, tick: number, revision = 0): MusicPlan {
  const day = dayOf(tick);
  const season = seasonOverride ?? seasonOf(day);
  const weather = m.weather.value?.today ?? 'clear';
  const festival = m.festival.value?.live === true;
  // The round is planned (its paths found) only once the evening is near.
  const eve = season === 3 && tick >= tickAt(day, CAROL_HOURS[0] - 1);
  const key = `${day}:${season}:${eve ? 1 : 0}:${weather}:${festival ? 1 : 0}:${revision}:${m.buildings.size}:${m.residents.size}`;
  if (cached?.key === key) return cached;
  const turns = {} as Record<LoopPlace, number>;
  for (const p of LOOP_PLACES) turns[p] = turnOf(p, day);
  const buskers: Busker[] = [];
  const used = new Set<number>();
  // The festival's band has the day; rain, snow and storms keep the players in (the miller has his door).
  if (!festival)
    for (const place of CAST_ORDER) {
      if (place === 'windmill' ? weather === 'storm' : !FINE.has(weather)) continue;
      // Nobody pipes over snowed-in fields or sits out on a winter green.
      if (season === 3 && (place === 'fields' || place === 'green')) continue;
      const a = anchorOf(m, place, day);
      if (!a) continue;
      const jobAt = (r: ResidentView): BuildingView | undefined => m.buildings.get(r.jobId);
      const who =
        place === 'windmill'
          ? pick(m, 3, used, (r) => r.jobId === a.id)
          : place === 'fields'
            ? (pick(m, 2, used, (r) => jobAt(r)?.def === 'farmstead') ?? pick(m, 2, used))
            : place === 'green'
              ? (pick(m, 1, used, storyMusician) ?? pick(m, 1, used))
              : pick(m, 0, used);
      if (!who) continue;
      used.add(who.id);
      const [h0, h1] = MUSIC_HOURS[place];
      buskers.push({
        place,
        who: who.id,
        anchor: a.id,
        ...a.spot,
        from: tickAt(day, h0),
        to: tickAt(day, h1),
        ...INSTRUMENTS[place],
      });
    }
  const carol = eve && weather !== 'storm' && !festival ? carolPlan(m, day) : null;
  cached = { key, day, turns, buskers, carol };
  return cached;
}

/** The musicians out at `tick`. */
export function buskersAt(plan: MusicPlan, tick: number): Busker[] {
  return plan.buskers.filter((b) => tick >= b.from && tick < b.to);
}

/** The card's words for a player at their place (the sim has them at home all the while). */
export const PLAYING: Readonly<Record<OutdoorPlace, string>> = {
  fields: 'Playing the reed pipe by the farmstead',
  green: 'Playing the recorder on the green',
  market: 'Playing the lute at the market',
  windmill: 'Whistling at the mill door',
};
export const CAROLING = 'Out caroling, door to door';

/** What a resident is doing in the plan at `tick` as the card says it, or null when the plan has them nowhere. */
export function musicianDoing(plan: MusicPlan, tick: number, id: number): string | null {
  for (const b of buskersAt(plan, tick)) if (b.who === id) return PLAYING[b.place];
  const c = plan.carol;
  if (c && tick >= c.from && tick < c.to && c.singers.includes(id)) return CAROLING;
  return null;
}

export function resetMusicians(): void {
  cached = null;
  hourOverride = null;
  seasonOverride = null;
}
