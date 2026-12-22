// The bandstand's program. A pure plan of the shared Mirror and the game's tick, as the town's
// musicians are (`musicians.ts`): on a dry day outside winter, and never on a festival's day, a band
// of three grown villagers plays on the bandstand from 15:00 to 18:00 (a fiddle, an accordion and a
// drum: the rig's play kinds 0, 1 and 2), and a handful of passers-by stop a while in front of it to
// listen and clap at the end of each tune. What it plays is the bandstand's program (`custom.tune`:
// airs when unset; `rest` sends the band home). Both seats plan the same from the same reads through
// seeded hashes; nothing here writes sim state. The pose provider (`bandstandPoses.ts`) stages the
// figures and the bandstand layer (`layers/bandstand.ts`) draws the instruments and publishes the tune.
// In the Age of Steam the bandstand holds a band night (the sim's: a positive `performance` in its
// place's draw): that evening the band plays a second set from 19:00 to 22:00, whatever the weather
// the afternoon had, and more of the town gathers to listen.
import { ResidentFlags, TICKS_PER_HOUR, type BuildingView, type ResidentView, type Rot4 } from '@qoti/sim';
import { Matrix4, Vector3 } from 'three';
import { TRACKS } from '../audio/tracks.data';
import { hash2 } from './coords';
import { buildingMatrix } from './kitGeometry';
import { dayOf, seasonOf, tickAt, walkable, type Spot } from './moments';
import type { MusicReads } from './musicians';

/** The band's hours, [from, to). */
export const BAND_HOURS: readonly [number, number] = [15, 18];
/** One tune is this many ticks (half an hour of the day); the listeners clap through its last few. */
export const TUNE_TICKS = 100;
export const CLAP_TICKS = 12;
/** The bandstand's deck, kit-local (the `bandstand` kit: centered at 1.5, 1.5, the deck at 0.2). */
export const DECK = { x: 1.5, z: 1.5, y: 0.2 } as const;
/** Where the three play, kit-local about the deck's middle, all facing the steps (+z). */
export const PLAYER_SPOTS: readonly (readonly [number, number])[] = [
  [-0.45, 0.05],
  [0, -0.25],
  [0.45, 0.05],
];
/** Tiles the tune carries; within it the soundtrack gives way. */
export const BAND_RANGE = 22;
/** A band night's evening set, [from, to), and the hour the plan turns from the afternoon's to it. */
export const BAND_NIGHT_HOURS: readonly [number, number] = [19, 22];
export const BAND_NIGHT_TURN = 18.5;
/** A handful of listeners, at most; a band night gathers more. */
export const MAX_LISTENERS = 6;
export const MAX_NIGHT_LISTENERS = 10;
/** Weather the band plays out in: dry days only. */
const DRY: ReadonlySet<string> = new Set(['clear', 'cloudy', 'fog', 'heat']);

export type Program = 'airs' | 'reels' | 'waltzes';
export type Tune = Program | 'rest';
const TUNES: ReadonlySet<string> = new Set(['airs', 'reels', 'waltzes', 'rest']);

/** The bandstand's program (`custom.tune`); unset plays airs. */
export function tuneOf(b: BuildingView): Tune {
  const t = b.custom?.tune;
  return typeof t === 'string' && TUNES.has(t) ? (t as Tune) : 'airs';
}

const tuneCache = new WeakMap<readonly { id: string }[], Map<Program, number[]>>();

/** The numbers of a program's recorded tunes, ascending (cached per track table). */
function programTunes(program: Program, tracks: readonly { id: string }[]): number[] {
  let byProgram = tuneCache.get(tracks);
  if (!byProgram) {
    byProgram = new Map();
    tuneCache.set(tracks, byProgram);
  }
  let nums = byProgram.get(program);
  if (!nums) {
    const prefix = `bandstand-${program}-`;
    nums = tracks
      .filter((t) => t.id.startsWith(prefix) && /^\d+$/.test(t.id.slice(prefix.length)))
      .map((t) => Number(t.id.slice(prefix.length)))
      .sort((a, b) => a - b);
    byProgram.set(program, nums);
  }
  return nums;
}

/**
 * The loop for a program on a day: its recorded tunes (`bandstand-<program>-1`, `-2`, ... in number
 * order) in turn, one a day (P9M2). With none recorded it names the first, which `hasTrack` skips.
 */
export function bandSound(program: Program, day: number, tracks: readonly { id: string }[] = TRACKS): string {
  const nums = programTunes(program, tracks);
  if (!nums.length) return `bandstand-${program}-1`;
  return `bandstand-${program}-${nums[((day % nums.length) + nums.length) % nums.length]}`;
}

/** Whether the audio side has a recording by that id (a missing one is skipped, quietly). */
export function hasTrack(id: string, tracks: readonly { id: string }[] = TRACKS): boolean {
  return tracks.some((t) => t.id === id);
}

export interface BandPlayer extends Spot {
  who: number;
  /** The rig's play kind: 0 fiddle, 1 accordion, 2 drum. */
  kind: number;
}

export interface BandListener extends Spot {
  who: number;
  /** They stand and listen from `from` until `to` (ticks). */
  from: number;
  to: number;
}

export interface BandPlan {
  key: string;
  day: number;
  /** True for a band night's evening set. */
  night: boolean;
  /** The bandstand (lowest id when there are several), or null when there is no band today. */
  stand: number | null;
  program: Program | null;
  /** The loop's id, or null when the recording is missing. */
  sound: string | null;
  from: number;
  to: number;
  /** The deck's middle, world tiles (the tune's spot). */
  x: number;
  z: number;
  players: BandPlayer[];
  listeners: BandListener[];
}

/** Why there is no band today, or null when there is one (for tests and the debug hook). */
export type BandRest = 'no-bandstand' | 'rest' | 'winter' | 'weather' | 'festival' | 'no-players' | null;

const grown = (r: ResidentView): boolean => r.stage !== 'child';
/** Juniper Reed, the story's musician: first pick for the band when she lives here and is free. */
const storyMusician = (r: ResidentView): boolean =>
  (r.flags & ResidentFlags.story) !== 0 && r.species === 'rabbit';

/** Grown residents not `used` and `ok`, by the least hash of id and `salt` (stable as folk come and go). */
function ranked(
  m: MusicReads,
  salt: number,
  used: ReadonlySet<number>,
  ok: (r: ResidentView) => boolean = () => true,
): ResidentView[] {
  return [...m.residents.values()]
    .filter((r) => grown(r) && !used.has(r.id) && ok(r))
    .map((r) => ({ r, h: hash2(r.id, salt, 131) }))
    .sort((a, b) => a.h - b.h || a.r.id - b.r.id)
    .map((o) => o.r);
}

const mtx = new Matrix4();
const v = new Vector3();

/** A kit-local point and facing on the bandstand, in world tiles and the agents' heading. */
function toWorld(b: BuildingView, lx: number, lz: number, fx = 0, fz = 1): Spot {
  buildingMatrix(b.def, b.x, b.z, b.rot as Rot4, 0, mtx);
  v.set(lx, 0, lz).applyMatrix4(mtx);
  const x = v.x;
  const z = v.z;
  v.set(lx + fx, 0, lz + fz).applyMatrix4(mtx);
  return { x, z, heading: Math.atan2(v.x - x, v.z - z) };
}

/** What the band's plan reads of a place (the Mirror's `PlaceView`s satisfy it). */
export interface BandPlace {
  readonly def: string;
  readonly members?: readonly number[];
  readonly parts?: { readonly performance?: number };
}

/**
 * Whether tonight is a band night at `stand`: its place's draw has a positive `performance` part
 * (the sim's own word for it; the client keeps no calendar of its own).
 */
export function bandNight(m: MusicReads, stand: BuildingView | null): boolean {
  const places = (m as { places?: ReadonlyMap<string, BandPlace> }).places;
  if (!stand || !places) return false;
  for (const p of places.values()) {
    if ((p.parts?.performance ?? 0) <= 0) continue;
    if (p.members?.length ? p.members.includes(stand.id) : p.def === stand.def) return true;
  }
  return false;
}

let cached: BandPlan | null = null;
let seasonOverride: number | null = null;

/** Shots (`?debug&season=winter`): plans as in that season, 0 spring to 3 winter (null follows the calendar). */
export function setBandSeason(season: number | null): void {
  seasonOverride = season;
  cached = null;
}

/**
 * Today's band at the bandstand: who plays what and where, who stops to listen and when, and the
 * tune. `busy` are residents with another part today (the town's musicians), never cast here.
 */
export function planBand(
  m: MusicReads,
  tick: number,
  busy: ReadonlySet<number> = new Set(),
  revision = 0,
): BandPlan {
  const day = dayOf(tick);
  const stands = [...m.buildings.values()]
    .filter((b) => b.def === 'bandstand' && b.stage === 'built')
    .sort((a, b) => a.id - b.id);
  const stand = stands[0] ?? null;
  const weather = m.weather.value?.today ?? 'clear';
  const fest = m.festival.value as { live?: boolean; day?: number } | null;
  // A band night's evening set takes over from the afternoon's at half past six.
  const night = bandNight(m, stand) && tick >= tickAt(day, BAND_NIGHT_TURN);
  // The band night is the town's own: a bandstand set to rest still holds it, playing airs.
  const set = stand ? tuneOf(stand) : 'rest';
  const tune: Tune = night && set === 'rest' ? 'airs' : set;
  const key = `${night ? 'n' : ''}${day}:${weather}:${fest?.live ? 1 : 0}:${fest?.day ?? -1}:${revision}:${stand ? `${stand.id},${stand.x},${stand.z},${stand.rot},${tune}` : '-'}:${m.residents.size}:${[...busy].join(',')}`;
  if (cached?.key === key) return cached;
  const hours = night ? BAND_NIGHT_HOURS : BAND_HOURS;
  const from = tickAt(day, hours[0]);
  const to = tickAt(day, hours[1]);
  const none: BandPlan = {
    key,
    day,
    night,
    stand: null,
    program: null,
    sound: null,
    from,
    to,
    x: 0,
    z: 0,
    players: [],
    listeners: [],
  };
  if (bandRest(m, tick, stand, tune, night) !== null || !stand || tune === 'rest') return (cached = none);
  const used = new Set(busy);
  const cast: ResidentView[] = [];
  for (const r of [...ranked(m, day, used, storyMusician), ...ranked(m, day * 7 + 3, used)]) {
    if (cast.length === 3) break;
    if (cast.some((c) => c.id === r.id)) continue;
    cast.push(r);
  }
  if (cast.length < 3) return (cached = none);
  for (const r of cast) used.add(r.id);
  const players: BandPlayer[] = cast.map((r, kind) => {
    const [dx, dz] = PLAYER_SPOTS[kind]!;
    return { who: r.id, kind, ...toWorld(stand, DECK.x + dx, DECK.z + dz) };
  });
  // The listeners: on open ground in an arc before the steps, facing the band, a few at a time.
  const centre = toWorld(stand, DECK.x, DECK.z);
  const spots: Spot[] = [];
  for (const [r, n] of [
    [2.05, 5],
    [2.7, 6],
    [3.4, 7],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a =
        (i - (n - 1) / 2) * (r < 2.5 ? 0.42 : r < 3 ? 0.34 : 0.28) + (hash2(day, i, 137) - 0.5) * 0.12;
      const lx = DECK.x + Math.sin(a) * r;
      const lz = DECK.z + Math.cos(a) * r;
      const s = toWorld(stand, lx, lz);
      if (!walkable(m, s.x, s.z)) continue;
      spots.push({ x: s.x, z: s.z, heading: Math.atan2(centre.x - s.x, centre.z - s.z) });
    }
  const count = night
    ? Math.min(spots.length, 7 + Math.floor(hash2(day, stand.id, 139) * (MAX_NIGHT_LISTENERS - 6)))
    : Math.min(spots.length, 4 + Math.floor(hash2(day, stand.id, 139) * (MAX_LISTENERS - 3)));
  const folk = ranked(m, day * 11 + (night ? 6 : 5), used).slice(0, count);
  const span = to - from;
  const listeners: BandListener[] = folk.map((r, i) => {
    // Each stops for an hour and a half or so, arriving through the first hour and a half, so most of
    // the afternoon has two or three listening. On a band night they come in the first half hour
    // and most stay two hours or to the end: a crowd, not passers-by.
    const start =
      from +
      Math.floor(((i + hash2(r.id, day, 149)) / Math.max(1, folk.length)) * span * (night ? 0.17 : 0.5));
    const stay = Math.round(
      TICKS_PER_HOUR * (night ? 1.9 + hash2(r.id, day, 151) * 1.1 : 1.2 + hash2(r.id, day, 151) * 0.8),
    );
    return { who: r.id, ...spots[i]!, from: start, to: Math.min(to, start + stay) };
  });
  const program = tune;
  const id = bandSound(program, day);
  cached = {
    key,
    day,
    night,
    stand: stand.id,
    program,
    sound: hasTrack(id) ? id : null,
    from,
    to,
    x: centre.x,
    z: centre.z,
    players,
    listeners,
  };
  return cached;
}

/**
 * Why there is no band today at this bandstand, or null when it plays (players aside). A band
 * night's evening set (`night`) is the sim's to call: winter and the weather do not send it home.
 */
export function bandRest(
  m: MusicReads,
  tick: number,
  stand: BuildingView | null,
  tune: Tune = stand ? tuneOf(stand) : 'rest',
  night = false,
): BandRest {
  if (!stand) return 'no-bandstand';
  if (tune === 'rest') return 'rest';
  const day = dayOf(tick);
  if (!night && (seasonOverride ?? seasonOf(day)) === 3) return 'winter';
  if (!night && !DRY.has(m.weather.value?.today ?? 'clear')) return 'weather';
  const fest = m.festival.value as { live?: boolean; day?: number } | null;
  if (fest?.live || fest?.day === day) return 'festival';
  return null;
}

/** Whether the band is playing at `tick`. */
export function bandPlaying(p: BandPlan, tick: number): boolean {
  return p.stand !== null && tick >= p.from && tick < p.to;
}

/** Whether a tune is ending at `tick` (the listeners clap). */
export function tuneEnding(p: BandPlan, tick: number): boolean {
  return bandPlaying(p, tick) && (tick - p.from) % TUNE_TICKS >= TUNE_TICKS - CLAP_TICKS;
}

/** The card's words for a player (the sim has them elsewhere all the while). */
export const ON_THE_BANDSTAND = 'Playing on the bandstand';
export const LISTENING = 'Listening to the band';

/** What a resident is doing in the band's plan at `tick`, in the card's words, or null. */
export function bandDoing(p: BandPlan, tick: number, id: number): string | null {
  if (!bandPlaying(p, tick)) return null;
  if (p.players.some((q) => q.who === id)) return ON_THE_BANDSTAND;
  if (p.listeners.some((l) => l.who === id && tick >= l.from && tick < l.to)) return LISTENING;
  return null;
}

export function resetBand(): void {
  cached = null;
  seasonOverride = null;
}
