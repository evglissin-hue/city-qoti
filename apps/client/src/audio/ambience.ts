// Ambience mixing: what is around the camera, and so which loops play, how loud, and on which
// side. Pure, so emitter choice and loudness are tested without sound; the engine samples the
// Mirror every half second and fades each voice toward these levels over about a second.
import type { WeatherKind } from '@qoti/sim';
import type { LoopPlace } from './tracks';
import type { AmbienceId } from './synth/ambience';
import { BED_SETTLE, streetShare } from './street';

/** At most this many loop voices play at once: ambience, the town musicians and sound spots share it (12, was 8). */
export const MAX_VOICES = 12;
/** Voices quieter than this are dropped. */
export const MIN_GAIN = 0.03;

/** One emitter kind's presence around the focus: how much of it, and its weighted center. */
export interface Presence {
  /** 0 to 1 for area kinds (fraction of samples), or a count for building kinds. */
  amount: number;
  /** Weighted center relative to the focus, in tiles. */
  dx: number;
  dz: number;
}

/** What the camera hears from, sampled around the focus. */
export interface AmbienceScene {
  water: Presence;
  forest: Presence;
  grass: Presence;
  /** Average height level of the samples, 0 to 1 of the map's range. */
  height: number;
  /** Working buildings by sound. */
  hammer: Presence;
  anvil: Presence;
  saw: Presence;
  /** Stalls, taverns and the trading post (busier counts more). */
  market: Presence;
  /** Homes with folk in, for the hearth's crackle on cold evenings. */
  homes: Presence;
  /**
   * M1: the places where the town's musicians play (musicians.ts): building counts (or pattern sites)
   * around the focus. Omitted: none.
   */
  places?: Record<LoopPlace, Presence>;
  /** Tiles from the focus to the edge of the sampled square. */
  radius: number;
}

export interface AmbienceConditions {
  /** 0 to 24 with minutes. */
  hour: number;
  /** 0 spring to 3 winter. */
  season: number;
  weather: WeatherKind;
  /** It blows a storm, whatever falls in it (snow, in winter). */
  gale?: boolean;
  frozen: boolean;
  festival: boolean;
  /** Camera distance (zoom), world units. */
  zoom: number;
  /** Camera yaw, radians (for panning). */
  yaw: number;
  /** Which night this is (the day it began on), so the owls keep their own nights. Omitted: owls call. */
  night?: number;
  /** Tiles from the camera's focus to the festival's site (omitted: at the site). */
  festivalDistance?: number;
  /** The festival band is playing (the crowd sits a few dB under it). */
  bandPlaying?: boolean;
  /**
   * M1: how loudly the tavern's musicians play, 0 to 1 (musicians.ts). The tavern's share of the
   * market murmur eases down by this much, so the room does not double up.
   */
  tavernMusic?: number;
}

export interface EmitterLevel {
  id: AmbienceId;
  gain: number;
  /** -1 left to 1 right. */
  pan: number;
  /** Playback speed of the loop when not 1 (crickets chirp slower on cool nights). */
  rate?: number;
}

export function emptyPresence(): Presence {
  return { amount: 0, dx: 0, dz: 0 };
}

export function emptyPlaces(): Record<LoopPlace, Presence> {
  return {
    cottage: emptyPresence(),
    fields: emptyPresence(),
    green: emptyPresence(),
    market: emptyPresence(),
    tavern: emptyPresence(),
    windmill: emptyPresence(),
  };
}

/**
 * The part of the market murmur that comes from taverns, 0 to 1 (a tavern weighs two stalls in the
 * scene's market presence).
 */
export function tavernShare(scene: AmbienceScene): number {
  const taverns = scene.places?.tavern.amount ?? 0;
  return scene.market.amount > 0 ? clamp((2 * taverns) / scene.market.amount, 0, 1) : 0;
}

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Smooth 0 to 1 window over hours [from, to), with a `ramp`-hour fade at each end; wraps past 24. */
export function hourWindow(hour: number, from: number, to: number, ramp = 1): number {
  const span = (to - from + 24) % 24;
  const into = (hour - from + 24) % 24;
  if (into >= span) return 0;
  return clamp(Math.min(into / ramp, (span - into) / ramp), 0, 1);
}

/** Whether the owls call on a given night: most nights, not all (a fixed hash of the night). */
export function owlNight(night: number): boolean {
  return Math.imul(night | 0, 2654435761) >>> 28 >= 4;
}

/** Pan from an offset in tiles: the camera's right is (cos yaw, -sin yaw). */
export function panOf(dx: number, dz: number, yaw: number, radius: number): number {
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return clamp(right / Math.max(1, radius), -1, 1) * 0.8;
}

/** Quieter the farther the emitter's center is from the focus. */
export function distanceGain(p: Presence, radius: number): number {
  const d = Math.hypot(p.dx, p.dz) / Math.max(1, radius);
  return 1 / (1 + d * d * 2);
}

/** Zoomed far out, the valley's small sounds fade and the wind takes over. */
export function zoomGain(zoom: number): number {
  return clamp(1.35 - zoom / 160, 0.2, 1);
}

/** The festival crowd's gain at the site (the loop's own level is 1). */
export const CROWD_AT_SITE = 0.3;
/** Tiles from the site beyond which the festival crowd is silent. */
export const CROWD_REACH = 40;
/** The crowd sits this much under a playing band (a gain; about 4 dB). */
export const CROWD_DUCK = 0.63;

/**
 * How present the festival's crowd is, 0 to 1, from the camera's distance to the site: full at it,
 * falling smoothly to nothing at CROWD_REACH tiles.
 */
export function crowdReach(distance: number): number {
  const x = clamp(1 - distance / CROWD_REACH, 0, 1);
  return x * x * (3 - 2 * x);
}

/** The ambience levels for a scene, loudest first, at most MAX_VOICES. */
export function mixAmbience(scene: AmbienceScene, c: AmbienceConditions): EmitterLevel[] {
  const out: EmitterLevel[] = [];
  const near = zoomGain(c.zoom);
  const wet = c.weather === 'rain' || c.weather === 'storm';
  const day = hourWindow(c.hour, 5, 20, 1);
  const work = hourWindow(c.hour, 7, 18, 0.5);
  const push = (id: AmbienceId, gain: number, p: Presence | null, rate?: number): void => {
    const g = clamp(gain, 0, 1);
    if (g < MIN_GAIN) return;
    const e: EmitterLevel = { id, gain: g, pan: p ? panOf(p.dx, p.dz, c.yaw, scene.radius) : 0 };
    if (rate !== undefined && rate !== 1) e.rate = rate;
    out.push(e);
  };
  // How much of a kind is near, scaled by `k`, softened by its distance and the zoom.
  const level = (p: Presence, k: number): number =>
    clamp(p.amount * k, 0, 1) * distanceGain(p, scene.radius) * near;
  // At street level the valley-wide beds settle back (about 4 dB at the nearest), so the near
  // sounds (spots, footsteps) come forward.
  const settle = 1 + (BED_SETTLE - 1) * streetShare(c.zoom);

  push('river', c.frozen ? 0 : level(scene.water, 4) * 0.8 * settle, scene.water);
  const birdSeason = c.season === 3 ? 0.25 : c.season === 0 ? 1 : 0.8;
  const dawn = 1 + 0.5 * hourWindow(c.hour, 5, 9, 1.5);
  push(
    'birds',
    wet || c.weather === 'snow' ? 0 : level(scene.forest, 2.5) * 0.4 * day * birdSeason * dawn * settle,
    scene.forest,
  );
  const night = hourWindow(c.hour, 20, 5, 1.5);
  push(
    'crickets',
    c.season === 3 || wet ? 0 : level(scene.grass, 1.6) * 0.45 * night * (c.season === 1 ? 1 : 0.6),
    scene.grass,
    // Warm nights chirp faster; cool ones slower and a little lower.
    c.season === 1 ? 1 : 0.88,
  );
  // The rest of a night in the fields: a low rustle under everything, owls by the woods from
  // nine until four on most nights, frogs by the water on spring and summer nights.
  push('night-air', wet ? 0 : 0.16 * night, null);
  const owls = c.night === undefined || owlNight(c.night) ? hourWindow(c.hour, 21, 4, 0.75) : 0;
  push('owl', wet ? 0 : level(scene.forest, 2.5) * 0.6 * owls, scene.forest);
  const warm = c.season === 1 ? 1 : c.season === 0 ? 0.6 : 0;
  const rainy = c.weather === 'storm' ? 0 : c.weather === 'rain' ? 0.6 : 1;
  push('frogs', level(scene.water, 4) * 0.5 * hourWindow(c.hour, 20, 4.5, 1.5) * warm * rainy, scene.water);
  const gusty = c.weather === 'storm' || c.gale ? 0.5 : c.weather === 'snow' ? 0.25 : 0;
  push('wind', (0.12 + scene.height * 0.35 + (1 - near) * 0.5 + gusty) * settle, null);
  push('rain', c.weather === 'storm' ? 0.9 : c.weather === 'rain' ? 0.6 : 0, null);
  // A festival's crowd is its own unpitched loop, loudest at the site and gone beyond 40 tiles of
  // it, a few dB under the band; the market's murmur goes on as before.
  if (c.festival)
    push(
      'crowd',
      CROWD_AT_SITE * crowdReach(c.festivalDistance ?? 0) * (c.bandPlaying ? CROWD_DUCK : 1),
      null,
    );
  // M1: while the tavern's musicians play, its share of the murmur gives way to them.
  const hush = 1 - tavernShare(scene) * clamp(c.tavernMusic ?? 0, 0, 1);
  push('murmur', level(scene.market, 0.2) * hourWindow(c.hour, 8, 20, 1) * 0.6 * hush * settle, scene.market);
  push('hammer', level(scene.hammer, 0.5) * work * 0.5, scene.hammer);
  // A fire in the grate, close up, on winter days and every cold evening.
  const cold = c.season === 3 ? 1 : c.season === 2 ? hourWindow(c.hour, 18, 6, 1) * 0.7 : 0;
  push('hearth', level(scene.homes, 0.12) * cold * Math.max(0, 1.6 - c.zoom / 60) * 0.5, scene.homes);
  push('anvil', level(scene.anvil, 0.7) * work * 0.4, scene.anvil);
  push('saw', level(scene.saw, 0.6) * work * 0.4, scene.saw);

  out.sort((a, b) => b.gain - a.gain || (a.id < b.id ? -1 : 1));
  return out.slice(0, MAX_VOICES);
}

/** Which ambience a working building makes, by content id. */
export const WORK_SOUNDS: ReadonlyMap<string, 'anvil' | 'hammer' | 'saw' | 'market'> = new Map([
  ['builders-yard', 'hammer'],
  ['carpenter', 'hammer'],
  ['cart-shed', 'hammer'],
  ['corner-shop', 'market'],
  ['market-stall', 'market'],
  ['sawmill', 'saw'],
  ['sawpit', 'saw'],
  ['smithy', 'anvil'],
  ['tavern', 'market'],
  ['trading-post', 'market'],
  ['workshop', 'hammer'],
]);
