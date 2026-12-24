// One wind over the valley. Grass, crops, bushes and crowns bend with it and its gusts travel
// across them together, so a gust is seen rolling over the meadow and on into the trees. A material
// binds `windUniforms(env)`, pastes `WIND_GLSL` among its declarations and calls `qGust(xz, t)`
// with the world point (tiles) and its own clock (`env.staticTime`, which holds still at rest).
// P5D's feel: a gust is a soft band some ten tiles deep, a gust front about forty tiles apart from
// the next, rolling downwind at five tiles a second, and patchy across the wind (a front sixty
// tiles wide, then a quieter stretch), so the eye follows one band over the meadow and into the
// woods rather than the whole valley breathing in step. `qGust` is 0 in a lull and on a still day,
// and rises to `uWindGust` on a crest (1 in a gale): a material bends by it on top of its own small
// flutter (scaled by `uWindGust` too, so a still morning is still). `windAt` is how the weather, the
// hour and the sim's wind set the env's wind; `gustAt` is the same sum as `qGust` on the CPU.
import { hash2 } from './coords';
import type { WorldEnv } from './env';

/** Gusts' wave number along the wind (per tile: fronts 37 tiles apart) and across it (patches). */
export const GUST_ALONG = 0.17;
export const GUST_ACROSS = 0.055;
/** The fronts' phase speed (per second): GUST_SPEED / GUST_ALONG = 5 tiles a second downwind. */
export const GUST_SPEED = 0.85;

/** The uniforms `WIND_GLSL` reads, bound to the env (assign them into a shader's uniforms). */
export function windUniforms(env: WorldEnv): {
  uWindDir: WorldEnv['windDir'];
  uWindGust: WorldEnv['windGust'];
} {
  return { uWindDir: env.windDir, uWindGust: env.windGust };
}

export const WIND_GLSL = /* glsl */ `
uniform vec2 uWindDir;
uniform float uWindGust;
// The gust at a world point (tiles) and time (s): 0 in a lull (and on a still day), up to uWindGust
// on a crest, rolling the way uWindDir blows (render/wind.ts).
float qGust(vec2 xz, float t) {
  float along = dot(xz, uWindDir);
  float across = dot(xz, vec2(-uWindDir.y, uWindDir.x));
  float warp = sin(across * 0.045 + t * 0.11) * 2.2 + sin(across * 0.13 - t * 0.07) * 0.6;
  float s = 0.5 + 0.5 * sin(along * ${GUST_ALONG.toFixed(3)} - t * ${GUST_SPEED.toFixed(3)} + warp);
  float band = smoothstep(0.45, 1.0, s);
  float patchy = smoothstep(0.15, 0.85, 0.5 + 0.5 * sin(across * ${GUST_ACROSS.toFixed(3)} + along * 0.017 + t * 0.19));
  return band * (0.25 + 0.75 * patchy) * uWindGust;
}
`;

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** `qGust` on the CPU (for a flag, a windsock or a test), with the env's wind. */
export function gustAt(x: number, z: number, t: number, dir: { x: number; y: number }, gust: number): number {
  const along = x * dir.x + z * dir.y;
  const across = -x * dir.y + z * dir.x;
  const warp = Math.sin(across * 0.045 + t * 0.11) * 2.2 + Math.sin(across * 0.13 - t * 0.07) * 0.6;
  const s = 0.5 + 0.5 * Math.sin(along * GUST_ALONG - t * GUST_SPEED + warp);
  const band = smooth(0.45, 1, s);
  const patchy = smooth(0.15, 0.85, 0.5 + 0.5 * Math.sin(across * GUST_ACROSS + along * 0.017 + t * 0.19));
  return band * (0.25 + 0.75 * patchy) * gust;
}

/** What `windAt` reads of the weather's look (render/seasons.ts `WeatherLook`). */
export interface WindWeather {
  storm: number;
  rain: number;
  fog: number;
  overcast: number;
  /** The shelf of cloud before a shower (render/air.ts), which drives a wind ahead of it. */
  shelf?: number;
}

/** The sim's wind as the client reads it (`WeatherView.wind`): a compass step and a strength. */
export interface CompassWind {
  /** The way it blows toward: 0 north (-z), then clockwise in eighths. */
  dir: number;
  /** 0 still to 3 a gale. */
  strength: number;
}

/** The angle (radians, xz; 0 is +x) of a compass step the wind blows toward (0 north, clockwise). */
export function compassAngle(dir: number): number {
  return ((((dir % 8) + 8) % 8) * Math.PI) / 4 - Math.PI / 2;
}

/**
 * The day's wind for the weather's look, the absolute day and the hour (pure, the same on both
 * laptops): how gusty (0 still to 1 a gale) and the way it blows (radians, xz; 0 is +x). A breeze
 * most days, a little more or less by the day; still on a clear dawn and in fog, rising through the
 * morning and settling in the evening; brisk under rain clouds and a gale in a storm. The way it
 * blows is the sim's wind (`sim`, the valley's prevailing wind and the day's veer, which a works'
 * smoke drifts with), so trees, washing, chimney ribbons and the works' plumes all lean the way the
 * smoke's cost falls. With no view yet (a snapshot from before the sim had a wind, a showcase) it
 * is the old westerly, swung up to forty degrees either way by the day.
 */
export function windAt(
  w: WindWeather,
  day: number,
  hour: number,
  sim?: CompassWind | null,
): { gust: number; angle: number } {
  const h = ((hour % 24) + 24) % 24;
  const breeze = 0.42 + 0.22 * hash2(day, 17, 5);
  // The hours: still before dawn, rising from 7 to 10, easing after 19.
  const daily = 0.3 + 0.7 * smooth(6.5, 10, h) * (1 - 0.45 * smooth(18.5, 22, h));
  // A clear dawn is the stillest; clouds keep some air moving at any hour.
  const calm = daily + (1 - daily) * Math.min(1, w.overcast * 1.2);
  let gust = breeze * calm;
  // The wind gets up before the rain does, and drops again as it starts to fall.
  gust += (0.95 - gust) * 0.85 * (w.shelf ?? 0) * (1 - 0.7 * Math.min(1, w.rain * 1.6));
  gust += (0.72 - gust) * Math.min(1, w.rain) * 0.6;
  gust += (1 - gust) * Math.min(1, w.storm);
  gust *= 1 - 0.75 * Math.min(1, w.fog) * (1 - w.storm);
  const angle = sim ? compassAngle(sim.dir) : 0.66 + (hash2(day, 29, 11) - 0.5) * 1.4;
  return { gust: Math.min(1, Math.max(0, gust)), angle };
}
