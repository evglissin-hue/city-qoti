// Snow on the open country. It is the ground's own shape that makes it more than a white sheet: warm white on
// the crowns and where it faces the sun, blue violet in the hollows and on the side away from it; long low
// drifts across the wind, a heap in the lee of every hedge and stone, the furrows of the old fields just
// showing; and where it is thin, on the south of a slope, on a windy top, at the foot of a wall, the grass
// comes through it. GLSL for the ground (ground.ts); the rim, the hills beyond (layers/horizon.ts) and the
// rocks (landMaterial.ts) take its colors.
import { STROKE_SPAN } from './meadowPaint';

/** The way the winter's wind blows over the valley (the env's own on a common day), for the look of its drifts. */
const WIND = [0.79, 0.61] as const;
/** Tiles of ground the strokes' sheet covers where its dabs are drifts (so one is about seven tiles long). */
const DRIFT_SPAN = STROKE_SPAN * 5.6;
/** And where they are the old grass that comes up through it. */
const TUFT_SPAN = 6.5;

const f = (v: number): string => v.toFixed(5);

/** The color of snow by how it lies. Needs NOISE_GLSL's `qSrgb` and WASH_GLSL's brushes. */
export const SNOW_GLSL = /* glsl */ `
// s runs from -1, a hollow or a side turned from the sun, to 1, a crown or a side turned to it.
vec3 qSnowTone(float s) {
  vec3 shade = mix(qSrgb(vec3(0.64, 0.69, 0.9)), qSrgb(vec3(0.79, 0.83, 0.955)), smoothstep(-1.0, -0.4, s));
  return mix(shade, qSrgb(vec3(0.965, 0.95, 0.905)), smoothstep(-0.5, 0.45, s));
}
// Snow on a hillside or a rock: n the way it faces, sun the way to the sun over the ground.
vec3 qSnowOn(vec3 n, vec2 sun, QTurf t) {
  float facing = clamp(dot(n.xz, normalize(sun + 1e-4)) * 1.7, -0.9, 0.7);
  return qSnowTone(0.1 + facing + (t.broad.r - 0.5) * 0.7 + (t.laid.g - 0.5) * 0.7);
}
`;

/**
 * The ground under it. Needs SNOW_GLSL, WASH_GLSL, the ground AO, and of ground.ts the ground's normal
 * (`vQNormal`), a pixel's reach (`gQDx`, `gQDy`), the sun (`uSunDir`), `uSnow`, what a road is made of
 * (`gQPave`, layers/roads.ts) and how it shines (`gQGloss`).
 */
export const SNOWFIELD_GLSL = /* glsl */ `
// How the snow lies today (snowLie.ts): x how deep, y how thawed on the south, z how trodden, w how new.
uniform vec4 uSnowLie;
// How the open ground lies, set where its sward is read: a crown or a hollow (1 to -1), whether it was ever
// plowed (not the heath, nor a lawn), and how much on it stands up through snow (heath, long grass).
vec3 gQLies = vec3(0.0);
vec3 qSnowfield(vec3 col, vec2 wp, QTurf t, float road, float above, float ao, float grassy) {
  vec2 dx = gQDx.xz;
  vec2 dy = gQDy.xz;
  vec3 n = normalize(vQNormal);
  float shelter = clamp((1.0 - ao) * 4.0, 0.0, 1.0);
  float open = 1.0 - shelter;
  // The drifts: dabs of a very broad brush across the wind, each lit along its back and blue behind.
  const vec2 WIND = vec2(${f(WIND[0])}, ${f(WIND[1])});
  const mat2 ACROSS = mat2(${f(-WIND[1] / DRIFT_SPAN)}, ${f(WIND[0] / DRIFT_SPAN)}, ${f(WIND[0] / DRIFT_SPAN)}, ${f(WIND[1] / DRIFT_SPAN)});
  vec4 drift = textureGrad(uStrokes, ACROSS * wp + (t.blot.rg - 0.5) * 0.03, ACROSS * dx, ACROSS * dy);
  float ridge = ((drift.g - 0.5) * 2.6 + (drift.r - 0.5) * 1.1) * (0.4 + 0.6 * smoothstep(0.25, 0.65, t.broad.b));
  // Behind a hedge or a stone it is heaped, and falls away blue where the heap ends.
  float lee = clamp((1.0 - qGroundAo(wp - WIND * 0.8)) * 3.0, 0.0, 1.0);
  float past = clamp((1.0 - qGroundAo(wp - WIND * 1.8)) * 3.0, 0.0, 1.0);
  float heap = (lee - past) * open;
  // The old furrows, along the lie of the grass.
  mat2 lie = qLieTurn(t.blot, t.broad);
  float line = (lie * wp).y * 5.2 + (t.blot.r - 0.5) * 3.0;
  float furrow = sin(line) * gQLies.y * smoothstep(0.35, 0.7, t.blot.b) * (1.0 - smoothstep(0.14, 0.4, length(dx) + length(dy)));
  float facing = clamp(dot(n.xz, normalize(uSunDir.xz + 1e-4)) * 4.0, -1.0, 1.0);
  // (The sun only whitens a slope so far, or no drift would show on it.)
  float s = 0.1 + (facing > 0.0 ? 0.16 : 0.6) * facing + gQLies.x * 0.5 + ridge * 0.5 * open + heap * 0.6 + furrow * 0.24;
  vec3 white = qSnowTone(s - shelter * 0.45);
  // The meadow's own washes, a breath of them, and the hand that laid them.
  white = mix(white, qWashOf(t.blot, t.broad, white, 0.0), 0.16);
  white *= 1.0 + (t.laid.r - 0.5) * 0.07 + (t.fine.g - 0.5) * 0.05;
  // Drifts are deepest against walls and hedges; as the snow starts and goes it is patchy.
  float cover = smoothstep(0.25, 0.65, (t.blot.b * 0.65 + t.blot.a * 0.35) * 0.8 + uSnow * 0.75 + shelter * 0.35 * uSnow - 0.2);
  cover *= smoothstep(0.0, 0.08, above);
  // Where it is thin what grows comes through, stroke by stroke.
  float south = clamp(n.z * 3.5, 0.0, 1.0);
  float foot = 1.0 - smoothstep(0.5, 0.74, ao);
  // (Everywhere the first evening, when it is a dusting; least the morning after a new fall.)
  float thin = 0.1 + south * (0.3 + 0.45 * uSnowLie.y) + max(gQLies.x, 0.0) * 0.4 + gQLies.z * 0.6 + foot * 0.5 - ridge * 0.22 - max(heap, 0.0) * 0.6
    + (1.0 - uSnowLie.x) * 0.42 - uSnowLie.w * 0.22;
  thin = clamp(thin, 0.0, 1.0) * smoothstep(0.36, 0.72, t.blot.b * 0.55 + t.broad.r * 0.45 + foot * 0.4);
  if (thin > 0.01) {
    mat2 grows = lie * ${f(1 / TUFT_SPAN)};
    vec4 tuft = textureGrad(uStrokes, grows * wp + 0.4, grows * dx, grows * dy);
    thin = smoothstep(0.0, 0.26, tuft.r * 0.7 + t.fine.b * 0.3 - mix(0.94, 0.42, thin)) * grassy;
    cover *= 1.0 - 0.8 * thin;
    // (By now it is old grass and brown heather, whatever green the ground still has.)
    vec3 old = mix(qSrgb(vec3(0.76, 0.65, 0.43)), qSrgb(vec3(0.56, 0.45, 0.39)), smoothstep(0.4, 0.8, gQLies.z) * t.blot.a);
    col = mix(col, old * (0.8 + 0.4 * tuft.g), 0.8 * thin);
  }
  // What lies under it shows a little (furrows, darker kerbs), more where it is thin.
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  cover *= mix(1.0, 0.7 + 0.6 * clamp(lum * 2.5, 0.0, 1.0), 0.3 * open);
  // Roads are trodden: a little at dawn, to slush by the middle of the morning, gray where feet have
  // packed it and wet and brown in the wheels' two lines, whitened again by every new fall. So the streets
  // read, and a busy one says so.
  if (road > 0.02) {
    float way = smoothstep(0.1, 0.6, road);
    float tread = qNoise(vec2(wp.x * 5.0, wp.y * 0.7)) * qNoise(vec2(wp.x * 0.7, wp.y * 5.0));
    float middle = gQPave.x > 0.5 ? max(gQPave.y + 0.43, 0.0) : 0.3;
    float wheel = max(gQPave.x * (1.0 - smoothstep(0.03, 0.075, abs(middle - 0.17))), gQPave.w) * (0.6 + 0.4 * qNoise(wp * 2.1));
    float busy = uSnowLie.z * (0.6 + 0.55 * qNoise(wp * 0.3 + 7.0));
    float bare = clamp(busy * (0.45 + 0.9 * wheel + 0.5 * (1.0 - smoothstep(0.12, 0.4, tread))), 0.0, 1.0);
    white = mix(white, mix(qSrgb(vec3(0.73, 0.75, 0.82)), qSrgb(vec3(0.55, 0.52, 0.51)), bare), way * busy * 0.85);
    cover *= 1.0 - way * bare * (0.62 + 0.2 * uSnowLie.y);
    // Slush holds water once the sun is on it.
    gQGloss = max(gQGloss, way * bare * (0.25 + 0.7 * uSnowLie.y));
  }
  return mix(col, white, clamp(cover * uSnow, 0.0, 0.97));
}
`;
