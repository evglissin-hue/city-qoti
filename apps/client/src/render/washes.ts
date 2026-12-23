// How the meadow is painted (docs/spec/17-presentation.md, Poster paint: the ground; Leaf and water: the
// meadow). The grass is laid in washes, as poster paint is: broad overlapping lays of a sunny primrose
// green and a cool blue green over the ground's own, then dabs of a flat brush along the lie of the grass,
// broad ones that hold from across the valley and fine ones that melt into them with distance.
//
// The painted ground (ground.ts), the blades that stand on it (layers/meadow.ts), the bank's turf
// (watersideMaterial.ts) and the country beyond (layers/horizon.ts) all read these at the same world point,
// so a blade is always the color of the wash it grows out of. The blots and the dabs are two small sheets
// (meadowPaint.ts): bind `meadowPaint()` in every material that takes this in.
import { STROKE_SPAN, STROKE_SPAN_BROAD, WASH_SPAN, WASH_SPAN_BROAD } from './meadowPaint';

const f = (v: number): string => v.toFixed(5);

/**
 * The two ways the grass lies, as unit vectors along it (x and z). Each stretch of country takes one or the
 * other: strokes that turned slowly from place to place would wind into rings.
 */
export const LIES = [
  [0.92, 0.39],
  [0.89, -0.456],
] as const;

const turn = ([c, s]: readonly [number, number]): string => `mat2(${f(c)}, ${f(-s)}, ${f(s)}, ${f(c)})`;

export const WASH_GLSL = /* glsl */ `
uniform sampler2D uWashes;
uniform sampler2D uStrokes;
// Everything the brushes say of a place. blot and broad: the washes near and at a town's scale (R and G two
// lays, B clumps, A grain, each even over 0 to 1). fine and laid: the dabs of a small brush and of a broad
// one (R tone, G ridge, B long grass, A short turf, each about 0.5).
struct QTurf { vec4 blot; vec4 broad; vec4 fine; vec4 laid; };
vec4 qBlots(vec2 wp, vec2 dx, vec2 dy) {
  return textureGrad(uWashes, wp * ${f(1 / WASH_SPAN)}, dx * ${f(1 / WASH_SPAN)}, dy * ${f(1 / WASH_SPAN)});
}
vec4 qBlotsBroad(vec2 wp, vec2 dx, vec2 dy) {
  const mat2 T = mat2(${f(0.8 / WASH_SPAN_BROAD)}, ${f(-0.6 / WASH_SPAN_BROAD)}, ${f(0.6 / WASH_SPAN_BROAD)}, ${f(0.8 / WASH_SPAN_BROAD)});
  return textureGrad(uWashes, T * wp + 0.37, T * dx, T * dy);
}
// Which way the grass lies here (0 or 1, LIES), its edge ragged; and the turn that brings strokes along it.
float qLieOf(vec4 blot, vec4 broad) { return step(0.5, broad.b + (blot.a - 0.5) * 0.24); }
mat2 qLieTurn(vec4 blot, vec4 broad) { return qLieOf(blot, broad) < 0.5 ? ${turn(LIES[0])} : ${turn(LIES[1])}; }
QTurf qReadTurf(vec2 wp, vec2 dx, vec2 dy) {
  QTurf t;
  t.blot = qBlots(wp, dx, dy);
  t.broad = qBlotsBroad(wp, dx, dy);
  mat2 lie = qLieTurn(t.blot, t.broad);
  vec2 q = lie * wp;
  vec2 qx = lie * dx;
  vec2 qy = lie * dy;
  t.fine = textureGrad(uStrokes, q * ${f(1 / STROKE_SPAN)}, qx * ${f(1 / STROKE_SPAN)}, qy * ${f(1 / STROKE_SPAN)});
  t.laid = textureGrad(uStrokes, q * ${f(1 / STROKE_SPAN_BROAD)} + 0.21, qx * ${f(1 / STROKE_SPAN_BROAD)}, qy * ${f(1 / STROKE_SPAN_BROAD)});
  return t;
}
// The washes: a sunny lay and a cool one over the grass's own green. calm: a mown lawn's are quieter.
vec3 qWashOf(vec4 blot, vec4 broad, vec3 c, float calm) {
  float k = 1.0 - 0.45 * calm;
  float sunny = smoothstep(0.5, 0.74, blot.r * 0.52 + broad.g * 0.48);
  float cool = smoothstep(0.54, 0.78, blot.g * 0.5 + broad.r * 0.5);
  c = mix(c, c * vec3(1.1, 1.06, 0.82), sunny * 0.62 * k);
  return mix(c, c * vec3(0.7, 0.92, 0.98), cool * 0.7 * k);
}
// The dabs, a lit one warmer and a deep one cooler, each with the ridge a loaded brush leaves.
vec3 qDabsOf(vec4 fine, vec4 laid, vec3 c, float amount) {
  c *= 1.0 + ((laid.r - 0.5) * vec3(0.44, 0.33, 0.1) + (laid.g - 0.5) * 0.2) * amount;
  return c * (1.0 + ((fine.r - 0.5) * vec3(0.36, 0.27, 0.09) + (fine.g - 0.5) * 0.26) * amount);
}
// Everything the moon shows of a meadow is one green: by night its yellows and its lush greens draw together,
// or the grade (look.ts) turns the one gray violet and leaves the other a garish stripe.
vec3 qMoonlit(vec3 c, float night) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(c, vec3(0.74, 1.1, 0.78) * l, 0.62 * night);
}
vec3 qGrassWash(vec2 wp, vec3 c, float calm) {
  return qWashOf(qBlots(wp, vec2(0.0), vec2(0.0)), qBlotsBroad(wp, vec2(0.0), vec2(0.0)), c, calm);
}
`;
