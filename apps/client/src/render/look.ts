// What the final image looks like: poster paint in good light. The color code of the last passes lives
// here as GLSL functions and their uniforms: the tone curve, the split tone and the seasonal grade, the
// vignette, the tilt-shift mask, the bloom mix, plus the values they take from the season, the hour
// and the camera distance. The one final pass (post.ts) calls them all; the frame graph and the frame
// loop are post.ts and renderer.ts.
//
// The rule the numbers below serve is a painter's: shade is a color, never a darkness. The old curve
// (Khronos PBR Neutral) takes the smallest channel off every dark color, so a shaded slate went navy,
// a shaded plum violet and a shaded lawn bottle green, and a whole town of them read as a toy box in
// the half dark. This one has a soft toe and a long shoulder, lets the channels mix a little as
// pigments do, lays a violet blue into the darks and cream into the lights, and holds back any color
// that would shout over its neighbors.
import { Color, CustomToneMapping, ShaderChunk, Vector3, Vector4, type ToneMapping } from 'three';

export type GradeSeason = 'spring' | 'summer' | 'autumn' | 'winter';

/**
 * The seasonal grade, applied last on display colors. `shade` is the tint laid into the darks (added,
 * strongest at black), `light` the tint the lights take (multiplied, strongest at white), `mid` a
 * gamma per channel, then saturation (`saturation` for every color, `vibrance` for the quiet ones
 * only) and an S-curve (`contrast`, 0 none). Spring is fresh with violet shade, summer the fullest
 * and warmest, autumn honey over plum, winter pale and blue with a little of everything taken out.
 */
const GRADES: Record<
  GradeSeason,
  {
    shade: readonly [number, number, number];
    mid: readonly [number, number, number];
    light: readonly [number, number, number];
    saturation: number;
    vibrance: number;
    contrast: number;
  }
> = {
  spring: {
    shade: [0.028, 0.024, 0.066],
    mid: [1.0, 1.02, 1.0],
    light: [1.02, 1.005, 0.965],
    saturation: 1.06,
    vibrance: 0.16,
    contrast: 0.14,
  },
  summer: {
    shade: [0.03, 0.024, 0.062],
    mid: [1.01, 1.01, 0.99],
    light: [1.035, 1.005, 0.94],
    saturation: 1.08,
    vibrance: 0.18,
    contrast: 0.17,
  },
  autumn: {
    shade: [0.042, 0.022, 0.058],
    mid: [1.02, 1.0, 0.98],
    light: [1.04, 1.0, 0.915],
    saturation: 1.08,
    vibrance: 0.14,
    contrast: 0.15,
  },
  winter: {
    shade: [0.022, 0.034, 0.082],
    mid: [1.0, 1.01, 1.02],
    light: [1.0, 1.0, 1.0],
    saturation: 0.95,
    vibrance: 0.1,
    contrast: 0.1,
  },
};

/**
 * The tone curve, one channel: a soft toe, a straight middle and a long shoulder that never quite
 * reaches white (the curve Hajime Uchimura published for Gran Turismo, at these constants).
 */
export const TONE = { mid: 0.22, length: 0.4, toe: 1.1 } as const;
/** How much of a color's own luminance is mixed into every channel, as pigments muddy each other. */
export const PIGMENT_MIX = 0.05;

/** `lookToneMap`'s curve on the CPU (`capture`, tests): one linear channel, after the exposure. */
export function toneCurve(x: number): number {
  const { mid: m, length, toe } = TONE;
  const v = Math.max(0, x);
  const l0 = (1 - m) * length;
  const s1 = m + l0;
  const w0 = 1 - smooth01(v / m);
  const w2 = v >= m + l0 ? 1 : 0;
  const w1 = 1 - w0 - w2;
  const t = m * Math.pow(v / m, toe);
  const s = 1 - (1 - s1) * Math.exp((-1 / (1 - s1)) * (v - s1));
  return t * w0 + v * w1 + s * w2;
}

function smooth01(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** `lookToneMap` on the CPU: a linear color at an exposure, to a linear display color. */
export function toneMapColor(c: [number, number, number], exposure: number): [number, number, number] {
  const r = c[0] * exposure;
  const g = c[1] * exposure;
  const b = c[2] * exposure;
  const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) * PIGMENT_MIX;
  const k = 1 - PIGMENT_MIX;
  return [toneCurve(r * k + l), toneCurve(g * k + l), toneCurve(b * k + l)];
}

/** The curve in GLSL (`toneCurve`'s twin), on a color already exposed. */
const TONE_GLSL = /* glsl */ `
vec3 qToneCurve(vec3 v) {
  const float m = ${TONE.mid.toFixed(4)};
  const float l0 = ${((1 - TONE.mid) * TONE.length).toFixed(6)};
  const float s1 = m + l0;
  v = max(v, vec3(0.0));
  v = mix(v, vec3(dot(v, vec3(0.2126, 0.7152, 0.0722))), ${PIGMENT_MIX.toFixed(4)});
  vec3 w0 = 1.0 - smoothstep(vec3(0.0), vec3(m), v);
  vec3 w2 = step(vec3(s1), v);
  vec3 w1 = 1.0 - w0 - w2;
  vec3 t = m * pow(v / m, vec3(${TONE.toe.toFixed(4)}));
  vec3 s = 1.0 - (1.0 - s1) * exp((v - s1) * ${(-1 / (1 - (TONE.mid + (1 - TONE.mid) * TONE.length))).toFixed(6)});
  return t * w0 + v * w1 + s * w2;
}
`;

/**
 * The tone mapping operator, for anything three draws straight to the canvas (the lean engine's
 * scene passes go to float targets, where three applies none, and the final pass calls
 * `lookToneMap`): three's custom slot, filled with the same curve, so both are one operator.
 */
export const LOOK_TONE_MAPPING: ToneMapping = CustomToneMapping;

/** Fills three's custom tone mapping slot with the look's curve. Idempotent; runs on load. */
export function installToneMapping(): void {
  if (ShaderChunk.tonemapping_pars_fragment.includes('qToneCurve')) return;
  const slot = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  if (!ShaderChunk.tonemapping_pars_fragment.includes(slot)) throw new Error('tone mapping chunk changed');
  ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
    slot,
    `${TONE_GLSL}\nvec3 CustomToneMapping( vec3 color ) { return qToneCurve( color * toneMappingExposure ); }`,
  );
}

installToneMapping();

/** The uniforms LOOK_GLSL reads. Share one set between every pass that includes it. */
export interface LookUniforms {
  /** Grade: the darks' tint, gamma and the lights' tint per channel, saturation and vibrance. */
  uLookLift: { value: Vector3 };
  uLookGamma: { value: Vector3 };
  uLookGain: { value: Vector3 };
  uLookSaturation: { value: number };
  uLookVibrance: { value: number };
  /** Vignette strength: how much the corners deepen (0 none), toward violet, never toward black. */
  uLookVignette: { value: number };
  /** The grade's S-curve, 0 none. */
  uLookContrast: { value: number };
  /** The screen height (0 bottom, 1 top) tilt-shift keeps sharp. */
  uLookTiltCenter: { value: number };
  /** Bloom: how much of the bright part is added, and where bright starts. */
  uLookBloomStrength: { value: number };
  uLookBloomThreshold: { value: number };
  /** Exposure before tone mapping. */
  uLookExposure: { value: number };
  /** The weather (rain, fog, storm, dryness), overcast, and the storm's soft glow, 0 to 1. */
  uLookWeather: { value: Vector4 };
  uLookOvercast: { value: number };
  uLookGlow: { value: number };
  /** Thunder light, 0 to 1 (render/storm.ts): the picture in white and violet. */
  uLookFlash: { value: number };
  /** The fog's color (the hour's horizon) and the clock its wisps drift on (seconds). */
  uLookFogColor: { value: Color };
  uLookTime: { value: number };
}

export function lookUniforms(): LookUniforms {
  return {
    uLookLift: { value: new Vector3(0, 0, 0) },
    uLookGamma: { value: new Vector3(1, 1, 1) },
    uLookGain: { value: new Vector3(1, 1, 1) },
    uLookSaturation: { value: 1 },
    uLookVibrance: { value: 0 },
    uLookVignette: { value: 0.12 },
    uLookContrast: { value: 0.14 },
    uLookTiltCenter: { value: 0.5 },
    uLookBloomStrength: { value: 0 },
    uLookBloomThreshold: { value: 0.9 },
    uLookExposure: { value: 1 },
    uLookWeather: { value: new Vector4(0, 0, 0, 0) },
    uLookOvercast: { value: 0 },
    uLookGlow: { value: 0 },
    uLookFlash: { value: 0 },
    uLookFogColor: { value: new Color(0xcfe6ef) },
    uLookTime: { value: 0 },
  };
}

/**
 * The look's GLSL: uniforms and functions, self-contained (it needs none of three's chunks, so it
 * works in a RawShaderMaterial and a ShaderMaterial alike).
 * - `lookGrade(rgb)`: the seasonal grade on display colors (after tone mapping and sRGB).
 * - `lookVignette(uv)`: the vignette's color factor, a soft oval deepening toward violet.
 * - `lookTiltMask(uv)`: how far from the sharp band a pixel is (0 in the band), which scales the
 *   tilt-shift blur.
 * - `lookBloomMix(scene, blurred)`: adds the bright part of a blurred image (for V1D's final pass).
 * - `lookTiltMix(uv, k)`: V1A, the tilt-shift's mix weight (the mask through a soft band, times k).
 * - `lookToneMap(rgb)`: exposure and the tone curve (`toneCurve`), as three's custom slot draws it.
 * - `lookSrgb(rgba)`: linear to sRGB, exactly as three's sRGBTransferOETF.
 * - `lookDither(rgb, fragCoord)`: V1A, half a level of noise either way, last.
 * - `lookWeather(rgb, uv)`: C5E, the day's weather on display colors, after the grade: overcast
 *   and rain soften and cool the light, a storm darkens it, with a glow behind the clouds now and then and
 *   a blink of thunder light (render/storm.ts says when, and holds it to what is safe), fog drifts in soft wisps that thicken with distance (the
 *   top of the screen), and heat or drought yellows the greens.
 */
export const LOOK_GLSL = /* glsl */ `
uniform vec3 uLookLift;
uniform vec3 uLookGamma;
uniform vec3 uLookGain;
uniform float uLookSaturation;
uniform float uLookVibrance;
uniform float uLookContrast;
uniform float uLookVignette;
uniform float uLookTiltCenter;
uniform float uLookBloomStrength;
uniform float uLookBloomThreshold;
uniform float uLookExposure;
uniform vec4 uLookWeather;
uniform float uLookOvercast;
uniform float uLookGlow;
uniform float uLookFlash;
uniform vec3 uLookFogColor;
uniform float uLookTime;
${TONE_GLSL}
vec3 lookGrade(vec3 c) {
  // Shade is a color: the darks take the season's tint (added, so black is never quite black), the
  // lights lean to cream.
  float l = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
  float d = 1.0 - l;
  vec3 x = c * mix(vec3(1.0), uLookGain, smoothstep(0.25, 0.95, l)) + uLookLift * d * d;
  x = pow(clamp(x, 0.0, 1.0), 1.0 / uLookGamma);
  x = mix(x, x * x * (3.0 - 2.0 * x), uLookContrast);
  // Saturation for all, vibrance for the quiet colors, and a hand on the shoulder of any color far
  // louder than the rest, so a bed of tulips stays a bed of tulips and not a hole in the picture.
  float y = dot(x, vec3(0.2126, 0.7152, 0.0722));
  float hi = max(x.r, max(x.g, x.b));
  float sat = hi > 0.001 ? (hi - min(x.r, min(x.g, x.b))) / hi : 0.0;
  float k = uLookSaturation * (1.0 + uLookVibrance * (1.0 - smoothstep(0.1, 0.6, sat))) * (1.0 - 0.14 * smoothstep(0.68, 1.0, sat));
  return max(mix(vec3(y), x, k), 0.0);
}

// The corners deepen toward violet (the sky's own shade), as light falls off across a sheet.
vec3 lookVignette(vec2 uv) {
  float v = smoothstep(1.0, 0.32, length((uv - 0.5) * vec2(1.2, 1.0)));
  return mix(vec3(1.0) - uLookVignette * vec3(1.0, 0.94, 0.62), vec3(1.0), v);
}

float lookTiltMask(vec2 uv) {
  return abs(uLookTiltCenter - uv.y);
}

// How much of the blurred image a pixel takes: a sharp band about the tilt center, easing out to
// the full strength k (the final pass's tilt uniform) toward the top and bottom of the screen.
float lookTiltMix(vec2 uv, float k) {
  return smoothstep(0.1, 0.52, lookTiltMask(uv)) * clamp(k, 0.0, 1.0);
}

vec3 lookBloomMix(vec3 scene, vec3 blurred) {
  return scene + max(blurred - vec3(uLookBloomThreshold), 0.0) * uLookBloomStrength;
}

// The tone curve (toneCurve's twin), after the exposure.
vec3 lookToneMap(vec3 color) {
  return qToneCurve(color * uLookExposure);
}

vec4 lookSrgb(vec4 value) {
  return vec4(mix(pow(value.rgb, vec3(0.41666)) * 1.055 - vec3(0.055), value.rgb * 12.92, vec3(lessThanEqual(value.rgb, vec3(0.0031308)))), value.a);
}

float lookWNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
  float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec3 lookWeather(vec3 c, vec2 uv) {
  float rain = uLookWeather.x;
  float fog = uLookWeather.y;
  float storm = uLookWeather.z;
  float dry = uLookWeather.w;
  if (uLookOvercast + rain + fog + storm + dry < 0.001) return c;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Overcast: softer contrast and a little less color, a cool pearl light.
  c = mix(c, mix(vec3(l), c, 0.86) * vec3(0.985, 1.0, 1.02), uLookOvercast * 0.7);
  c = mix(c, vec3(0.5) + (c - 0.5) * 0.9, uLookOvercast * 0.5);
  // Rain and storm: a touch darker and bluer; the storm more, lifted by its slow glow.
  c *= 1.0 - rain * 0.06 - storm * 0.16;
  c = mix(c, c * vec3(0.94, 0.98, 1.06), storm * 0.6 + rain * 0.25);
  c += vec3(0.96, 0.95, 1.0) * uLookGlow * (0.35 + 0.65 * uv.y) * 0.07;
  // Thunder light: for a blink the valley is two paints, white where it was light and violet where not.
  if (uLookFlash > 0.0) {
    float t = smoothstep(0.1, 0.55, l);
    vec3 two = mix(vec3(0.21, 0.15, 0.44), vec3(0.95, 0.94, 1.0), t);
    c = mix(c, two, uLookFlash * 0.82);
  }
  // Heat and drought: greens go straw, the light a shade warmer.
  float green = clamp((c.g - max(c.r, c.b)) * 6.0, 0.0, 1.0);
  c = mix(c, c * vec3(1.06, 0.99, 0.84), dry * (0.35 + 0.4 * green));
  // Fog: soft drifting wisps toward the top of the screen (farther away). The fog itself is the
  // haze's, by distance (lighting.ts hazeFor); this was a flat wash from 22 to 67 percent of the
  // screen at every zoom, so the nearest camera lost its contrast. Now only a breath of wisps.
  if (fog > 0.001) {
    vec2 p = vec2(uv.x * 3.2 + uLookTime * 0.012, uv.y * 4.0 - uLookTime * 0.004);
    float wisp = lookWNoise(p) * 0.6 + lookWNoise(p * 2.3 + 7.0) * 0.4;
    float k = fog * clamp(0.16 * smoothstep(0.35, 1.0, uv.y) + (wisp - 0.5) * 0.14 * uv.y, 0.0, 0.2);
    c = mix(c, lookSrgb(vec4(uLookFogColor, 1.0)).rgb, k);
  }
  return c;
}

// Half a level of interleaved gradient noise either way, so slow gradients never band in 8 bits.
vec3 lookDither(vec3 c, vec2 fragCoord) {
  float n = fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
  return c + (n - 0.5) / 255.0;
}
`;

/** The night each look's uniforms were last graded for (applyGrade keeps it between calls). */
const nights = new WeakMap<LookUniforms, number>();

/**
 * The grade for a season, with the dusk and dawn split tone (`warmth` 0 to 1: golden highs, cool
 * lows) and, V1A, the night (0 to 1: a little less saturation and bluer lows, so grass under the
 * moon reads blue-green, not lawn green). `night` is remembered per uniform set, so a season or
 * warmth change keeps it.
 */
export function applyGrade(u: LookUniforms, season: GradeSeason, warmth: number, night?: number): void {
  const g = GRADES[season];
  const w = warmth;
  const n = night ?? nights.get(u) ?? 0;
  nights.set(u, n);
  // Warmth splits the tones further apart: gold in the lights over a cooler blue in the darks (never a
  // rose one, which reads as a purple wash), so a golden hour separates lit from shaded. Night deepens
  // the blue and lets the lamps keep their gold.
  u.uLookLift.value.set(
    g.shade[0] - 0.006 * w - 0.016 * n,
    g.shade[1] + 0.004 * w - 0.008 * n,
    g.shade[2] + 0.034 * w + 0.004 * n,
  );
  u.uLookGamma.value.fromArray(g.mid as unknown as number[]);
  u.uLookGain.value.set(
    g.light[0] * (1 + 0.03 * w),
    g.light[1] * (1 + 0.004 * w),
    g.light[2] * (1 - 0.06 * w),
  );
  u.uLookSaturation.value = g.saturation * (1 + 0.05 * w) * (1 + 0.04 * n);
  u.uLookVibrance.value = g.vibrance * (1 - 0.4 * n);
  u.uLookContrast.value = g.contrast * (1 + 0.5 * n);
}

/** How much warmer the grade is at the height of a new era's first evening (in `warmth`'s units). */
export const ERA_EVENING_WARMTH = 0.45;

/**
 * The grade's warmth on the evening of the era's moment (`evening` 0 to 1, render/eraMoment.ts):
 * the dusk's own split tone and a little more, held on into the night, so the first gas-lit
 * evening is golden under the fireworks. The same grade, no pass of its own.
 */
export function eraEveningWarmth(warmth: number, evening: number): number {
  return warmth + ERA_EVENING_WARMTH * evening;
}

/**
 * Bloom at golden hour and night only, as the presets in 17-presentation.md say: none by day
 * (the bloom chain is skipped), a soft halo round sunlit gold at golden hour, and a tight warm one
 * round lit windows and lanterns at night. The final pass adds it at BLOOM_GAIN times the strength.
 */
export function bloomFor(night: number): { strength: number; threshold: number } {
  if (night < 0.02) return { strength: 0, threshold: 0.9 };
  return { strength: 0.08 + 0.17 * night, threshold: 0.9 - 0.36 * night };
}

/**
 * Tilt-shift strength from the camera distance, for the final pass's tilt uniform (V1D's post.ts
 * scales it by TILT_MIX). C3D-1 and playtest round three: close-ups stay crisp. The concept's
 * gentler blur, starting at 45 tiles and full from about 160, so the village keeps its rooftops.
 */
export function tiltFor(distance: number): number {
  // A street-level view is a miniature too: the lens softens again from 10 tiles in.
  const near = Math.min(1, Math.max(0, (10 - distance) / (10 - 4.5))) * STREET_TILT;
  return Math.max(near, Math.min(1, Math.max(0, (distance - 45) / 115)) * 0.8);
}

/** The tilt-shift's strength at the nearest street-level view. */
export const STREET_TILT = 0.45;
