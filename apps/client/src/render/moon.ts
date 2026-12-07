// P7E the moon: its phases, its own path over the valley and how much light it gives. Pure, from the
// calendar the Mirror shows (the year, season, day and hour), so both seats see the same moon.
//
// The cycle is 12 days, two a year. The moon is full at midnight after day 3 of spring and of
// autumn, and new at midnight after day 3 of summer and of winter. As in the real sky, a full moon
// rises as the sun sets and stands highest at midnight; a waxing crescent hangs low in the west
// after sunset and is gone by late evening; a waning moon rises after midnight and lingers pale
// into the morning. The valley's camera sees only the low sky (at street level the view tops out
// some ten degrees over the horizon, and the far hills take the first few), so the path is a low
// arc: the moon is where a player can find it, and it rises and sets behind the hills.
//
// Autumn's full moon is the harvest moon: it rises lower, larger and amber, and stays honey colored
// all night. The night's light follows the phase, gently (`light`): a little brighter under a
// full moon riding high, a little darker with no moon up, never dark.
import { DAYS_PER_SEASON, DAYS_PER_YEAR } from '@qoti/sim';
import { Vector4 } from 'three';

/** Days from one new moon to the next. */
export const MOON_CYCLE = 12;
/** The day count (from the calendar's start) of the first full moon: midnight after spring's day 3. */
export const FIRST_FULL = 3;
/** The harvest moon's day of the year: midnight after autumn's day 3. */
export const HARVEST_AT = 2 * DAYS_PER_SEASON + 3;
/** The moon's highest stand over the horizon (degrees): everyday, and the harvest moon's. */
export const MOON_TOP = 8.5;
export const HARVEST_TOP = 6.5;

export interface Moon {
  /** 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  phase: number;
  /** The share of the disc that is lit, 0 to 1. */
  lit: number;
  /** Toward the moon (unit; y below 0 when it is under the horizon). */
  dir: [number, number, number];
  /** Its height over the horizon, degrees (negative when down). */
  elevation: number;
  /** 0 below the horizon, 1 once it has cleared it. */
  up: number;
  /** The light it gives the night: `lit` while it is up, 0 to 1. */
  light: number;
  /** 0 to 1: how much of a harvest moon it is (autumn's full moon, a day either side). */
  harvest: number;
  /** 0 pale silver to 1 amber: the harvest moon, and any moon just over the horizon. */
  amber: number;
  /** The disc's size against an everyday moon riding high. */
  size: number;
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function frac(x: number): number {
  return x - Math.floor(x);
}

/** The moon's clock: days since the calendar began, with the hour as its fraction. */
export function moonDay(year: number, season: number, day: number, hour: number): number {
  return (year - 1) * DAYS_PER_YEAR + season * DAYS_PER_SEASON + (day - 1) + hour / 24;
}

/** The phase at a moon day: 0 new, 0.5 full. */
export function moonPhase(t: number): number {
  return frac((t - FIRST_FULL) / MOON_CYCLE + 0.5);
}

/** The moon at a moon day (`moonDay`). */
export function moonAt(t: number): Moon {
  const phase = moonPhase(t);
  const lit = (1 - Math.cos(phase * Math.PI * 2)) / 2;
  // How near autumn's full moon this night is (in days).
  const fromHarvest = Math.abs(frac((t - HARVEST_AT) / DAYS_PER_YEAR + 0.5) - 0.5) * DAYS_PER_YEAR;
  const harvest = 1 - smooth(0.7, 1.3, fromHarvest);
  // The moon's own hour: it crosses the sky as the sun does, later by the phase (a full moon half
  // a day behind the sun). 6 is rising, 12 its highest, 18 setting.
  const hour = frac(t) * 24;
  const own = frac((hour - phase * 24) / 24 + 1) * 24;
  const a = ((own - 6) / 12) * Math.PI;
  const top = MOON_TOP + (HARVEST_TOP - MOON_TOP) * harvest;
  const elevation = top * Math.sin(a);
  const el = (elevation * Math.PI) / 180;
  // The sun's road (lighting.ts `daySun`): up in the east, round by the south, down in the west.
  const az = ((20 - (120 * a) / Math.PI) * Math.PI) / 180;
  const up = smooth(-1, 1.6, elevation);
  const low = 1 - smooth(1, 5, elevation);
  return {
    phase,
    lit,
    dir: [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)],
    elevation,
    up,
    light: lit * up,
    harvest,
    amber: Math.min(1, harvest * (1 - 0.4 * Math.max(0, Math.sin(a))) + (1 - harvest) * 0.45 * low),
    size: (1 + 0.45 * harvest) * (1 + 0.12 * low),
  };
}

/**
 * The night light's direction for a moon: from the moon's side of the sky but high, so shadows stay
 * short and gentle; with no moon up, the old soft light from high in the south.
 */
export function moonLightDir(m: Moon): [number, number, number] {
  const k = m.up * 0.85;
  const len = Math.hypot(m.dir[0], m.dir[2]) || 1;
  // 52 degrees up on the moon's bearing.
  const mx = (m.dir[0] / len) * 0.62;
  const mz = (m.dir[2] / len) * 0.62;
  const x = mx * k;
  const y = 1.2 + (0.79 - 1.2) * k;
  const z = 0.45 + (mz - 0.45) * k;
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
}

/**
 * The sky's moon, shared uniforms the renderer sets on the light step (`applyMoon`): `SKY_MOON` is
 * the direction (xyz) and the phase (w); `SKY_MOON_LOOK` the disc's size (x), its amber (y), how far
 * it is over the horizon (z) and the lit share (w).
 */
export const SKY_MOON = { value: new Vector4(0, 1, 0.4, 0.5) };
export const SKY_MOON_LOOK = { value: new Vector4(1, 0, 1, 1) };

export function applyMoon(m: Moon): void {
  SKY_MOON.value.set(m.dir[0], m.dir[1], m.dir[2], m.phase);
  SKY_MOON_LOOK.value.set(m.size, m.amber, m.up, m.lit);
}
