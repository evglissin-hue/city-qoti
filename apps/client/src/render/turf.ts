// The open country's paint: what the washes and the dabs (washes.ts) are laid over, by what grows at a
// place (sward.ts) and the time of year. One sum for the painted ground and for the grass that stands on it,
// so the two are one meadow. Everything here is GLSL; it needs NOISE_GLSL's `qSrgb`, WASH_GLSL and the
// uniforms `turfUniforms` binds.
import { DataArrayTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three';
import { MAP_SIZE } from '@qoti/sim';
import type { WorldEnv } from './env';
import { STRIKE } from './sward';

/** Layers of the maps' array: what covers the ground, and the flowers in bloom on it. */
export const SWARD_LAYER = 0;
export const FLOWER_LAYER = 1;

/** The maps of the open ground, a texel a tile: R heath, G stone, B wet, A how it lies; and the flowers' colors. */
export function groundMaps(): DataArrayTexture {
  const t = new DataArrayTexture(new Uint8Array(MAP_SIZE * MAP_SIZE * 4 * 2), MAP_SIZE, MAP_SIZE, 2);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** The uniforms the open country's paint reads beside the ground's own textures. */
export function turfUniforms(env: WorldEnv): Record<string, { value: unknown }> {
  return { uSward: env.sward, uAutumn: env.autumn, uBare: env.bare };
}

/** An sRGB hex as a linear GLSL color. */
export const lin = (hex: number): string => {
  const c = (v: number): string => ((v / 255) ** 2.2).toFixed(4);
  return `vec3(${c((hex >> 16) & 255)}, ${c((hex >> 8) & 255)}, ${c(hex & 255)})`;
};

/** Tiles of ground the strokes' sheet covers where its dabs are the slabs of the hill's rock, and where flowers. */
const SLAB_SPAN = 46;
const FLOWER_SPAN = 6.5;
const beds = [STRIKE[0], -STRIKE[1], STRIKE[1], STRIKE[0]].map((v) => (v / SLAB_SPAN).toFixed(5)).join(', ');

export const TURF_GLSL = /* glsl */ `
uniform vec4 uSward;
uniform float uAutumn;
uniform float uBare;
// What grows at a place, each 0 to 1 with its edge broken into clumps: how much of it is long grass, heath,
// wet, a mown lawn.
struct QSward { float tall; float hay; float heath; float wet; float mown; };
QSward qSwardAt(QTurf t, vec4 detail, vec4 cover) {
  QSward s;
  float clump = t.blot.b * 0.62 + t.blot.a * 0.38;
  s.mown = detail.r;
  // Clumps of long grass stand out ahead of the rest, and bays of short run in between them.
  s.tall = smoothstep(0.3, 0.64, detail.a + (clump - 0.5) * 0.66);
  s.heath = smoothstep(0.34, 0.66, cover.r + (t.blot.r - 0.5) * 0.5 + (clump - 0.5) * 0.5);
  s.wet = smoothstep(0.3, 0.7, cover.b + (t.blot.g - 0.5) * 0.4 + (clump - 0.5) * 0.3) * (1.0 - s.mown);
  s.tall *= 1.0 - 0.8 * s.heath;
  // (The hay country as a whole, clumps or no.)
  s.hay = smoothstep(0.05, 0.7, detail.a) * (1.0 - s.heath);
  return s;
}
// What the scythe leaves standing round whatever stands there (a wall, a fence, a post, a trunk: near, by the
// ground plan's qPlanNear) is long grass again, ragged at its edge.
void qUncut(QTurf t, inout QSward s, float near) {
  float lee = smoothstep(0.1, 0.34, near + (t.blot.b * 0.6 + t.blot.a * 0.4 - 0.5) * 0.24);
  s.tall = max(s.tall, lee * 0.62 * s.mown);
  s.mown *= 1.0 - 0.85 * lee;
}
// The turf's color there: c is the tile's own green (its soil, its field).
vec3 qSwardColor(QTurf t, QSward s, vec3 c) {
  c = qWashOf(t.blot, t.broad, c, s.mown);
  float wild = 1.0 - s.mown;
  // A lawn is cut short and fresher for it, and is never one green: clover lies in it in cool dark patches,
  // moss and thin places in pale ones, and where the ground is good it is deeper altogether.
  c = mix(c, c * vec3(0.94, 1.04, 0.9), s.mown * 0.6);
  float growing = (1.0 - 0.7 * uAutumn) * (1.0 - uBare);
  float low = max(s.mown, 0.75 * (1.0 - s.tall) * (1.0 - s.heath) * (1.0 - s.wet));
  float clover = smoothstep(0.5, 0.66, t.blot.g * 0.56 + t.blot.b * 0.3 + t.broad.r * 0.14);
  c = mix(c, c * vec3(0.66, 0.87, 0.8), clover * low * 0.62 * growing);
  float thin = smoothstep(0.54, 0.72, t.blot.r * 0.55 + t.blot.a * 0.27 + t.broad.b * 0.18) * (1.0 - clover);
  c = mix(c, c * vec3(1.24, 1.1, 0.78), thin * low * 0.6);
  // Wet ground lies darker and bluer.
  c = mix(c, c * vec3(0.6, 0.84, 0.76), s.wet * 0.7);
  // Lamb's green in spring.
  c = mix(c, c * vec3(1.08, 1.12, 0.62), uSward.z * (0.75 - 0.35 * s.tall));
  // Long grass: deeper at the foot, and over it the haze of its seed heads, buff here and mauve there.
  vec3 haze = mix(${lin(0xc6c78a)}, ${lin(0xbba594)}, smoothstep(0.42, 0.8, t.blot.g * 0.6 + t.broad.a * 0.4));
  c = mix(c, c * vec3(0.88, 0.97, 0.76), s.tall * 0.6);
  c = mix(c, haze, s.tall * uSward.x * uSward.x * (0.05 + 0.24 * t.blot.a) * (1.0 - s.wet));
  // And a broad warm gold over the hay country, a town wide and with no edge anywhere.
  c = mix(c, ${lin(0xdcbf50)}, s.hay * uSward.x * uSward.x * (1.0 - 0.5 * uSward.z) * 0.72 * smoothstep(0.3, 0.8, t.broad.r * 0.55 + t.broad.g * 0.45 + (t.blot.r - 0.5) * 0.2));
  // Straw by August, the long grass first.
  vec3 straw = mix(${lin(0xdcc27c)}, ${lin(0xcaa766)}, t.blot.b);
  c = mix(c, straw, uSward.y * (0.2 + 0.52 * s.tall) * (1.0 - 0.75 * s.mown) * (1.0 - 0.6 * s.wet));
  // October: gold where it was sunny, rust where it was not.
  vec3 gold = mix(vec3(1.2, 0.95, 0.54), vec3(1.04, 0.74, 0.46), t.blot.g);
  c = mix(c, c * gold, uAutumn * (0.35 + 0.35 * s.tall) * (0.7 + 0.3 * t.broad.a));
  // Winter, before the snow and after it: what green is left is dull, and half of it dead.
  c = mix(c, dot(c, vec3(0.2126, 0.7152, 0.0722)) * vec3(1.22, 1.0, 0.56), uBare * (0.4 + 0.3 * t.blot.b) * (1.0 - 0.5 * s.mown));
  // The heath: cushions of heather over moss, pale wiry grass between, all of it purple for a few weeks.
  float cushion = t.blot.a * 0.68 + t.blot.b * 0.32;
  vec3 ling = mix(${lin(0x98a85a)}, ${lin(0x827857)}, smoothstep(0.4, 0.74, cushion));
  ling = mix(ling, ${lin(0xb884ae)}, uSward.w * smoothstep(0.36, 0.66, cushion) * 0.85);
  ling = mix(ling, mix(${lin(0xc2bb77)}, ${lin(0xd8c38a)}, uSward.y), smoothstep(0.56, 0.84, t.blot.r * 0.7 + t.broad.b * 0.3) * 0.7);
  c = mix(c, ling, s.heath * 0.9);
  return c;
}
// The day's flowers from farther off than they are drawn one by one (layers/flora.ts). bloom: their color, and
// how thick they stand. Small dabs of it laid as the grass lies, half grass themselves, crowded toward the
// heart of a drift and few at its rim: a tint that thickens and thins and never a filled shape. Farther still,
// where a pixel holds many dabs, as much of the color as they come to and rather less: a warmth in the green,
// so that from across the valley it is the roofs that shine. dx and dy are a pixel's, away the eye's distance.
vec3 qInFlower(vec3 c, vec4 bloom, QTurf t, vec2 wp, vec2 dx, vec2 dy, float away) {
  float k = bloom.a;
  mat2 lie = qLieTurn(t.blot, t.broad) * ${(1 / FLOWER_SPAN).toFixed(5)};
  vec4 dab = textureGrad(uStrokes, lie * wp + 0.4, lie * dx, lie * dy);
  float px = length(dx) + length(dy);
  // (With distance the sheet's dabs melt toward the middle, and the line between flower and none goes with them.)
  float line = mix(mix(0.9, 0.74, smoothstep(0.03, 0.12, px)), 0.51, k);
  float cover = smoothstep(line - 0.09, line + 0.09, dab.r * 0.86 + t.blot.a * 0.14);
  cover = mix(cover, 0.42 * k * k, smoothstep(0.12, 0.34, px));
  vec3 petal = bloom.rgb * bloom.rgb;
  // Half and half; white and yellow, which a little of shows far, rather less of them.
  cover *= mix(0.56, 0.36, smoothstep(40.0, 130.0, away)) * (1.0 - 0.42 * petal.g);
  return mix(c, petal * (0.84 + 0.32 * dab.g), mix(0.1 * k * k, cover, smoothstep(16.0, 28.0, away)));
}
`;

/**
 * How the meadow keeps clear of the pen (pen.ts), which inks wherever one thing stands before another: drawn
 * round every blade and every stem it is a scribble. From a little way off a plant is given the depth of the
 * ground behind it, a hair nearer the higher up it is, so grass still stands before grass and there is no edge
 * between a meadow and itself. Close to it keeps its own depth: there it hides a rabbit's feet, and a line
 * round a poppy is welcome.
 */
export const LAID_BACK_GLSL = /* glsl */ `
// from: how far off it begins and is done.
float qLaidBackFrom(vec4 clip, vec3 p, vec3 root, vec3 up, vec2 from) {
  vec3 ray = p - cameraPosition;
  float away = length(ray);
  float back = 0.9 * smoothstep(from.x, from.y, away);
  if (back <= 0.0) return clip.z;
  float down = dot(up, ray);
  float most = 1.0 + 1.6 / away;
  float t = down < -1e-3 ? clamp(dot(up, root - cameraPosition) / down, 1.0, most) : most;
  vec4 g = projectionMatrix * viewMatrix * vec4(cameraPosition + ray * (1.0 + (t - 1.0) * back), 1.0);
  return g.z / g.w * clip.w;
}
float qLaidBack(vec4 clip, vec3 p, vec3 root, vec3 up) { return qLaidBackFrom(clip, p, root, up, vec2(5.5, 12.0)); }
`;

/** The hill's rock where it comes up through the turf, for the painted ground alone. Needs TURF_GLSL. */
export const STONE_GLSL = /* glsl */ `
// Beds of it running along the strike, broken across, pale and lit on their upper edges, lichen on them.
// Returns the color, and in a how much of the place is bare: whole slabs of it, never a stain.
vec4 qBareRock(vec2 wp, vec2 dx, vec2 dy, QTurf t, float stone) {
  if (stone < 0.02) return vec4(0.0);
  const mat2 BEDS = mat2(${beds});
  vec4 slab = textureGrad(uStrokes, BEDS * wp, BEDS * dx, BEDS * dy);
  float bare = stone * 0.6 + (slab.r - 0.5) * 0.5 + (t.blot.b - 0.5) * 0.5 + (t.blot.r - 0.5) * 0.36;
  bare = smoothstep(0.56, 0.62, bare);
  vec3 c = mix(${lin(0x8d8a86)}, ${lin(0xdcd1bc)}, clamp(slab.r * 0.95 + (t.broad.r - 0.5) * 0.3, 0.0, 1.0));
  c *= 1.0 + (slab.g - 0.5) * 1.3;
  c *= 1.0 + (t.fine.g - 0.5) * 0.7 + (t.fine.r - 0.5) * 0.3;
  c = mix(c, ${lin(0xc8c489)}, smoothstep(0.7, 0.86, t.blot.a) * 0.5);
  c = mix(c, ${lin(0x7f8f52)}, smoothstep(0.62, 0.8, t.blot.b) * 0.3);
  return vec4(c, bare);
}
`;
