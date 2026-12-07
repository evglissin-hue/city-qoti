// P7E: where and when the birds of the season are, and the night's shooting star. Pure: the
// calendar the Mirror shows, the valley's seed and its buildings in, a plan out, so both seats see
// the same stork on the same chimney, the same skein of geese on the same line and the same star.
// The layer (layers/birds.ts) draws the plan; only wingbeats run on the local clock.
import { DAYS_PER_SEASON, DAYS_PER_YEAR, MAP_SIZE, TICKS_PER_HOUR } from '@qoti/sim';
import { hash2 } from './coords';

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** A day's number since the calendar began (0 on spring's first day of year 1). */
export function dayNumber(year: number, season: number, day: number): number {
  return (year - 1) * DAYS_PER_YEAR + season * DAYS_PER_SEASON + (day - 1);
}

// --- The storks -----------------------------------------------------------------------------------

/** A chimney a stork could take: its building and its top, in world units. */
export interface Chimney {
  id: number;
  x: number;
  y: number;
  z: number;
}

/**
 * The storks' chimney: the oldest home (lowest building id) among those the valley's seed finds
 * suitable (about one in three), else the oldest of all. A house built later never takes the nest
 * away, so the pair comes back to the same chimney every spring for as long as it stands.
 */
export function storkChimney(chimneys: readonly Chimney[], seed: number): Chimney | null {
  let best: Chimney | null = null;
  let any: Chimney | null = null;
  for (const c of chimneys) {
    if (!any || c.id < any.id) any = c;
    if (hash2(c.id, seed, 503) >= 0.34) continue;
    if (!best || c.id < best.id) best = c;
  }
  return best ?? any;
}

/** How long one of the mate's spells lasts (on the nest, or away over the meadows), in hours. */
export const STORK_SPELL = 1.5;

export interface StorkState {
  /** The pair is in the valley (from spring's day 2 to summer's day 5). */
  here: boolean;
  /** Young in the nest (0 to 2), from summer's first day. */
  chicks: number;
  /** One bird sits low on the eggs (spring, from day 4). */
  brooding: boolean;
  /** Dawn: the pair greet each other with a bill clatter, heads thrown back. */
  clatter: boolean;
  /** The mate is off the nest, soaring in wide circles over the house. */
  away: boolean;
  /** How far through this spell the hour is, 0 to 1 (the mate leaves and comes back at its ends). */
  u: number;
  /** The spell's number in the day, for the soar's seeded circle. */
  spell: number;
}

/** What the stork pair is doing at a season, day and hour (fractional). */
export function storkAt(season: number, day: number, hour: number, seed: number): StorkState {
  const here = (season === 0 && day >= 2) || (season === 1 && day <= 5);
  const h = ((hour % 24) + 24) % 24;
  const spell = Math.floor(h / STORK_SPELL);
  const light = h >= 7.5 && h < 19.5;
  return {
    here,
    chicks: season === 1 && here ? (hash2(seed, 5, 509) < 0.5 ? 2 : 1) : 0,
    brooding: season === 0 && day >= 4,
    clatter: here && h >= 5.25 && h < 7.5,
    away: here && light && hash2(dayNumberOf(season, day) * 31 + spell, seed, 521) < 0.5,
    u: h / STORK_SPELL - spell,
    spell,
  };
}

function dayNumberOf(season: number, day: number): number {
  return season * DAYS_PER_SEASON + day;
}

/** Where the mate soars at a spell's `u`: the nest at its ends, a wide circle between. Offsets in tiles from the nest. */
export function storkSoar(
  st: StorkState,
  seed: number,
  turn: number,
): { x: number; y: number; z: number; out: number } {
  // Out and up over the first eighth, home over the last.
  const out = smooth(0, 0.14, st.u) * (1 - smooth(0.84, 1, st.u));
  const r = 4.5 + 2.5 * hash2(st.spell, seed, 523);
  const ox = (hash2(st.spell, seed, 527) - 0.5) * 5;
  const oz = (hash2(st.spell, seed, 529) - 0.5) * 5;
  const a = turn + hash2(st.spell, seed, 531) * 6.283;
  return {
    x: (ox + Math.cos(a) * r) * out,
    y: (3.2 + 1.6 * hash2(st.spell, seed, 533) + Math.sin(a * 0.6) * 0.5) * out,
    z: (oz + Math.sin(a) * r) * out,
    out,
  };
}

// --- The geese ------------------------------------------------------------------------------------

/** How long a skein takes to cross the valley, in hours (40 seconds at 1x). */
export const GEESE_HOURS = 2;
/** How far the skein flies in a crossing, in tiles (through the valley and well past its rim). */
export const GEESE_RUN = 340;

export interface Skein {
  /** Birds in the V. */
  n: number;
  /** The leader, in tiles, and its height over the valley floor. */
  x: number;
  z: number;
  y: number;
  /** The way they fly (unit, xz). */
  dx: number;
  dz: number;
  /** 0 as they come in over the rim, 1 as they leave. */
  u: number;
  seed: number;
}

/**
 * The geese: in autumn, on two days in three, one skein crosses high over the valley, in the
 * morning (from about 7) or at dusk (from about 17.5), south along the valley's own seeded line.
 * Null when none is in the air.
 */
export function geeseAt(season: number, day: number, hour: number, year: number, seed: number): Skein | null {
  if (season !== 2) return null;
  const dn = dayNumber(year, season, day);
  if (hash2(dn, seed, 541) >= 0.67) return null;
  const dusk = hash2(dn, seed, 547) < 0.5;
  const from = (dusk ? 17.4 : 6.9) + hash2(dn, seed, 557) * 0.5;
  const u = (hour - from) / GEESE_HOURS;
  if (u < 0 || u > 1) return null;
  // The valley's flyway, swung a little by the day; the line passes within 45 tiles of the middle.
  const a = hash2(seed, 3, 563) * 6.283 + (hash2(dn, seed, 569) - 0.5) * 0.7;
  const dx = Math.cos(a);
  const dz = Math.sin(a);
  const off = (hash2(dn, seed, 571) - 0.5) * 90;
  const s = (u - 0.5) * GEESE_RUN;
  return {
    n: 9 + Math.floor(hash2(dn, seed, 577) * 7),
    x: MAP_SIZE / 2 - dz * off + dx * s,
    z: MAP_SIZE / 2 + dx * off + dz * s,
    y: 13 + 4 * hash2(dn, seed, 587),
    dx,
    dz,
    u,
    seed: Math.floor(hash2(dn, seed, 593) * 65536),
  };
}

/** A goose's place in the V behind the leader: tiles back and to the side (bird 0 leads). */
export function skeinSlot(i: number, seed: number): { back: number; side: number } {
  if (i === 0) return { back: 0, side: 0 };
  // Birds fall in on either side by turns.
  const arm = i % 2 ? 1 : -1;
  const k = Math.ceil(i / 2);
  return { back: k * 0.62 + (hash2(i, seed, 601) - 0.5) * 0.12, side: arm * k * 0.46 };
}

// --- The swallows ---------------------------------------------------------------------------------

/**
 * Swallows are out: in summer (and spring's last two days), at dusk, and on any of those days
 * after a shower while the ground is still wet (`wet` 0 to 1).
 */
export function swallowsAbout(season: number, day: number, hour: number, wet: number): boolean {
  const inSeason = season === 1 || (season === 0 && day >= 5);
  if (!inSeason) return false;
  if (hour >= 17.5 && hour < 20.6) return true;
  return wet > 0.25 && hour >= 8 && hour < 17.5;
}

/** What the swallows' planner reads of the map. */
export interface OpenReader {
  /** Open low ground a swallow can skim: meadow, grass, a field or water, with nothing built on it. */
  open(x: number, z: number): boolean;
}

export interface SwallowFlock {
  x: number;
  z: number;
  n: number;
  seed: number;
}

const SWALLOW_PLOT = 10;
/** How far from the focus a flock is planned, in tiles. */
export const SWALLOW_REACH = 26;

/**
 * The swallows near a focus: up to `cap` flocks, each over a plot of mostly open ground (the
 * nearest first), on plots the day's seed picks (about half of them).
 */
export function planSwallows(
  m: OpenReader,
  focusX: number,
  focusZ: number,
  dn: number,
  seed: number,
  cap: number,
): SwallowFlock[] {
  const out: SwallowFlock[] = [];
  if (cap <= 0) return out;
  const p0x = Math.floor((focusX - SWALLOW_REACH) / SWALLOW_PLOT);
  const p1x = Math.floor((focusX + SWALLOW_REACH) / SWALLOW_PLOT);
  const p0z = Math.floor((focusZ - SWALLOW_REACH) / SWALLOW_PLOT);
  const p1z = Math.floor((focusZ + SWALLOW_REACH) / SWALLOW_PLOT);
  const plots: [number, number, number][] = [];
  for (let pz = p0z; pz <= p1z; pz++)
    for (let px = p0x; px <= p1x; px++) {
      const dx = (px + 0.5) * SWALLOW_PLOT - focusX;
      const dz = (pz + 0.5) * SWALLOW_PLOT - focusZ;
      plots.push([px, pz, dx * dx + dz * dz]);
    }
  plots.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  for (const [px, pz] of plots) {
    if (out.length >= cap) break;
    if (hash2(px * 37 + dn, pz * 41 + seed, 607) >= 0.5) continue;
    const cx = (px + 0.5) * SWALLOW_PLOT;
    const cz = (pz + 0.5) * SWALLOW_PLOT;
    if (cx < 6 || cz < 6 || cx > MAP_SIZE - 6 || cz > MAP_SIZE - 6) continue;
    let open = 0;
    let all = 0;
    for (let z = -4; z <= 4; z += 2)
      for (let x = -4; x <= 4; x += 2) {
        all++;
        if (m.open(Math.floor(cx + x), Math.floor(cz + z))) open++;
      }
    if (open < all * 0.7) continue;
    out.push({
      x: cx,
      z: cz,
      n: 5 + Math.floor(hash2(px, pz + dn, 613) * 4),
      seed: Math.floor(hash2(px + dn, pz, 617) * 65536),
    });
  }
  return out;
}

/**
 * A swallow's place at a time (seconds): tiles from its flock's middle and its height over the
 * ground. Low fast loops that cross and recross, dipping almost to the grass.
 */
export function swallowAt(i: number, seed: number, t: number): { x: number; y: number; z: number } {
  const p = hash2(i, seed, 619) * 6.283;
  const sp = 0.75 + 0.35 * hash2(i, seed, 631);
  const r = 2.6 + 2.4 * hash2(i, seed, 641);
  const turn = hash2(i, seed, 643) * 6.283;
  const a = t * sp + p;
  // A figure that wanders: two circles of different turns.
  const lx = Math.cos(a) * r + Math.cos(a * 2.3 + p) * r * 0.35;
  const lz = Math.sin(a * 1.31 + p * 0.7) * r * 0.75;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const dip = 0.5 + 0.5 * Math.sin(a * 1.7 + p * 1.3);
  return { x: lx * c - lz * s, y: 0.22 + 1.25 * dip * dip, z: lx * s + lz * c };
}

// --- The shooting star ----------------------------------------------------------------------------

export interface ShootingStar {
  /** When in the hour it falls: the tick within the hour (0 to TICKS_PER_HOUR - 1). */
  tick: number;
  /** Where it starts: its bearing (radians, as `atan2(x, z)`) and its height over the horizon (radians). */
  bearing: number;
  elevation: number;
  /** The way it falls across the sky: along the bearing and down (radians over its life). */
  across: number;
  down: number;
  /** Seconds it takes. */
  life: number;
}

/**
 * The hour's shooting star, or null. On about one night in four (the night belongs to the day its
 * evening falls on), one star crosses the sky in one seeded hour between 21 and 4, at one seeded
 * tick, low enough for the street's view. Both seats run the same ticks, so they see it together.
 */
export function shootingStarAt(dn: number, hour: number, seed: number): ShootingStar | null {
  const h = Math.floor(hour);
  if (h >= 4 && h < 21) return null;
  // The small hours belong to the evening before.
  const night = h < 12 ? dn - 1 : dn;
  if (hash2(night, seed, 647) >= 0.27) return null;
  const hours = [21, 22, 23, 0, 1, 2, 3];
  if (hours[Math.floor(hash2(night, seed, 653) * hours.length)] !== h) return null;
  return {
    tick: Math.floor(hash2(night, seed, 659) * TICKS_PER_HOUR),
    bearing: hash2(night, seed, 661) * 6.283,
    elevation: (5 + 4 * hash2(night, seed, 673)) * (Math.PI / 180),
    across: (hash2(night, seed, 677) < 0.5 ? -1 : 1) * (9 + 6 * hash2(night, seed, 683)) * (Math.PI / 180),
    down: (2 + 2.5 * hash2(night, seed, 691)) * (Math.PI / 180),
    life: 0.9 + 0.5 * hash2(night, seed, 701),
  };
}
