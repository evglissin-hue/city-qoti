// P5 (the master's contract for the wave, docs/build/cycle-p5-richness.md): one wind over the valley.
// Grass, crops, bushes and crowns bend with it and its gusts travel across them together, so a gust
// is seen rolling over the meadow and on into the trees. A material binds `windUniforms(env)`, pastes
// `WIND_GLSL` among its declarations and calls `qGust(xz, t)` with the world point (tiles) and its
// own clock (`env.staticTime`, which holds still at rest): 0 in a lull, 1 at a gust's crest, the
// way it blows in `uWindDir`. P5D owns the feel (the gusts' size, speed and how gusty a storm is) and
// may change the bodies here; the names and signatures stay. `gustAt` is the same sum on the CPU.
import type { WorldEnv } from './env';

/** Gusts' wave numbers along and across the wind (per tile) and their speed downwind (per second). */
export const GUST_ALONG = 0.21;
export const GUST_ACROSS = 0.07;
export const GUST_SPEED = 1.6;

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
// The gust at a world point (tiles) and time (s): 0 in a lull, 1 at a gust's crest (render/wind.ts).
float qGust(vec2 xz, float t) {
  float along = dot(xz, uWindDir);
  float across = dot(xz, vec2(-uWindDir.y, uWindDir.x));
  float wave = 0.5 + 0.5 * sin(along * ${GUST_ALONG.toFixed(3)} - t * ${GUST_SPEED.toFixed(3)} + sin(across * ${GUST_ACROSS.toFixed(3)} + t * 0.13) * 1.7);
  float patchy = 0.5 + 0.5 * sin(across * 0.05 + along * 0.02 + t * 0.31);
  return mix(0.5, wave * (0.35 + 0.65 * patchy), uWindGust);
}
`;

/** `qGust` on the CPU (for a flag, a windsock or a test), with the env's wind. */
export function gustAt(x: number, z: number, t: number, dir: { x: number; y: number }, gust: number): number {
  const along = x * dir.x + z * dir.y;
  const across = -x * dir.y + z * dir.x;
  const wave =
    0.5 +
    0.5 * Math.sin(along * GUST_ALONG - t * GUST_SPEED + Math.sin(across * GUST_ACROSS + t * 0.13) * 1.7);
  const patchy = 0.5 + 0.5 * Math.sin(across * 0.05 + along * 0.02 + t * 0.31);
  const g = wave * (0.35 + 0.65 * patchy);
  return 0.5 + (g - 0.5) * gust;
}
