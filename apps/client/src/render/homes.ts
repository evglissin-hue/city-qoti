// Homes by the hour (docs/spec/17-presentation.md, Homes that look lived in). Shutters close
// through dusk and open after dawn, washing goes out on a fine morning and comes in by evening or
// at the first rain, all in the world material from the glow codes the kits write (packages/art
// homeCodes.ts): no geometry is rebuilt and nothing runs per building on the CPU. The share of
// windows shut and of lines out follow the hour, the weather and the season the picture shows,
// which come from the shared Mirror, so both seats see the same street. The dressing layer sets the
// shares once a frame (`setHomeShares`) and drops the still frame only when they step, like the
// light.
import {
  DOORS_AJAR,
  GLOW_DOOR_AJAR,
  GLOW_DOOR_SHUT,
  GLOW_SHUTTER_OPEN,
  GLOW_SHUTTER_SEAM,
  GLOW_SHUTTER_SHUT,
  GLOW_WASHING,
  WASHING_LINE_MAX,
} from '@qoti/art';
import type { BuildingView } from '@qoti/sim';
import type { WebGLProgramParametersWithUniforms } from 'three';
import type { WorldEnv } from './env';
import { WIND_GLSL, windUniforms } from './wind';

/** The uniforms the homes' shader part reads. */
export interface HomeUniforms {
  /** 0 every window open to 1 every shuttered window shut. */
  uShutters: { value: number };
  /** 0 no washing out to 1 every line's washing out today. */
  uWashing: { value: number };
  /** Today's turn of the wash days (0 to 1): lines take turns, so not every home washes at once. */
  uWashDay: { value: number };
  /** The share of doors standing ajar (0 to `DOORS_AJAR`). */
  uAjar: { value: number };
}

const homeUniformsOf = new WeakMap<object, HomeUniforms>();
/** Uniforms set at least once (`setHomeShares`). */
const primed = new WeakSet<HomeUniforms>();

/** The env's homes uniforms (created on first use; every street open and no washing out). */
export function homeUniforms(env: object): HomeUniforms {
  let u = homeUniformsOf.get(env);
  if (!u) {
    u = { uShutters: { value: 0 }, uWashing: { value: 0 }, uWashDay: { value: 0 }, uAjar: { value: 0 } };
    homeUniformsOf.set(env, u);
  }
  return u;
}

/** Quarter steps of the hour: the shares change no faster than the light does. */
function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * How bright the seam round a shut window burns at full night (a pane burns 1.7), times the share of
 * rooms still lit at the hour (the night glow's `uWindowShare`), so seams dim as the night wears on.
 */
export const SEAM_GLOW = 0.55;

/** How bright the hall behind an open door burns against that seam. */
export const HALL_GLOW = 2.6;

/** The most shuttered windows that shut on an ordinary night (a few night owls leave theirs open). */
export const NIGHT_SHUT = 0.85;

/**
 * The share shut in a town that has settled on nine o'clock: every last one, one house after another, in
 * the minutes after the hour, and as they please in the morning.
 */
export function nineOClockShare(hour: number, usual: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 12) return Math.max(usual, smooth(20.95, 21.4, h));
  return Math.max(usual, 1 - smooth(5.5, 7, h));
}

/**
 * The share of shuttered windows shut at an hour: open by 8:00 and through the lamplit evening,
 * closing as each household goes to bed (22:00 to midnight), shut at night but for a few, opening
 * from 5:30. A storm shuts every one, whatever the hour;
 * a hot afternoon shuts some against the sun.
 */
export function shutterShare(hour: number, storm = 0, heat = 0): number {
  const h = ((hour % 24) + 24) % 24;
  // Households go to bed from 22:00 to midnight: the evening's lit windows stay open with the lamps.
  const evening = smooth(21.75, 24, h);
  const morning = 1 - smooth(5.5, 8, h);
  let share = NIGHT_SHUT * (h >= 12 ? evening : morning);
  // A hot afternoon: about a third shut against the sun from 12:30 to 16:30.
  share = Math.max(share, heat * 0.35 * smooth(12, 13.5, h) * (1 - smooth(16, 17.5, h)));
  return Math.max(share, Math.min(1, storm * 1.25));
}

/** What the weather does to the washing (the env's eased weather look, 0 to 1 each). */
export interface WashWeather {
  wet: number;
  storm: number;
  snowfall: number;
  fog: number;
  overcast: number;
}

/**
 * The share of washing lines out at an hour: hung out from 7:30 to 9:30, taken in from 15:30 to
 * 18:00, most on a fine day, fewer under cloud or fog, none in rain, snow or a storm; in winter only a
 * few hardy households, and none while snow lies (`snow`, the env's snow cover).
 */
export function washingShare(hour: number, season: number, w: WashWeather, snow = 0): number {
  const h = ((hour % 24) + 24) % 24;
  const day = smooth(7.5, 9.5, h) * (1 - smooth(15.5, 18, h));
  const fine =
    (1 - Math.min(1, w.wet * 2)) * (1 - Math.min(1, w.storm * 2)) * (1 - Math.min(1, w.snowfall * 2));
  const gray = 1 - 0.45 * w.overcast - 0.6 * w.fog;
  const year = season === 3 ? 0.3 * (1 - Math.min(1, snow * 2)) : season === 2 ? 0.75 : 1;
  return Math.max(0, 0.8 * day * fine * gray * year);
}

/**
 * The share of doors standing ajar: on a warm, dry evening, from the end of the working day until the first
 * households go up (17:00 to 22:00), and a few at midday in high summer. Summer has them all, spring and the first
 * days of autumn half, winter none.
 */
export function ajarShare(hour: number, season: number, w: WashWeather, snow = 0): number {
  const h = ((hour % 24) + 24) % 24;
  const evening = smooth(16.75, 18, h) * (1 - smooth(20.75, 22.25, h));
  const noon = season === 1 ? 0.4 * smooth(10, 12, h) * (1 - smooth(15, 17, h)) : 0;
  const dry = (1 - Math.min(1, w.wet * 2)) * (1 - Math.min(1, w.storm * 2)) * (1 - Math.min(1, w.fog * 1.5));
  const year = [0.6, 1, 0.45, 0][((season % 4) + 4) % 4]!;
  return DOORS_AJAR * Math.max(evening, noon) * dry * year * (1 - Math.min(1, snow * 2 + w.snowfall));
}

/** Today's turn of the wash days: a golden-ratio step a day, so the turns spread. */
export function washDay(day: number): number {
  const f = day * 0.6180339887;
  return f - Math.floor(f);
}

/**
 * Sets the shares on the env's uniforms; true when either stepped (the caller drops the still
 * frame). Shares are kept to sixtieths so a held hour never redraws. `atNine`: the town has settled that
 * the shutters close at nine.
 */
export function setHomeShares(env: WorldEnv, day: number, season: number, atNine = false): boolean {
  const u = homeUniforms(env);
  const hour = env.shown.hour;
  const usual = shutterShare(hour, env.storm.value, env.dry.value);
  const shut = Math.round((atNine ? nineOClockShare(hour, usual) : usual) * 60) / 60;
  const weather: WashWeather = {
    wet: env.wet.value,
    storm: env.storm.value,
    snowfall: env.snowfall.value,
    fog: env.fog.value,
    overcast: env.overcast.value,
  };
  const wash = Math.round(washingShare(hour, season, weather, env.snow.value) * 60) / 60;
  const turn = washDay(day);
  const ajar = Math.round(ajarShare(hour, season, weather, env.snow.value) * 120) / 120;
  // A new wash day with nothing out shows nothing: it changes the picture only once washing is out.
  // The first setting is the picture's own start (drawn anyway), not a change.
  const shown =
    primed.has(u) &&
    (u.uShutters.value !== shut ||
      u.uWashing.value !== wash ||
      u.uAjar.value !== ajar ||
      (wash > 0 && u.uWashDay.value !== turn));
  primed.add(u);
  u.uShutters.value = shut;
  u.uWashing.value = wash;
  u.uWashDay.value = turn;
  u.uAjar.value = ajar;
  return shown;
}

/**
 * The vertex part: a shutter leaf or a closed shutter folds away (its vertices meet at a point, so it
 * draws nothing) by its window's phase, and washing is out on its days and lifts with the one wind
 * (`qGust`, render/wind.ts) the further down the cloth, on the static clock (still at rest).
 */
const HOMES_VERTEX = /* glsl */ `
vHomeSeam = 0.0;
// Codes from 20 up are the roofs' icicles (render/frost.ts), not the homes'.
if (glow > 5.5 && glow < 19.5) {
  float qCode = floor(glow + 0.0001);
  float qF = glow - qCode;
  bool qHide = false;
  if (qCode > ${GLOW_DOOR_SHUT - 0.5}) {
    // A door stands ajar while its phase is under the hour's share, and then its hall is lit (qRoomTint).
    bool qAjar = qF / 0.9 < uAjar - 0.0001;
    qHide = qCode < ${GLOW_DOOR_AJAR - 0.5} ? qAjar : !qAjar;
    if (vQPane.z > 0.0) vHomeSeam = ${HALL_GLOW.toFixed(1)};
  } else if (qCode < ${GLOW_SHUTTER_SHUT}.5 || qCode > ${GLOW_SHUTTER_SEAM - 0.5}) {
    bool qShut = qF / 0.9 < uShutters - 0.0001;
    qHide = qCode < ${GLOW_SHUTTER_OPEN}.5 ? qShut : !qShut;
    // The seam round a shut window: a room still up behind it shows warm at night.
    if (qCode > ${GLOW_SHUTTER_SEAM - 0.5}) vHomeSeam = uWindowShare;
  } else if (qCode < ${GLOW_WASHING}.5) {
    float qWash = floor(qF * 10.0 + 0.001);
    float qLine = clamp((qF * 10.0 - qWash) / 0.89, 0.0, 1.0) * ${WASHING_LINE_MAX.toFixed(2)};
    // How far below its line this point of the cloth hangs, 0 at the pegs to 1 a hand's breadth down.
    float qDepth = clamp((qLine - transformed.y) / 0.2, 0.0, 1.0);
    // Lines take turns by where they stand (the piece's or the building's own origin, the same for
    // every point of one line) as well as by their code, so neighbors wash on different days.
    vec3 qO = vec3(0.0);
    #ifdef USE_INSTANCING
    qO = instanceMatrix[3].xyz;
    #endif
    #ifdef USE_BATCHING
    qO = batchingMatrix[3].xyz;
    #endif
    qO = (modelMatrix * vec4(qO, 1.0)).xyz;
    float qTurn = fract(qWash * 0.1 + uWashDay + qO.x * 0.6180 + qO.z * 0.4142);
    qHide = qTurn >= uWashing;
    if (!qHide) {
      vec4 qP = vec4(transformed, 1.0);
      vec3 qD = vec3(uWindDir.x, 0.0, uWindDir.y);
      #ifdef USE_INSTANCING
      qP = instanceMatrix * qP;
      qD = qD * mat3(instanceMatrix);
      #endif
      #ifdef USE_BATCHING
      qP = batchingMatrix * qP;
      qD = qD * mat3(batchingMatrix);
      #endif
      qP = modelMatrix * qP;
      qD = qD * mat3(modelMatrix);
      qD /= max(length(qD), 0.0001);
      float qG = qGust(qP.xz, uHomeTime);
      float qFlap = sin(uHomeTime * 5.7 + qP.x * 7.1 + qP.z * 5.3) * (0.3 + qG);
      transformed += qD * qDepth * (0.012 + 0.045 * qG + 0.006 * qFlap);
      transformed.y += qDepth * qDepth * 0.025 * qG;
    }
  }
  if (qHide) transformed = vec3(0.0);
}
`;

/**
 * Adds the homes' part to a kit shader that already declares `glow` (the world material's night glow
 * does): call after `patchNightGlow`.
 */
export function patchHomes(shader: WebGLProgramParametersWithUniforms, env: WorldEnv): void {
  const u = homeUniforms(env);
  shader.uniforms.uShutters = u.uShutters;
  shader.uniforms.uWashing = u.uWashing;
  shader.uniforms.uWashDay = u.uWashDay;
  shader.uniforms.uAjar = u.uAjar;
  shader.uniforms.uHomeTime = env.staticTime;
  Object.assign(shader.uniforms, windUniforms(env));
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>\nvarying float vHomeSeam;\nuniform float uShutters;\nuniform float uWashing;\nuniform float uWashDay;\nuniform float uAjar;\nuniform float uHomeTime;\n${WIND_GLSL}`,
    )
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${HOMES_VERTEX}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vHomeSeam;')
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.7, 0.36) * qRoomTint * ${SEAM_GLOW.toFixed(2)} * vHomeSeam * uNight;`,
    );
}

// --- Weathering by age --------------------------------------------------------------------------

/** Buildings raised since a home before it weathers (1) and before it is old (2). */
export const AGE_SETTLED = 12;
export const AGE_OLD = 30;
/** The share of settled and old homes that show it (the rest are kept up well). */
export const AGE_SHARE = 0.75;

function idHash(id: number): number {
  let h = Math.imul((id | 0) ^ 0x5bd1e995, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/**
 * How weathered each home is, 0 (crisp) to 2 (old), by how many buildings were raised after it
 * (entity ids only grow, so a lower id is an older building: the Mirror holds no built tick) and a
 * seeded share of homes. Shared state only, so both seats weather the same homes.
 */
export function homeAges(
  buildings: Iterable<BuildingView>,
  isHome: (def: string) => boolean,
): Map<number, number> {
  const built: number[] = [];
  const homes: BuildingView[] = [];
  for (const b of buildings) {
    if (b.stage !== 'built') continue;
    built.push(b.id);
    if (isHome(b.def)) homes.push(b);
  }
  built.sort((a, b) => a - b);
  const out = new Map<number, number>();
  for (const h of homes) {
    // Built after it: the ids above its own.
    let lo = 0;
    let hi = built.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (built[mid]! <= h.id) lo = mid + 1;
      else hi = mid;
    }
    const after = built.length - lo;
    const age = after >= AGE_OLD ? 2 : after >= AGE_SETTLED ? 1 : 0;
    if (age > 0 && idHash(h.id) < AGE_SHARE) out.set(h.id, age);
  }
  return out;
}
