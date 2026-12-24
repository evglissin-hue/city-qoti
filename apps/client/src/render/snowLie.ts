// How the snow lies today: how deep it has got, how far the sun has taken it off the sides it reaches, how
// trodden the streets are, and whether it is new. One idea for everything that wears it: the roofs and rails
// (packages/art materials.ts, `uSnowLie`), the ground and its streets (snowfield.ts), and the smoke that
// stands up out of it. Pure, from the day, the hour and the weather, so both seats see the same winter: the
// first morning's dusting with the tiles still showing, a clear noon with the south sides dripping, a busy
// street gone to slush by eleven and frozen in ruts by night, and the white world after a snowfall.
import type { WeatherKind } from '@qoti/sim';
import { Vector4 } from 'three';

export interface SnowLie {
  /** 0 a dusting to 1 a week of it: rounder, thicker, with nothing of the roof showing through. */
  depth: number;
  /** 0 to 1: how far the sun has taken it off whatever faces south. */
  thaw: number;
  /** 0 to 1: how trodden the streets are. */
  slush: number;
  /** 0 to 1: new snow, on every rail, sill and twig, and on the street again. */
  fresh: number;
}

export interface SnowLieInput {
  season: number;
  day: number;
  hour: number;
  today: WeatherKind | null | undefined;
  /** A hard frost: nothing gives, sun or no sun. */
  frozen: boolean;
}

function ramp(x: number, a: number, b: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The snow at a time. Out of winter it is the first day's thaw or nothing, and lies old and wet. */
export function snowLieAt(i: SnowLieInput): SnowLie {
  const h = ((i.hour % 24) + 24) % 24;
  if (i.season !== 3) return { depth: 0.5, thaw: 1, slush: 1, fresh: 0 };
  // A storm in winter is a snowstorm.
  const snowing = i.today === 'snow' || i.today === 'storm';
  const days = i.day - 1 + h / 24;
  // Six days a winter: a dusting by the first evening, all of it by the fifth.
  const depth = Math.min(1, 0.08 + 0.92 * ramp(days, 0.5, 4.5) + (snowing ? 0.25 * ramp(h, 2, 14) : 0));
  const sun = i.frozen || snowing || i.today === 'fog' ? 0 : i.today === 'cloudy' ? 0.35 : 1;
  // What a clear noon took off a south roof does not come back until it snows again.
  const worn = snowing ? 0 : 0.3 * ramp(days, 1, 5);
  const noon = ramp(h, 9.5, 13) * (1 - 0.65 * ramp(h, 16, 21));
  const thaw = Math.max(worn, sun * noon);
  // Feet and wheels are about from seven; by night the ruts freeze and a little new frost whitens them.
  const about = 0.45 + 0.55 * ramp(h, 7, 11) * (1 - 0.35 * ramp(h, 19, 24));
  const slush = about * Math.min(1, 0.25 + ramp(days, 0.4, 2)) * (snowing ? 0.35 : 1);
  const fresh = snowing ? ramp(h, 1, 8) : i.day === 1 ? 0.6 * ramp(h, 6, 18) : 0.25 * (1 - 0.8 * sun * noon);
  const step = (v: number): number => Math.round(v * 32) / 32;
  return { depth: step(depth), thaw: step(thaw), slush: step(slush), fresh: step(fresh) };
}

/** The snow's shared uniform: x how deep, y how thawed on the south, z how trodden, w how new. */
export const SNOW_LIE = { value: new Vector4(1, 0, 0.5, 0) };
// (three clones a material's uniforms when it compiles; this one is shared by reference.)
SNOW_LIE.value.clone = () => SNOW_LIE.value;

/** Sets the snow for a time. Returns true when the picture changes. */
export function applySnowLie(i: SnowLieInput): boolean {
  const s = snowLieAt(i);
  const v = SNOW_LIE.value;
  if (v.x === s.depth && v.y === s.thaw && v.z === s.slush && v.w === s.fresh) return false;
  v.set(s.depth, s.thaw, s.slush, s.fresh);
  return true;
}
