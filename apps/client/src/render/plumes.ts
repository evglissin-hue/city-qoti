// A works' plume: the steam mill's coal smoke, a thick dark column from each tall stack that
// billows up, spreads and drifts away with the valley's one wind (the sim's, so it points where the
// smoke's reach on the town is felt). Its thickness is the day's smoke (`BuildingView.smoke`), and
// it rises whatever the hour: an engine keeps no hearth hours. The effects layer draws every puff
// of every plume in one instanced draw; nothing here is written per frame but the clock and the
// wind's strength.
import type { KitAnchors } from '@qoti/art';
import { Vector3, type Matrix4 } from 'three';
import { LIGHT_MAP_GLSL } from './lightMap';

/** Billows alive at once in one plume, from the stack's mouth to where it thins to nothing. */
export const PUFFS_PER_PLUME = 10;
/** At most this many puffs in the one draw (24 stacks' worth), beside the chimney ribbons' own cap. */
export const MAX_PLUME_PUFFS = 240;
/** The smoke (0 to 100) below which a works shows no plume at all. */
export const PLUME_MIN_SMOKE = 1;

/** One stack's plume: where it starts (world tiles) and how thick it is (0 thin to 1 full). */
export interface PlumeStack {
  x: number;
  y: number;
  z: number;
  thick: number;
}

/** How thick a day's smoke (0 to 100) draws: a little smoke is still a plume, a full day's a pall. */
export function plumeThickness(smoke: number): number {
  const s = Math.min(100, Math.max(0, smoke)) / 100;
  return 0.35 + 0.65 * s;
}

/** How far a plume leans for the sim's wind strength (0 still to 3 a gale), 0 to 1. */
export function plumeLean(strength: number | undefined): number {
  return [0.18, 0.45, 0.72, 1][Math.min(3, Math.max(0, Math.round(strength ?? 1)))]!;
}

/**
 * The tops a works' plume rises from, in kit space: its tall stacks (`KitAnchors.stacks`); a kit
 * with none smokes from its highest chimney; a kit with neither from above the middle of its plot.
 */
export function plumeTops(
  anchors: Pick<KitAnchors, 'stacks' | 'smoke'>,
  size: readonly [number, number],
): [number, number, number][] {
  if (anchors.stacks?.length) return anchors.stacks;
  const chimneys = anchors.smoke ?? [];
  if (chimneys.length) return [chimneys.reduce((a, b) => (b[1] > a[1] ? b : a))];
  return [[0, 0.5 + 0.35 * Math.max(size[0], size[1]), 0]];
}

const v = new Vector3();

/** A works' plumes in the world: none unless it is built and smoking today. */
export function plumesOf(
  smoke: number | undefined,
  tops: readonly (readonly [number, number, number])[],
  place: Matrix4,
): PlumeStack[] {
  if (smoke === undefined || smoke < PLUME_MIN_SMOKE) return [];
  const thick = plumeThickness(smoke);
  return tops.map(([x, y, z]) => {
    v.set(x, y, z).applyMatrix4(place);
    return { x: v.x, y: v.y, z: v.z, thick };
  });
}

const frac = (n: number): number => ((n % 1) + 1) % 1;

/**
 * The instance data of the plumes' one draw: `stack` (x, y, z, thickness) and `puff` (its place in
 * the plume's cycle, its seed) for each puff. Past the cap the thickest plumes keep theirs.
 */
export function plumePuffs(stacks: readonly PlumeStack[]): {
  stack: Float32Array;
  puff: Float32Array;
  count: number;
} {
  const kept =
    stacks.length * PUFFS_PER_PLUME <= MAX_PLUME_PUFFS
      ? stacks
      : [...stacks].sort((a, b) => b.thick - a.thick).slice(0, Math.floor(MAX_PLUME_PUFFS / PUFFS_PER_PLUME));
  const count = kept.length * PUFFS_PER_PLUME;
  const stack = new Float32Array(count * 4);
  const puff = new Float32Array(count * 2);
  kept.forEach((s, i) => {
    // Each stack starts its cycle somewhere of its own, so two stacks never puff in step.
    const own = frac(s.x * 12.9898 + s.z * 78.233);
    for (let k = 0; k < PUFFS_PER_PLUME; k++) {
      const n = i * PUFFS_PER_PLUME + k;
      stack.set([s.x, s.y, s.z, s.thick], n * 4);
      puff[n * 2] = frac(own + k / PUFFS_PER_PLUME);
      puff[n * 2 + 1] = frac(own * 7.31 + k * 0.618);
    }
  });
  return { stack, puff, count };
}

/** Seconds a puff lives, from the stack's mouth to nothing. */
export const PLUME_LIFE = 9;
/** How high a puff climbs in its life (tiles), and how far a gale carries it downwind. */
export const PLUME_CLIMB = 2.3;
export const PLUME_REACH = 3.4;

/**
 * Where a puff is at `life` (0 at the mouth, 1 gone), from its stack: it leaves fast and slows as
 * it cools, and the wind takes it further the higher it is. The shader's sum, for tests and tools.
 */
export function puffAt(life: number, lean: number, dir: { x: number; y: number }): [number, number, number] {
  const rise = (1 - (1 - life) * (1 - life)) * PLUME_CLIMB * (1 - 0.35 * lean);
  const out = (life * life * 0.65 + life * 0.35) * PLUME_REACH * lean;
  return [dir.x * out, rise, dir.y * out];
}

export const PLUME_VERT = /* glsl */ `
attribute vec4 stack;
attribute vec2 puff;
uniform float uTime;
uniform float uLean;
uniform float uNight;
uniform vec2 uWindDir;
${LIGHT_MAP_GLSL}
varying vec2 vUv;
varying float vAlpha;
varying float vLife;
varying float vSeed;
varying vec3 vGlow;
#include <fog_pars_vertex>
void main() {
  float seed = puff.y;
  float life = fract(puff.x + uTime / ${PLUME_LIFE.toFixed(1)});
  float thick = stack.w;
  float rise = (1.0 - (1.0 - life) * (1.0 - life)) * ${PLUME_CLIMB.toFixed(2)} * (1.0 - 0.35 * uLean);
  float drift = (life * life * 0.65 + life * 0.35) * ${PLUME_REACH.toFixed(2)} * uLean;
  vec2 across = vec2(-uWindDir.y, uWindDir.x);
  // Each billow wanders a little off the column's line, more as it ages.
  float sway = sin(uTime * 0.5 + seed * 31.0) * 0.16 + (seed - 0.5) * 0.3;
  vec3 c = stack.xyz + vec3(uWindDir.x * drift, rise, uWindDir.y * drift) + vec3(across.x, 0.0, across.y) * sway * life;
  // A billow leaves the mouth the stack's width and swells as it cools.
  float size = mix(0.14, 0.62 + 0.5 * thick, pow(life, 0.75)) * (0.9 + 0.25 * seed);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float turn = seed * 6.28 + life * (seed - 0.5) * 2.4;
  vec2 q = position.xy * mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
  vec3 p = c + (right * q.x + up * q.y) * size;
  vUv = position.xy * 2.0;
  vLife = life;
  vSeed = seed;
  vAlpha = smoothstep(0.0, 0.06, life) * (1.0 - smoothstep(0.4, 1.0, life)) * (0.35 + 0.65 * thick);
  vGlow = qLamp(c.xz, 0.0) * uNight;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

export const PLUME_FRAG = /* glsl */ `
uniform float uNight;
uniform vec3 uSky;
uniform vec3 uSunColor;
uniform vec3 uCoal;
varying vec2 vUv;
varying float vAlpha;
varying float vLife;
varying float vSeed;
varying vec3 vGlow;
#include <fog_pars_fragment>
void main() {
  // A round billow with a lumpy rim: three lobes turned by the puff's own seed.
  float r = length(vUv);
  float a0 = atan(vUv.y, vUv.x);
  float rim = 0.82 + 0.1 * sin(a0 * 3.0 + vSeed * 20.0) + 0.06 * sin(a0 * 5.0 - vSeed * 33.0);
  float body = 1.0 - smoothstep(rim * 0.45, rim, r);
  float a = body * vAlpha * 0.62;
  if (a < 0.012) discard;
  // Coal smoke: dark and warm at the mouth, paling to the sky's gray as it thins; lit from above
  // (the top of a billow takes the sun), and at night a dim mass that the lamps below barely warm.
  vec3 light = uSky * 0.55 + uSunColor * 0.5 * (1.0 - smoothstep(0.05, 0.42, uNight)) * (0.75 + 0.25 * vUv.y);
  vec3 tint = mix(uCoal, mix(vec3(0.62, 0.61, 0.6), uSky, 0.25), smoothstep(0.1, 0.9, vLife));
  vec3 col = tint * light * mix(1.0, 0.5, uNight) + uCoal * min(vGlow, vec3(0.25)) * 0.6;
  gl_FragColor = vec4(min(col, vec3(0.75)), a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;
